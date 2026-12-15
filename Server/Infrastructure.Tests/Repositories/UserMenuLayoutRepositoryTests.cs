// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Shouldly;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Infrastructure.Repositories;

namespace Gaeco.PluginHost.Infrastructure.Tests.Repositories;

public class UserMenuLayoutRepositoryTests
{
    private static UserMenuLayout Layout(string userId, string name, params string[] plugins) => new()
    {
        UserId = userId,
        Groups = [new UserMenuGroup(Guid.NewGuid(), name, [.. plugins])],
        UpdatedAt = new DateTimeOffset(2026, 11, 4, 12, 0, 0, TimeSpan.Zero),
    };

    [Fact]
    public void GetLayout_ReturnsNull_ForAUserWithoutAnArrangement()
    {
        // Arrange
        using var db = RepositoryTestDbContextFactory.Create();
        var sut = new UserMenuLayoutRepository(db);

        // Act & Assert
        sut.GetLayout("user-1").ShouldBeNull();
    }

    [Fact]
    public void SaveLayout_StoresTheGroupsWithTheirApps()
    {
        // Arrange
        using var db = RepositoryTestDbContextFactory.Create();
        var sut = new UserMenuLayoutRepository(db);
        var layout = Layout("user-1", "Mine", "a", "b");

        // Act
        sut.SaveLayout(layout);

        // Assert
        var stored = sut.GetLayout("user-1").ShouldNotBeNull();
        var group = stored.Groups.ShouldHaveSingleItem();
        group.Name.ShouldBe("Mine");
        group.Plugins.ShouldBe(["a", "b"]);
        stored.UpdatedAt.ShouldBe(layout.UpdatedAt);
    }

    [Fact]
    public void SaveLayout_ReplacesTheUsersEarlierArrangement_AndLeavesOthersAlone()
    {
        // Arrange
        using var db = RepositoryTestDbContextFactory.Create();
        var sut = new UserMenuLayoutRepository(db);
        sut.SaveLayout(Layout("user-1", "First", "a"));
        sut.SaveLayout(Layout("user-2", "Other", "c"));

        // Act
        sut.SaveLayout(Layout("user-1", "Second", "b"));

        // Assert
        sut.GetLayout("user-1")!.Groups.ShouldHaveSingleItem().Name.ShouldBe("Second");
        sut.GetLayout("user-2")!.Groups.ShouldHaveSingleItem().Name.ShouldBe("Other");
        db.UserMenuLayouts.Count().ShouldBe(2);
    }

    [Fact]
    public void DeleteLayout_DropsOnlyThatUsersArrangement()
    {
        // Arrange
        using var db = RepositoryTestDbContextFactory.Create();
        var sut = new UserMenuLayoutRepository(db);
        sut.SaveLayout(Layout("user-1", "Mine", "a"));
        sut.SaveLayout(Layout("user-2", "Other", "c"));

        // Act
        sut.DeleteLayout("user-1");
        sut.DeleteLayout("nobody");

        // Assert
        sut.GetLayout("user-1").ShouldBeNull();
        sut.GetLayout("user-2").ShouldNotBeNull();
    }
}
