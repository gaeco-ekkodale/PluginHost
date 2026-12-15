// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using FastEndpoints;
using Gaeco.PluginHost.Api.Core.Extensions;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Shared.Mappers;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Endpoints.PluginMenu;

public class PluginMenuGroupDto
{
    public required Guid GroupId { get; set; }
    public required string Name { get; set; }
    public List<GetPluginDto> Plugins { get; set; } = [];
}

/// <summary>
/// Returns the plugin menu as the caller sees it: the default arrangement - groups ordered by their
/// <c>Order</c> field, each with its plugins also sorted by <c>Order</c> - with the caller's own
/// arrangement laid over it, if they made one (see <see cref="MenuArrangement"/>).
/// Plugin URLs (remote entry + icon) are signed and ready for the client to consume.
/// </summary>
public class GetPluginMenu(
    IPluginGroupService pluginGroupService,
    IPluginRepository pluginRepository,
    IUserMenuLayoutRepository userMenuLayouts,
    PluginMapper pluginMapper)
    : EndpointWithoutRequest<IEnumerable<PluginMenuGroupDto>>
{
    public override void Configure()
    {
        Get("plugin-menu");
        // Only authentication required – every logged-in user needs the menu.
        Policies();
        Summary(s =>
        {
            s.Summary = "Returns the full plugin navigation menu.";
            s.Description = "The default arrangement - groups sorted by Order, plugins within each group also sorted by Order - with the caller's own arrangement laid over it. Plugin URLs are pre-signed and can be used directly by the microfrontend shell.";
            s.Response<IEnumerable<PluginMenuGroupDto>>(200, "The ordered menu tree was returned.");
            s.Response(401, "The caller is not authenticated.");
        });
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var licenses = User.GetLicensedPluginIds();

        var groups = pluginGroupService.GetAllPluginGroups() ?? [];
        // Viewers are shown next to an app, not in the menu.
        var plugins = pluginRepository.GetAllPlugins()
            .Where(p => p.Kind == PluginKind.App && p.GroupId is not null && licenses.Contains(p.ClientId))
            .ToList();

        // Build a lookup: group -> plugins sorted by their persisted Order (= original array position)
        var pluginsByGroup = plugins
            .GroupBy(p => p.GroupId!.Value)
            .ToDictionary(g => g.Key, g => g.OrderBy(p => p.Order).ToList());

        var menu = groups
            .OrderBy(g => g.Order)
            .Select(group => new PluginMenuGroupDto
            {
                GroupId = group.GroupId,
                Name = group.Name,
                Plugins = pluginsByGroup.TryGetValue(group.GroupId, out var groupPlugins)
                    ? [.. groupPlugins.Select(p => pluginMapper.FromEntity(p))]
                    : []
            })
            .ToList();

        var userId = User.GetUserId();
        var layout = userId is null ? null : userMenuLayouts.GetLayout(userId);

        await Send.OkAsync(MenuArrangement.Apply(menu, layout), ct);
    }
}
