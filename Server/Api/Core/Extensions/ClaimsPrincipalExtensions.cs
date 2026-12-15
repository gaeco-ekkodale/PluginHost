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
/// The one place that decides what a plugin licence is.
///
/// Keycloak puts the plugins a user is licensed for into the "aud" claims of
/// their token. Every endpoint that filters by licence or grants a token on the
/// strength of one has to agree on that rule, so they all come through here -
/// the day licences move off the "aud" claim, this is the only thing to change.
/// </summary>
public static class ClaimsPrincipalExtensions
{
    private const string LicenseClaimType = "aud";

    /// <summary>
    /// All plugin IDs the user holds a licence for. Empty when the caller is
    /// not authenticated.
    /// </summary>
    public static List<string> GetLicensedPluginIds(this ClaimsPrincipal user)
    {
        if (user.Identity is null || !user.Identity.IsAuthenticated)
            return [];

        return [.. user.FindAll(LicenseClaimType).Select(c => c.Value)];
    }

    /// <summary>
    /// The Keycloak user ID of the caller (the "sub" claim), or null when the
    /// caller is not authenticated or the token names no user.
    /// </summary>
    public static string? GetUserId(this ClaimsPrincipal user)
    {
        if (user.Identity is null || !user.Identity.IsAuthenticated)
            return null;

        // The JWT handler maps "sub" to NameIdentifier unless inbound claim mapping is off.
        var id = user.FindFirst("sub")?.Value ?? user.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return string.IsNullOrWhiteSpace(id) ? null : id;
    }

    /// <summary>
    /// Whether the user holds a licence for exactly this plugin.
    /// </summary>
    public static bool IsLicensedFor(this ClaimsPrincipal user, string pluginId)
    {
        if (user.Identity is null || !user.Identity.IsAuthenticated)
            return false;

        return user.HasClaim(LicenseClaimType, pluginId);
    }
}
