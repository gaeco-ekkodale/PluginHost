// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;
using Gaeco.PluginHost.Api.Services.Keycloak;

namespace Gaeco.PluginHost.Api.Tests.Services;

/// <summary>
/// The app servers check that a token names them in <c>aud</c>. A plugin token names the plugin's client and the
/// servers the plugin declares; these come from the client scope app-audiences, which the PlatformConfig Server sets
/// up and the token exchange asks for together with them.
/// </summary>
public class KeycloakClientManagerAppAudienceTests
{
    private const string Admin = "http://keycloak.test/admin/realms/gaeco";
    private const string TokenUrl = "http://keycloak.test/realms/gaeco/protocol/openid-connect/token";

    /// <summary>The admin API of the scopes and the token endpoint.</summary>
    private sealed class FakeKeycloak : HttpMessageHandler
    {
        public JsonArray Scopes { get; } = [];
        public JsonArray OptionalScopes { get; } = [];
        public List<string> Requests { get; } = [];
        public List<List<KeyValuePair<string, string>>> Exchanges { get; } = [];

        /// <summary>The answers of the token endpoint, one per exchange.</summary>
        public Queue<Func<HttpResponseMessage>> TokenAnswers { get; } = [];

        private int _mappers;

        public JsonArray Mappers(string scopeId) =>
            Scopes.Single(s => s!["id"]!.GetValue<string>() == scopeId)!["protocolMappers"]!.AsArray();

        public void AddScope(string id, string name, params string[] audiences)
        {
            var mappers = new JsonArray();
            foreach (var audience in audiences)
                mappers.Add(Mapper(audience));
            Scopes.Add(new JsonObject { ["id"] = id, ["name"] = name, ["protocolMappers"] = mappers });
        }

        private JsonObject Mapper(string audience) => new()
        {
            ["id"] = $"m{++_mappers}",
            ["name"] = $"audience {audience}",
            ["protocolMapper"] = "oidc-audience-mapper",
            ["config"] = new JsonObject { ["included.client.audience"] = audience },
        };

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var url = request.RequestUri!.ToString();
            var body = request.Content is null ? null : await request.Content.ReadAsStringAsync(ct);
            Requests.Add($"{request.Method} {url.Replace(Admin, "")}");

            if (request.Method == HttpMethod.Post && url == TokenUrl)
            {
                Exchanges.Add(Form(body!));
                return TokenAnswers.Dequeue()();
            }

            const string mappersPath = "/protocol-mappers/models";
            switch (request.Method.Method, url.Replace(Admin, ""))
            {
                case ("GET", "/client-scopes"):
                    return Json(Scopes.DeepClone());
                case ("POST", "/client-scopes"):
                    var scope = JsonNode.Parse(body!)!.AsObject();
                    scope["id"] = "aud";
                    scope["protocolMappers"] = new JsonArray();
                    Scopes.Add(scope);
                    return new HttpResponseMessage(HttpStatusCode.Created);
                case ("GET", "/clients?clientId=pluginhost"):
                    return Json(JsonNode.Parse("""[{"id":"ph","clientId":"pluginhost"}]""")!);
                case ("GET", "/clients/ph/optional-client-scopes"):
                    return Json(OptionalScopes.DeepClone());
                case ("PUT", "/clients/ph/optional-client-scopes/aud"):
                    OptionalScopes.Add(new JsonObject { ["id"] = "aud", ["name"] = KeycloakAppClient.AppAudiencesScope });
                    return new HttpResponseMessage(HttpStatusCode.NoContent);
                case ("GET", "/client-scopes/aud" + mappersPath):
                    return Json(Mappers("aud").DeepClone());
                case ("POST", "/client-scopes/aud" + mappersPath):
                    var config = JsonNode.Parse(body!)!["config"]!;
                    Mappers("aud").Add(Mapper(config["included.client.audience"]!.GetValue<string>()));
                    return new HttpResponseMessage(HttpStatusCode.Created);
                case ("DELETE", var path) when path.StartsWith("/client-scopes/aud" + mappersPath + "/", StringComparison.Ordinal):
                    var id = path[(path.LastIndexOf('/') + 1)..];
                    var mappers = Mappers("aud");
                    mappers.Remove(mappers.Single(m => m!["id"]!.GetValue<string>() == id));
                    return new HttpResponseMessage(HttpStatusCode.NoContent);
                default:
                    return new HttpResponseMessage(HttpStatusCode.NotFound);
            }
        }

        private static List<KeyValuePair<string, string>> Form(string body) =>
        [
            .. body.Split('&').Select(pair => pair.Split('=')).Select(pair => new KeyValuePair<string, string>(
                Uri.UnescapeDataString(pair[0].Replace('+', ' ')), Uri.UnescapeDataString(pair[1].Replace('+', ' ')))),
        ];

        private static HttpResponseMessage Json(JsonNode body) =>
            new(HttpStatusCode.OK) { Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json") };
    }

    private static KeycloakClientManager CreateSut(FakeKeycloak keycloak)
    {
        var httpClientFactory = Substitute.For<IHttpClientFactory>();
        httpClientFactory.CreateClient("KeycloakClient").Returns(_ => new HttpClient(keycloak, disposeHandler: false));
        return new KeycloakClientManager(
            Options.Create(new KeycloakOptions { Host = "http://keycloak.test", Realm = "gaeco", ClientId = "pluginhost", ClientSecret = "secret" }),
            httpClientFactory,
            Substitute.For<ILogger<KeycloakClientManager>>());
    }

    private static HttpResponseMessage Token() => new(HttpStatusCode.OK)
    {
        Content = new StringContent("""{"access_token":"plugin-token","expires_in":300,"refresh_expires_in":0,"token_type":"Bearer","session_state":"s","scope":"profile"}""",
            Encoding.UTF8, "application/json"),
    };

    private static HttpResponseMessage Error(string error, string description) => new(HttpStatusCode.BadRequest)
    {
        Content = new StringContent($$"""{"error":"{{error}}","error_description":"{{description}}"}""", Encoding.UTF8, "application/json"),
    };

    private static List<string> Values(List<KeyValuePair<string, string>> form, string key) =>
        [.. form.Where(p => p.Key == key).Select(p => p.Value)];

    /// <summary>
    /// Keycloak keeps only the requested audiences in <c>aud</c> and only their roles in <c>resource_access</c>: the
    /// exchange names the plugin's client and the declared servers, and asks for the scope that adds them.
    /// </summary>
    [Fact]
    public async Task ExchangeToken_AsksForThePluginAndTheDeclaredServers_WithTheScope()
    {
        var keycloak = new FakeKeycloak();
        keycloak.TokenAnswers.Enqueue(Token);

        var token = await CreateSut(keycloak).ExchangeToken(
            "user-token", "core-homepage", ["core-guideline", "core-homepage", "core-ontology"], TestContext.Current.CancellationToken);

        Assert.Equal("plugin-token", token.AccessToken);
        var form = Assert.Single(keycloak.Exchanges);
        Assert.Equal(["core-homepage", "core-guideline", "core-ontology"], Values(form, "audience"));
        Assert.Equal([KeycloakAppClient.AppAudiencesScope], Values(form, "scope"));
        Assert.Equal(["user-token"], Values(form, "subject_token"));
        Assert.DoesNotContain(keycloak.Requests, r => r.StartsWith("GET "));
    }

    /// <summary>A plugin that declares no other server gets a token for its own client only, without account.</summary>
    [Fact]
    public async Task ExchangeToken_WithoutDeclaredServers_AsksForThePluginOnly()
    {
        var keycloak = new FakeKeycloak();
        keycloak.AddScope("aud", KeycloakAppClient.AppAudiencesScope, "core-guideline", "core-use-case");
        keycloak.TokenAnswers.Enqueue(Token);

        await CreateSut(keycloak).ExchangeToken("user-token", "core-use-case", [], TestContext.Current.CancellationToken);

        var form = Assert.Single(keycloak.Exchanges);
        Assert.Equal(["core-use-case"], Values(form, "audience"));
        Assert.Empty(Values(form, "scope"));
    }

    /// <summary>
    /// Keycloak refuses the whole exchange when one requested audience is missing; the plugin then still gets a
    /// token for its own server.
    /// </summary>
    [Theory]
    [InlineData("invalid_client", "Audience not found")]
    [InlineData("invalid_request", "Requested audience not available: core-ontology")]
    [InlineData("invalid_scope", "Invalid scopes: app-audiences")]
    public async Task ExchangeToken_ExchangesWithoutTheAppServers_WhenKeycloakRefusesThem(string error, string description)
    {
        var keycloak = new FakeKeycloak();
        keycloak.TokenAnswers.Enqueue(() => Error(error, description));
        keycloak.TokenAnswers.Enqueue(Token);

        var token = await CreateSut(keycloak).ExchangeToken("user-token", "core-instance", ["core-ontology"], TestContext.Current.CancellationToken);

        Assert.Equal("plugin-token", token.AccessToken);
        Assert.Equal(2, keycloak.Exchanges.Count);
        Assert.Equal(["core-instance"], Values(keycloak.Exchanges[1], "audience"));
        Assert.Empty(Values(keycloak.Exchanges[1], "scope"));
    }

    /// <summary>A rejected user token is not retried: the shell renews the sign-in.</summary>
    [Fact]
    public async Task ExchangeToken_DoesNotRetry_WhenKeycloakRejectsTheUserToken()
    {
        var keycloak = new FakeKeycloak();
        keycloak.TokenAnswers.Enqueue(() => Error("invalid_token", "Invalid token"));

        await Assert.ThrowsAsync<TokenExchangeRejectedException>(
            () => CreateSut(keycloak).ExchangeToken("user-token", "core-instance", ["core-ontology"], TestContext.Current.CancellationToken));

        Assert.Single(keycloak.Exchanges);
    }
}
