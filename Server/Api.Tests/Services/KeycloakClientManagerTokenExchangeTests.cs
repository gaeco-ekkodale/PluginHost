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
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;
using Gaeco.PluginHost.Api.Services.Keycloak;

namespace Gaeco.PluginHost.Api.Tests.Services;

/// <summary>
/// How a failed token exchange is reported decides what the shell does next:
/// renew the sign-in, retry later, or show an error. These tests pin the three
/// outcomes to what Keycloak actually answers, with the HttpClient built the
/// way ServiceExtensions registers it.
/// </summary>
public class KeycloakClientManagerTokenExchangeTests
{
    private sealed class StubHandler(Func<HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(respond());
    }

    private static KeycloakClientManager CreateSut(Func<HttpResponseMessage> respond)
    {
        var handler = new KeycloakAvailabilityHandler { InnerHandler = new StubHandler(respond) };
        var httpClientFactory = Substitute.For<IHttpClientFactory>();
        httpClientFactory.CreateClient("KeycloakClient").Returns(new HttpClient(handler));

        var options = Options.Create(new KeycloakOptions
        {
            Host = "http://keycloak.test",
            Realm = "gaeco",
            ClientId = "pluginhost",
            ClientSecret = "secret",
        });

        return new KeycloakClientManager(
            options,
            httpClientFactory,
            Substitute.For<ILogger<KeycloakClientManager>>());
    }

    private static HttpResponseMessage Json(HttpStatusCode status, string body) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Theory]
    [InlineData("invalid_token")]
    [InlineData("invalid_grant")]
    public async Task ExchangeToken_ThrowsRejected_WhenKeycloakRefusesTheSubjectToken(string error)
    {
        var sut = CreateSut(() => Json(
            HttpStatusCode.BadRequest,
            $$"""{"error":"{{error}}","error_description":"Invalid token"}"""));

        await Assert.ThrowsAsync<TokenExchangeRejectedException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }

    /// <summary>
    /// A proxy in front of Keycloak may ask to be called again later; that is
    /// an outage to wait out, not a configuration error.
    /// </summary>
    [Theory]
    [InlineData(HttpStatusCode.RequestTimeout)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task ExchangeToken_ThrowsUnavailable_WhenKeycloakAsksToRetryLater(HttpStatusCode status)
    {
        var sut = CreateSut(() => new HttpResponseMessage(status));

        await Assert.ThrowsAsync<KeycloakUnavailableException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task ExchangeToken_ThrowsUnavailable_WhenKeycloakFailsOnItsOwnSide()
    {
        var sut = CreateSut(() => new HttpResponseMessage(HttpStatusCode.BadGateway)
        {
            Content = new StringContent("<html>Bad Gateway</html>", Encoding.UTF8, "text/html"),
        });

        await Assert.ThrowsAsync<KeycloakUnavailableException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task ExchangeToken_ThrowsUnavailable_WhenKeycloakCannotBeReached()
    {
        var sut = CreateSut(() => throw new HttpRequestException("Connection refused"));

        await Assert.ThrowsAsync<KeycloakUnavailableException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task ExchangeToken_ThrowsUnavailable_WhenKeycloakDoesNotAnswerInTime()
    {
        var sut = CreateSut(() => throw new TaskCanceledException("The request timed out."));

        await Assert.ThrowsAsync<KeycloakUnavailableException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }

    /// <summary>
    /// A client that may not exchange is a configuration error. Reporting it as
    /// a rejected token would send the user into a sign-in loop that cannot fix it.
    /// </summary>
    [Fact]
    public async Task ExchangeToken_ThrowsPlainKeycloakException_WhenTheExchangeItselfIsNotAllowed()
    {
        var sut = CreateSut(() => Json(
            HttpStatusCode.Forbidden,
            """{"error":"access_denied","error_description":"Client not allowed to exchange"}"""));

        // ThrowsAsync matches the exact type, so neither subclass passes.
        await Assert.ThrowsAsync<KeycloakException>(
            () => sut.ExchangeToken("caller-token", "plugin-a", [], TestContext.Current.CancellationToken));
    }
}
