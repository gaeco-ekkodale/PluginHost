// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Text.RegularExpressions;

namespace Gaeco.PluginHost.Api.Services.Apps;

/// <summary>
/// The label <c>app.client</c>: the Keycloak client id of the app the MFE belongs to, <c>core-&lt;slug&gt;</c> or
/// <c>app-&lt;slug&gt;</c>. The PlatformConfig Server registers the clients and decides which ids are modules (the
/// registered <c>app.client</c> values); the PluginHost only checks the form of the value.
/// </summary>
public static partial class AppLabels
{
    public const string Client = "app.client";

    /// <summary>
    /// The slugs no module may have: <c>graph</c> and <c>debug</c>, the names of the event router's graph topics and of
    /// the module of its debug API.
    /// </summary>
    private static readonly HashSet<string> ReservedSlugs = ["graph", "debug"];

    [GeneratedRegex("^(core|app)-[a-z][a-z0-9]*(-[a-z0-9]+)*$")]
    private static partial Regex ClientIdPattern();

    /// <summary>The slug of a valid value: the id without <c>core-</c> or <c>app-</c>.</summary>
    public static string Slug(string clientId) => clientId[(clientId.IndexOf('-') + 1)..];

    /// <summary>
    /// The errors in a value of <c>app.client</c>, empty when it is valid: <c>core-</c> or
    /// <c>app-</c> and a slug of lowercase letters and digits, starting with a letter, in parts joined by single
    /// <c>-</c>, and not reserved.
    /// </summary>
    public static List<string> ClientIdErrors(string? clientId)
    {
        if (string.IsNullOrEmpty(clientId))
            return [$"{Client} needs the client id of the app, e.g. {Client}: core-use-case."];
        if (!ClientIdPattern().IsMatch(clientId))
            return [$"the client id '{clientId}' in {Client} is not core-<slug> or app-<slug>, the slug of lowercase letters and digits, starting with a letter, in parts joined by single '-'."];
        if (ReservedSlugs.Contains(Slug(clientId)))
            return [$"the slug '{Slug(clientId)}' of the client id {clientId} is reserved."];
        return [];
    }
}
