// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

namespace Gaeco.PluginHost.Domain.Models;

/// <summary>
/// How one user arranged the app menu for themselves. It overrides the default arrangement the
/// administrators set (the plugin groups and the order of their plugins) for that user only.
/// </summary>
public class UserMenuLayout
{
    /// <summary>The Keycloak user ID (the <c>sub</c> claim) of the user.</summary>
    public required string UserId { get; set; }

    /// <summary>The user's groups in their order, each with its apps in their order.</summary>
    public List<UserMenuGroup> Groups { get; set; } = [];

    /// <summary>When the user last saved the arrangement.</summary>
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>
/// One group of a user's own arrangement. Its ID is that of a default group when the user kept
/// one, so that apps added to that group later appear in it; a group the user made has an ID of
/// its own.
/// </summary>
/// <param name="GroupId">The ID of the group.</param>
/// <param name="Name">The name the user gave it.</param>
/// <param name="Plugins">The IDs of the apps in it, in their order.</param>
public record UserMenuGroup(Guid GroupId, string Name, List<string> Plugins);
