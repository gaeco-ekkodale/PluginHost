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
using FastEndpoints;
using NSubstitute;
using Gaeco.PluginHost.Api.Endpoints.PluginGroups;
using Gaeco.PluginHost.Api.Endpoints.PluginMenu;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Tests.Endpoints.PluginMenu;

public class MyPluginLayoutEndpointTests
{
    private readonly IUserMenuLayoutRepository _layouts = Substitute.For<IUserMenuLayoutRepository>();

    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private static void SignIn(BaseEndpoint endpoint, string? userId)
    {
        var claims = userId is null ? Array.Empty<Claim>() : [new Claim("sub", userId)];
        endpoint.HttpContext.User = new ClaimsPrincipal(new ClaimsIdentity(claims, authenticationType: "Test"));
    }

    [Fact]
    public async Task Get_IsNotFound_WhileTheCallerUsesTheDefault()
    {
        // Arrange
        var endpoint = Factory.Create<GetMyPluginLayout>(_layouts);
        SignIn(endpoint, "user-1");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(404, endpoint.HttpContext.Response.StatusCode);
    }

    [Fact]
    public async Task Get_ReturnsTheCallersArrangement()
    {
        // Arrange
        var groupId = Guid.NewGuid();
        _layouts.GetLayout("user-1").Returns(new UserMenuLayout
        {
            UserId = "user-1",
            Groups = [new UserMenuGroup(groupId, "Mine", ["a", "b"])],
        });
        var endpoint = Factory.Create<GetMyPluginLayout>(_layouts);
        SignIn(endpoint, "user-1");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(200, endpoint.HttpContext.Response.StatusCode);
        var group = Assert.Single(endpoint.Response.Groups);
        Assert.Equal(groupId, group.GroupId);
        Assert.Equal("Mine", group.Name);
        Assert.Equal(["a", "b"], group.Plugins);
    }

    [Fact]
    public async Task Save_StoresTheArrangementForTheCallerOnly()
    {
        // Arrange
        var now = new DateTimeOffset(2026, 11, 4, 12, 0, 0, TimeSpan.Zero);
        var endpoint = Factory.Create<SaveMyPluginLayout>(_layouts, new FixedTime(now));
        SignIn(endpoint, "user-1");
        var groupId = Guid.NewGuid();
        var request = new SaveMyPluginLayoutRequest
        {
            Groups = [new PluginLayoutGroupEntry { GroupId = groupId, Name = "  Mine ", Plugins = ["a", "b", "a"] }],
        };

        // Act
        await endpoint.HandleAsync(request, TestContext.Current.CancellationToken);

        // Assert – the name is trimmed and an app listed twice is kept once
        Assert.Equal(200, endpoint.HttpContext.Response.StatusCode);
        _layouts.Received(1).SaveLayout(Arg.Is<UserMenuLayout>(layout =>
            layout.UserId == "user-1"
            && layout.UpdatedAt == now
            && layout.Groups.Count == 1
            && layout.Groups[0].GroupId == groupId
            && layout.Groups[0].Name == "Mine"
            && layout.Groups[0].Plugins.SequenceEqual(new[] { "a", "b" })));
    }

    [Fact]
    public async Task Save_IsUnauthorized_WhenTheTokenNamesNoUser()
    {
        // Arrange
        var endpoint = Factory.Create<SaveMyPluginLayout>(_layouts, TimeProvider.System);
        SignIn(endpoint, null);

        // Act
        await endpoint.HandleAsync(new SaveMyPluginLayoutRequest(), TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(401, endpoint.HttpContext.Response.StatusCode);
        _layouts.DidNotReceiveWithAnyArgs().SaveLayout(default!);
    }

    [Fact]
    public async Task Delete_DropsTheCallersArrangement()
    {
        // Arrange
        var endpoint = Factory.Create<DeleteMyPluginLayout>(_layouts);
        SignIn(endpoint, "user-1");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(200, endpoint.HttpContext.Response.StatusCode);
        _layouts.Received(1).DeleteLayout("user-1");
    }

    [Fact]
    public void TheDefaultArrangement_IsChangedByAdministratorsOnly()
    {
        // Arrange – Factory.Create runs Configure, which records the policies of the endpoint
        var groups = Substitute.For<IPluginGroupService>();
        var plugins = Substitute.For<IPluginService>();
        BaseEndpoint[] defaults =
        [
            Factory.Create<UpdatePluginLayout>(groups, plugins),
            Factory.Create<AddPluginGroup>(groups),
            Factory.Create<DeletePluginGroup>(groups),
        ];
        BaseEndpoint[] own =
        [
            Factory.Create<GetMyPluginLayout>(_layouts),
            Factory.Create<SaveMyPluginLayout>(_layouts, TimeProvider.System),
            Factory.Create<DeleteMyPluginLayout>(_layouts),
        ];

        // Assert
        Assert.All(defaults, endpoint => Assert.Contains("AdminOnly", endpoint.Definition.PreBuiltUserPolicies ?? []));
        Assert.All(own, endpoint => Assert.DoesNotContain("AdminOnly", endpoint.Definition.PreBuiltUserPolicies ?? []));
    }

    [Fact]
    public void Save_RefusesNullListsAsInvalid()
    {
        // Arrange – JSON null for the groups, a group or the apps of a group
        var validator = new SaveMyPluginLayoutValidator();
        SaveMyPluginLayoutRequest[] requests =
        [
            new() { Groups = null! },
            new() { Groups = [null!] },
            new() { Groups = [new PluginLayoutGroupEntry { GroupId = Guid.NewGuid(), Name = "Mine", Plugins = null! }] },
        ];

        // Assert – a 400, not an exception
        Assert.All(requests, request => Assert.False(validator.Validate(request).IsValid));
    }
}
