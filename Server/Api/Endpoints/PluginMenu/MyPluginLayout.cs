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
using FluentValidation;
using Gaeco.PluginHost.Api.Core.Extensions;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Endpoints.PluginMenu;

/// <summary>A user's own arrangement of the app menu.</summary>
public class MyPluginLayoutDto
{
    /// <summary>The user's groups in their order, each with its apps in their order.</summary>
    public List<PluginLayoutGroupEntry> Groups { get; set; } = [];

    /// <summary>When the user last saved it.</summary>
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>The arrangement a user saves for themselves.</summary>
public class SaveMyPluginLayoutRequest
{
    /// <summary>The groups in their order, each with its apps in their order.</summary>
    public List<PluginLayoutGroupEntry> Groups { get; set; } = [];
}

public class SaveMyPluginLayoutValidator : Validator<SaveMyPluginLayoutRequest>
{
    public SaveMyPluginLayoutValidator()
    {
        RuleFor(x => x.Groups)
            .Cascade(CascadeMode.Stop)
            .NotNull().WithMessage("Groups must not be null.")
            .Must(groups => groups.Count <= 100).WithMessage("At most 100 groups are allowed.");

        RuleForEach(x => x.Groups).NotNull().WithMessage("Groups must not be null.").ChildRules(group =>
        {
            group.RuleFor(g => g.GroupId)
                .NotEqual(Guid.Empty).WithMessage("GroupId must be a valid non-empty GUID.");
            group.RuleFor(g => g.Name)
                .NotEmpty().WithMessage("Group name must not be empty.")
                .MaximumLength(200);
            group.RuleFor(g => g.Plugins)
                .Cascade(CascadeMode.Stop)
                .NotNull().WithMessage("Plugins must not be null.")
                .Must(plugins => plugins.Count <= 500).WithMessage("At most 500 apps per group are allowed.");
            group.RuleForEach(g => g.Plugins)
                .NotEmpty().WithMessage("Plugin IDs must not be empty.")
                .MaximumLength(200);
        });
    }
}

/// <summary>Returns the caller's own arrangement of the app menu; 404 while they use the default.</summary>
public class GetMyPluginLayout(IUserMenuLayoutRepository layouts) : EndpointWithoutRequest<MyPluginLayoutDto>
{
    public override void Configure()
    {
        Get("plugin-menu/mine");
        // Every signed-in user arranges the menu for themselves.
        Policies();
        Summary(s =>
        {
            s.Summary = "Returns the caller's own arrangement of the app menu.";
            s.Response<MyPluginLayoutDto>(200, "The caller's arrangement.");
            s.Response(401, "The caller is not authenticated.");
            s.Response(404, "The caller uses the default arrangement.");
        });
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var userId = User.GetUserId();
        var layout = userId is null ? null : layouts.GetLayout(userId);
        if (layout is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(new MyPluginLayoutDto
        {
            Groups = [.. layout.Groups.Select(g => new PluginLayoutGroupEntry { GroupId = g.GroupId, Name = g.Name, Plugins = [.. g.Plugins] })],
            UpdatedAt = layout.UpdatedAt,
        }, ct);
    }
}

/// <summary>
/// Saves the caller's own arrangement of the app menu. It overrides the default for the caller only;
/// the other users and the default stay as they are.
/// </summary>
public class SaveMyPluginLayout(IUserMenuLayoutRepository layouts, TimeProvider clock) : Endpoint<SaveMyPluginLayoutRequest>
{
    public override void Configure()
    {
        Put("plugin-menu/mine");
        Policies();
        Summary(s =>
        {
            s.Summary = "Saves the caller's own arrangement of the app menu.";
            s.Description = "Group names and order and each app's group and order, for the caller only. Apps not listed stay in their default group.";
            s.Response(200, "The arrangement was saved.");
            s.Response(400, "The payload is invalid.");
            s.Response(401, "The caller is not authenticated.");
        });
    }

    public override async Task HandleAsync(SaveMyPluginLayoutRequest req, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        layouts.SaveLayout(new UserMenuLayout
        {
            UserId = userId,
            Groups = [.. req.Groups.Select(g => new UserMenuGroup(g.GroupId, g.Name.Trim(), [.. g.Plugins.Distinct()]))],
            UpdatedAt = clock.GetUtcNow(),
        });

        await Send.OkAsync(ct);
    }
}

/// <summary>Drops the caller's own arrangement: they see the default arrangement again.</summary>
public class DeleteMyPluginLayout(IUserMenuLayoutRepository layouts) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Delete("plugin-menu/mine");
        Policies();
        Summary(s =>
        {
            s.Summary = "Resets the caller's app menu to the default arrangement.";
            s.Response(200, "The caller sees the default arrangement.");
            s.Response(401, "The caller is not authenticated.");
        });
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        layouts.DeleteLayout(userId);
        await Send.OkAsync(ct);
    }
}
