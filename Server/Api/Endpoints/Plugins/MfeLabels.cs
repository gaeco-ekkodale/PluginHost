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

namespace Gaeco.PluginHost.Api.Endpoints.Plugins;

/// <summary>
/// The labels of an MFE container that say which frontend it provides: an app with
/// <c>app.mfe.displayName</c> and <c>app.mfe.route</c>, or a viewer with <c>app.mfe.viewer.*</c>.
/// </summary>
public static partial class MfeLabels
{
    public const string Client = "app.client";
    public const string ExposedModule = "app.mfe.exposedModule";
    public const string Route = "app.mfe.route";
    public const string ViewerTitle = "app.mfe.viewer.title";

    /// <summary>Comma-separated classification IRIs; a trailing <c>*</c> matches a prefix.</summary>
    public const string ViewerClassifications = "app.mfe.viewer.classifications";

    /// <summary>Comma-separated file formats, e.g. <c>pdf,ifc</c>.</summary>
    public const string ViewerFormats = "app.mfe.viewer.formats";

    /// <summary><c>incoming:&lt;relation IRI&gt;</c> or <c>outgoing:&lt;relation IRI&gt;</c>.</summary>
    public const string ViewerIndicator = "app.mfe.viewer.indicator";

    /// <summary><c>"true"</c>: the viewer follows a new selection itself and stays mounted.</summary>
    public const string ViewerKeepMounted = "app.mfe.viewer.keepMounted";

    [GeneratedRegex(@"^(incoming|outgoing):\S+$")]
    private static partial Regex IndicatorPattern();

    /// <summary>The value of a label, null when it is missing or blank.</summary>
    public static string? Value(IReadOnlyDictionary<string, string?> labels, string key) =>
        labels.TryGetValue(key, out var value) && !string.IsNullOrWhiteSpace(value) ? value.Trim() : null;

    /// <summary>The entries of a comma-separated label, trimmed, without empty ones and duplicates.</summary>
    public static List<string> List(IReadOnlyDictionary<string, string?> labels, string key) =>
        [.. (Value(labels, key) ?? string.Empty)
            .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Distinct(StringComparer.Ordinal)];

    /// <summary>The formats of a viewer in lower case and without a leading dot: <c>.PDF</c> is <c>pdf</c>.</summary>
    public static List<string> Formats(IReadOnlyDictionary<string, string?> labels) =>
        [.. List(labels, ViewerFormats)
            .Select(format => format.TrimStart('.').ToLowerInvariant())
            .Where(format => format.Length > 0)
            .Distinct(StringComparer.Ordinal)];

    public static bool IsIndicator(string value) => IndicatorPattern().IsMatch(value);

    public static bool IsTrue(IReadOnlyDictionary<string, string?> labels, string key) =>
        string.Equals(Value(labels, key), "true", StringComparison.OrdinalIgnoreCase);
}
