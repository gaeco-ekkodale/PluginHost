// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Microsoft.Extensions.Options;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;
using System.Net;
using System.Text.Json;

namespace Gaeco.PluginHost.Api.Services.Keycloak;

/// <summary>
/// Exchanges user tokens for plugin tokens with the PluginHost's own client. The PlatformConfig Server sets up in
/// Keycloak what the exchange needs; the PluginHost has no admin rights there.
/// </summary>
public class KeycloakClientManager : IKeycloakClientManager
{
    private readonly HttpClient _http;
    private readonly KeycloakOptions _options;
    private readonly ILogger<KeycloakClientManager> _logger;

    public KeycloakClientManager(
        IOptions<KeycloakOptions> options,
        IHttpClientFactory httpClientFactory,
        ILogger<KeycloakClientManager> logger)
    {
        _http = httpClientFactory.CreateClient("KeycloakClient");
        _options = options.Value;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task<TokenResponse> ExchangeToken(
        string accessToken, string targetClientId, IReadOnlyCollection<string> audiences, CancellationToken ct)
    {
        var appAudiences = audiences.Where(audience => audience != targetClientId).Distinct().ToList();

        // A Keycloak that does not answer never gets past this call:
        // KeycloakAvailabilityHandler turns it into a KeycloakUnavailableException.
        var response = await PostTokenExchange(accessToken, targetClientId, appAudiences, ct);

        // Keycloak refuses the whole exchange when one audience is missing (a client deleted by hand, its mapper not
        // in the scope). The plugin then still opens and reaches its own server.
        if (appAudiences.Count > 0 && response.StatusCode == HttpStatusCode.BadRequest
            && !IsRejectedSubjectToken(await response.Content.ReadAsStringAsync(ct)))
        {
            _logger.LogWarning(
                "Keycloak refused the audiences {Audiences} for {ClientId}: {Error}. The token is exchanged without them.",
                string.Join(", ", appAudiences), targetClientId, await response.Content.ReadAsStringAsync(ct));
            response = await PostTokenExchange(accessToken, targetClientId, [], ct);
        }

        if (!response.IsSuccessStatusCode)
        {
            var errorContent = await response.Content.ReadAsStringAsync(ct);
            var message = $"Failed to exchange token: {response.StatusCode} - {errorContent}";

            // Keycloak, or the proxy in front of it, failing on its own side or
            // asking to be called again later.
            if ((int)response.StatusCode >= 500
                || response.StatusCode is HttpStatusCode.RequestTimeout or HttpStatusCode.TooManyRequests)
                throw new KeycloakUnavailableException(message);
            if (IsRejectedSubjectToken(errorContent))
                throw new TokenExchangeRejectedException(message);

            // Anything else - e.g. a client that is not allowed to exchange - is
            // a configuration problem that neither a retry nor a sign-in fixes.
            throw new KeycloakException(message);
        }

        var tokenResponse = await JsonSerializer.DeserializeAsync<TokenResponse>(
            await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct)
            ?? throw new KeycloakException("Invalid token response from Keycloak");

        return tokenResponse;
    }

    /// <summary>
    /// Asks for a token with the audiences <paramref name="targetClientId"/> and <paramref name="appAudiences"/>.
    /// Keycloak keeps only these in <c>aud</c> and only their roles in <c>resource_access</c>; the app audiences come
    /// from the optional scope <see cref="KeycloakAppClient.AppAudiencesScope"/>.
    /// </summary>
    private Task<HttpResponseMessage> PostTokenExchange(
        string accessToken, string targetClientId, List<string> appAudiences, CancellationToken ct)
    {
        List<KeyValuePair<string, string>> form =
        [
            new("grant_type", "urn:ietf:params:oauth:grant-type:token-exchange"),
            new("client_id", _options.ClientId),
            new("client_secret", _options.ClientSecret),
            new("subject_token", accessToken),
            new("subject_token_type", "urn:ietf:params:oauth:token-type:access_token"),
            new("audience", targetClientId),
            new("requested_token_type", "urn:ietf:params:oauth:token-type:access_token"),
        ];
        if (appAudiences.Count > 0)
        {
            form.AddRange(appAudiences.Select(audience => new KeyValuePair<string, string>("audience", audience)));
            form.Add(new("scope", KeycloakAppClient.AppAudiencesScope));
        }

        return _http.PostAsync(
            $"{_options.Host}/realms/{_options.Realm}/protocol/openid-connect/token",
            new FormUrlEncodedContent(form),
            ct);
    }

    /// <summary>
    /// OAuth error codes with which Keycloak refuses the subject token itself,
    /// as opposed to refusing the exchange.
    /// </summary>
    private static readonly string[] RejectedSubjectTokenErrors = ["invalid_token", "invalid_grant"];

    /// <summary>
    /// True when Keycloak's error body says the token handed in is no longer
    /// valid - expired, revoked, or from a session that has ended.
    /// </summary>
    private static bool IsRejectedSubjectToken(string errorContent)
    {
        try
        {
            using var document = JsonDocument.Parse(errorContent);
            return document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("error", out var error)
                && error.ValueKind == JsonValueKind.String
                && RejectedSubjectTokenErrors.Contains(error.GetString());
        }
        catch (JsonException)
        {
            return false;
        }
    }
}
