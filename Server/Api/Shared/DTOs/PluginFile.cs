// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Net.Http.Headers;

namespace Gaeco.PluginHost.Api.Shared.DTOs;

/// <summary>
/// A file from a plugin's container, or the container's answer that the browser's copy is still current.
/// </summary>
/// <param name="Content">The file; <c>null</c> when <paramref name="NotModified"/>.</param>
/// <param name="ContentType">The container's content type.</param>
/// <param name="NotModified">The container answered 304 to the browser's conditional request.</param>
/// <param name="ETag">The container's validator, passed on so the browser can ask again.</param>
/// <param name="LastModified">The container's validator, passed on so the browser can ask again.</param>
/// <param name="CacheControl">How long the browser may keep the file, see <see cref="PluginFileCaching"/>.</param>
public sealed record PluginFile(
    Stream? Content,
    string ContentType,
    bool NotModified,
    EntityTagHeaderValue? ETag,
    DateTimeOffset? LastModified,
    string CacheControl);

/// <summary>
/// The browser caching of plugin files, the same for every app: the apps' own headers are not passed on.
/// A file with a build hash in its name changes its name when it changes, so the browser keeps it.
/// Everything else (the remote entry, icons, files from <c>public/</c>) keeps its name across deploys,
/// so the browser asks on every load and gets the new file right after a deploy, otherwise a 304.
/// </summary>
public static class PluginFileCaching
{
    public const string Immutable = "public, max-age=31536000, immutable";
    public const string Revalidate = "no-cache";

    /// <summary>The Cache-Control for a file of a plugin whose remote entry is <paramref name="entrypointPath"/>.</summary>
    public static string For(string filename, string entrypointPath) =>
        !SamePath(filename, entrypointPath) && HasBuildHash(filename) ? Immutable : Revalidate;

    /// <summary>
    /// Vite names built files <c>name-&lt;hash&gt;.ext</c>, the hash 8 characters of <c>[A-Za-z0-9_-]</c>.
    /// Only a hash with a digit, an underscore or a capital after its first character counts, so that a plain
    /// word like <c>-settings.js</c> is never taken for one; a hash without is merely revalidated.
    /// </summary>
    public static bool HasBuildHash(string filename)
    {
        var name = filename[(filename.LastIndexOf('/') + 1)..];
        var dot = name.LastIndexOf('.');
        if (dot < 9 || name[dot - 9] != '-') return false;

        var hash = name.AsSpan(dot - 8, 8);
        foreach (var c in hash)
            if (!char.IsAsciiLetterOrDigit(c) && c is not '_' and not '-') return false;
        foreach (var c in hash[1..])
            if (char.IsAsciiDigit(c) || char.IsAsciiLetterUpper(c) || c == '_') return true;
        return false;
    }

    private static bool SamePath(string a, string b) =>
        string.Equals(a.TrimStart('/'), b.TrimStart('/'), StringComparison.OrdinalIgnoreCase);
}
