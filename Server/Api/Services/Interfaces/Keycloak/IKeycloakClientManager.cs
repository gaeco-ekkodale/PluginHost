// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Gaeco.PluginHost.Api.Shared.DTOs;

namespace Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;

/// <summary>Exchanges user tokens for the tokens of the plugins.</summary>
public interface IKeycloakClientManager
{
    /// <summary>
    /// Exchanges the user's token for one of a plugin. Its audience is the plugin's client and
    /// <paramref name="audiences"/>, which the client scope <see cref="KeycloakAppClient.AppAudiencesScope"/> adds;
    /// <c>resource_access</c> keeps the user's roles of these clients only. When Keycloak refuses
    /// <paramref name="audiences"/>, the plugin's client only.
    /// </summary>
    /// <param name="accessToken">Current access token</param>
    /// <param name="targetClientId">The plugin's client</param>
    /// <param name="audiences">The client ids of the other app servers the plugin calls</param>
    /// <returns>Token response with new access token</returns>
    Task<TokenResponse> ExchangeToken(
        string accessToken, string targetClientId, IReadOnlyCollection<string> audiences, CancellationToken ct);
}

/// <summary>The Keycloak clients of the apps, as the PlatformConfig Server sets them up.</summary>
public static class KeycloakAppClient
{
    /// <summary>
    /// The client scope with an audience mapper for each app client with a backend, an optional scope of the
    /// PluginHost's client. The token exchange asks for it when the plugin declares other app servers, so its token
    /// carries the audiences these servers check.
    /// </summary>
    public const string AppAudiencesScope = "app-audiences";
}
