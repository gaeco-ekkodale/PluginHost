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
using System.ComponentModel.DataAnnotations.Schema;

namespace Gaeco.PluginHost.Domain.Models;

/// <summary>What an MFE container provides: an app with a menu entry and a route, or a viewer.</summary>
public enum PluginKind
{
    App,
    Viewer
}

/// <summary>One frontend of an MFE container: an app or a viewer.</summary>
public class Plugin
{
    /// <summary>The client id and the exposed module, <c>&lt;client id&gt;/&lt;module&gt;</c>, see <see cref="IdOf"/>.</summary>
    [Key]
    public required string Id { get; set; }

    /// <summary>The Keycloak client the plugin belongs to, the value of <c>app.client</c>: licences and tokens are per client.</summary>
    [NotMapped]
    public string ClientId => ClientIdOf(Id);

    public PluginKind Kind { get; set; } = PluginKind.App;

    /// <summary>The name in the menu, for a viewer its title on the tab.</summary>
    public required string DisplayName { get; set; }
    public string? Description { get; set; }

    public string? IconPath { get; set; }

    public required string EntrypointPath { get; set; }

    public required string ExposedModule { get; set; }

    /// <summary>The route of an app, e.g. "/my-plugin"; a viewer has none.</summary>
    public string? Route { get; set; }

    public required string ContainerUrl { get; set; }

    /// <summary>Classifications a viewer shows nodes of; a trailing <c>*</c> matches a prefix.</summary>
    public List<string> ViewerClassifications { get; set; } = [];

    /// <summary>File formats a viewer shows, e.g. <c>pdf</c>.</summary>
    public List<string> ViewerFormats { get; set; } = [];

    /// <summary>When a node has something for the viewer: <c>incoming:&lt;relation&gt;</c> or <c>outgoing:&lt;relation&gt;</c>.</summary>
    public string? ViewerIndicator { get; set; }

    /// <summary>The viewer follows a new selection itself and stays mounted.</summary>
    public bool ViewerKeepMounted { get; set; }

    /// <summary>The menu group of an app; a viewer is in no group.</summary>
    public Guid? GroupId { get; set; }

    [ForeignKey(nameof(GroupId))]
    public PluginGroup? Group { get; set; }

    public int Order { get; set; } = 0;

    /// <summary>The plugin id of a module of a client: <c>&lt;client id&gt;/&lt;module&gt;</c>, without a leading <c>./</c>.</summary>
    public static string IdOf(string clientId, string exposedModule) =>
        $"{clientId}/{(exposedModule.StartsWith("./", StringComparison.Ordinal) ? exposedModule[2..] : exposedModule)}";

    /// <summary>The client id in a plugin id: everything before the first <c>/</c>.</summary>
    public static string ClientIdOf(string pluginId)
    {
        var slash = pluginId.IndexOf('/');
        return slash < 0 ? pluginId : pluginId[..slash];
    }
}
