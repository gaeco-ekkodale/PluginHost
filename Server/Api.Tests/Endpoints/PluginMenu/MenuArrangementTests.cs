// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Gaeco.PluginHost.Api.Endpoints.PluginMenu;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Domain.Models;

namespace Gaeco.PluginHost.Api.Tests.Endpoints.PluginMenu;

public class MenuArrangementTests
{
    private static readonly Guid Work = Guid.NewGuid();
    private static readonly Guid Setup = Guid.NewGuid();

    private static GetPluginDto App(string id) => new()
    {
        Id = id,
        ClientId = id,
        Kind = "app",
        Name = id,
        Module = "./App",
        Route = $"/{id}",
        Url = $"https://example.org/{id}/remoteEntry.js",
    };

    /// <summary>Two default groups: Work with a and b, Setup with c.</summary>
    private static List<PluginMenuGroupDto> DefaultMenu() =>
    [
        new() { GroupId = Work, Name = "Work", Plugins = [App("a"), App("b")] },
        new() { GroupId = Setup, Name = "Setup", Plugins = [App("c")] },
    ];

    private static UserMenuLayout Own(params UserMenuGroup[] groups) => new() { UserId = "user-1", Groups = [.. groups] };

    /// <summary>The menu as text, one entry per group: "Work: a, b".</summary>
    private static List<string> Shape(IEnumerable<PluginMenuGroupDto> menu) =>
        [.. menu.Select(g => $"{g.Name}: {string.Join(", ", g.Plugins.Select(p => p.Id))}")];

    [Fact]
    public void Apply_WithoutAnArrangement_ReturnsTheDefault()
    {
        // Act
        var menu = MenuArrangement.Apply(DefaultMenu(), null);

        // Assert
        Assert.Equal(["Work: a, b", "Setup: c"], Shape(menu));
    }

    [Fact]
    public void Apply_PutsTheUsersGroupsFirst_InTheirOrder()
    {
        // Arrange – the user swapped the groups, renamed one and reversed its apps
        var layout = Own(
            new UserMenuGroup(Setup, "Admin", ["c"]),
            new UserMenuGroup(Work, "Work", ["b", "a"]));

        // Act
        var menu = MenuArrangement.Apply(DefaultMenu(), layout);

        // Assert
        Assert.Equal(["Admin: c", "Work: b, a"], Shape(menu));
    }

    [Fact]
    public void Apply_PutsAnAppTheUserDidNotPlace_IntoTheirGroupOfTheSameId()
    {
        // Arrange – b came later and is in no arrangement; the user kept the group Work
        var layout = Own(
            new UserMenuGroup(Work, "My work", ["a"]),
            new UserMenuGroup(Setup, "Setup", ["c"]));

        // Act
        var menu = MenuArrangement.Apply(DefaultMenu(), layout);

        // Assert
        Assert.Equal(["My work: a, b", "Setup: c"], Shape(menu));
    }

    [Fact]
    public void Apply_PutsAnAppTheUserDidNotPlace_IntoItsDefaultGroupAfterTheirs()
    {
        // Arrange – the user made one group of their own and left Setup out
        var mine = Guid.NewGuid();
        var layout = Own(new UserMenuGroup(mine, "Mine", ["b", "a"]));

        // Act
        var menu = MenuArrangement.Apply(DefaultMenu(), layout);

        // Assert
        Assert.Equal(["Mine: b, a", "Setup: c"], Shape(menu));
    }

    [Fact]
    public void Apply_LeavesOutAppsNoLongerInTheMenu_AndShowsAnAppOnce()
    {
        // Arrange – "gone" was removed or is not licensed; "a" is listed twice
        var layout = Own(
            new UserMenuGroup(Work, "Work", ["gone", "a"]),
            new UserMenuGroup(Setup, "Setup", ["a", "c"]));

        // Act
        var menu = MenuArrangement.Apply(DefaultMenu(), layout);

        // Assert
        Assert.Equal(["Work: a, b", "Setup: c"], Shape(menu));
    }
}
