// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Security.Claims;

namespace Gaeco.PluginHost.Api.Core.Extensions;

/// <summary>
/// How the PlatformConfig Server signs in: a client credentials token of its service account, whose audience mapper
/// names the PluginHost's client. Endpoints for it set <c>AuthSchemes(Scheme)</c> and <c>Policies(Policy)</c>.
/// </summary>
public static class PlatformConfigAuthentication
{
    /// <summary>The authentication scheme of the PlatformConfig Server's tokens.</summary>
    public const string Scheme = "PlatformConfig";

    /// <summary>The policy: a token of that scheme issued to the PlatformConfig Server's client.</summary>
    public const string Policy = "PlatformConfigServer";

    /// <summary>Whether the token was issued to <paramref name="clientId"/> (claim <c>azp</c>, else <c>client_id</c>).</summary>
    public static bool IsPlatformConfig(ClaimsPrincipal user, string clientId) =>
        (user.FindFirst("azp")?.Value ?? user.FindFirst("client_id")?.Value) == clientId;
}
