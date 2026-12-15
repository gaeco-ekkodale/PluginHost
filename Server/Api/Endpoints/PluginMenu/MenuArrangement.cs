// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Gaeco.PluginHost.Domain.Models;

namespace Gaeco.PluginHost.Api.Endpoints.PluginMenu;

/// <summary>
/// Lays a user's own arrangement over the default menu. The user's groups come first, in their
/// order, each with the apps the user put there that are still in the menu. An app the user has not
/// placed - one added since, or newly licensed - stays in its default group: in the user's group of
/// the same ID if they kept it, otherwise in that default group after the user's groups.
/// </summary>
public static class MenuArrangement
{
    /// <summary>The menu as the user sees it.</summary>
    /// <param name="defaultMenu">The default menu, only with the apps the user is licensed for.</param>
    /// <param name="layout">The user's own arrangement, or null for the default.</param>
    public static List<PluginMenuGroupDto> Apply(IReadOnlyList<PluginMenuGroupDto> defaultMenu, UserMenuLayout? layout)
    {
        if (layout is null) return [.. defaultMenu];

        var apps = defaultMenu
            .SelectMany(group => group.Plugins)
            .GroupBy(app => app.Id)
            .ToDictionary(same => same.Key, same => same.First());
        var placed = new HashSet<string>();

        var menu = layout.Groups
            .Select(group => new PluginMenuGroupDto
            {
                GroupId = group.GroupId,
                Name = group.Name,
                Plugins = [.. group.Plugins
                    .Where(id => apps.ContainsKey(id) && placed.Add(id))
                    .Select(id => apps[id])],
            })
            .ToList();

        foreach (var group in defaultMenu)
        {
            var unplaced = group.Plugins.Where(app => placed.Add(app.Id)).ToList();
            if (unplaced.Count == 0) continue;

            var kept = menu.FirstOrDefault(own => own.GroupId == group.GroupId);
            if (kept is not null)
                kept.Plugins.AddRange(unplaced);
            else
                menu.Add(new PluginMenuGroupDto { GroupId = group.GroupId, Name = group.Name, Plugins = unplaced });
        }

        return menu;
    }
}
