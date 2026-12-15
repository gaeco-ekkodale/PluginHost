// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.ComponentModel.DataAnnotations;

namespace Gaeco.PluginHost.Api.Shared.DTOs;

/// <summary>A plugin: an app with a route in the menu, or a viewer.</summary>
public class GetPluginDto
{
    /// <summary><c>&lt;client id&gt;/&lt;module&gt;</c>.</summary>
    [Required]
    public required string Id { get; set; }

    /// <summary>The client the plugin's token is exchanged for, the value of <c>app.client</c>.</summary>
    [Required]
    public required string ClientId { get; set; }

    /// <summary><c>app</c> or <c>viewer</c>.</summary>
    [Required]
    public required string Kind { get; set; }

    /// <summary>The name in the menu, for a viewer its title.</summary>
    [Required]
    public required string Name { get; set; }

    public string? Description { get; set; }

    [Required]
    public required string Module { get; set; }

    /// <summary>The route of an app; null for a viewer.</summary>
    public string? Route { get; set; }

    [Required]
    public required string Url { get; set; }

    public string? IconUrl { get; set; }

    /// <summary>What a viewer shows; null for an app.</summary>
    public GetViewerDto? Viewer { get; set; }
}

/// <summary>The labels <c>app.mfe.viewer.*</c> of a viewer.</summary>
public class GetViewerDto
{
    /// <summary>Classification IRIs; a trailing <c>*</c> matches a prefix.</summary>
    [Required]
    public required List<string> Classifications { get; set; }

    /// <summary>File formats in lower case, e.g. <c>pdf</c>.</summary>
    [Required]
    public required List<string> Formats { get; set; }

    /// <summary><c>incoming:&lt;relation IRI&gt;</c> or <c>outgoing:&lt;relation IRI&gt;</c>.</summary>
    public string? Indicator { get; set; }

    [Required]
    public required bool KeepMounted { get; set; }
}