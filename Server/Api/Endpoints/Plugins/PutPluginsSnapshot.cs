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
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Gaeco.PluginHost.Api.Core.Extensions;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Services.Apps;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Endpoints.Plugins;

public enum SnapshotPluginState
{
    Running,
    Stopped
}

/// <summary>
/// An MFE container, from its labels <c>app.mfe.*</c> and <c>app.client</c>. It provides one frontend: an app
/// (<c>app.mfe.route</c>) or a viewer (<c>app.mfe.viewer.title</c>, see <see cref="MfeLabels"/>).
/// </summary>
public class PutPluginsSnapshotItem
{
    /// <summary>The value of the label <c>app.client</c>: the client id of the module the MFE belongs to.</summary>
    public string? Client { get; set; }

    /// <summary>The plugin id <c>&lt;client id&gt;/&lt;module&gt;</c>.</summary>
    [JsonIgnore]
    public string Id => Plugin.IdOf(Client ?? string.Empty, ExposedModule ?? string.Empty);

    /// <summary>The name of an app in the menu.</summary>
    public string? DisplayName { get; set; }

    public string? Description { get; set; }

    /// <summary>Base URL of the container hosting the plugin, e.g. "http://my-plugin:8080".</summary>
    public required string ContainerBaseUrl { get; set; }

    /// <summary>Relative path to the plugin icon, e.g. "assets/icon.png".</summary>
    public string? IconPath { get; set; }

    /// <summary>Relative path to the module federation entry point, e.g. "assets/remoteEntry.js".</summary>
    public required string EntrypointPath { get; set; }

    /// <summary>Module name exposed by the plugin's module federation config.</summary>
    public required string ExposedModule { get; set; }

    /// <summary>Frontend route under which an app is mounted, e.g. "/my-plugin"; empty for a viewer.</summary>
    public string? Route { get; set; }

    public required SnapshotPluginState State { get; set; }

    /// <summary>
    /// The <c>app.*</c> labels of the container, for the viewer labels. When missing, those of the container in
    /// <see cref="PutPluginsSnapshotRequest.Containers"/> with the same <c>app.client</c> and
    /// <c>app.mfe.exposedModule</c> are read.
    /// </summary>
    public Dictionary<string, string?>? Labels { get; set; }

    /// <summary>The title of a viewer, from <c>app.mfe.viewer.title</c>.</summary>
    [JsonIgnore]
    public string? ViewerTitle => MfeLabels.Value(Labels ?? [], MfeLabels.ViewerTitle);

    /// <summary>What the container provides; null when it is both or neither.</summary>
    [JsonIgnore]
    public PluginKind? Kind => (string.IsNullOrWhiteSpace(Route), ViewerTitle is null) switch
    {
        (false, true) => PluginKind.App,
        (true, false) => PluginKind.Viewer,
        _ => null
    };

    /// <summary>The plugin as stored; group and order are assigned by the repository.</summary>
    public Plugin ToPlugin()
    {
        var labels = Labels ?? [];
        var viewer = Kind == PluginKind.Viewer;
        return new Plugin
        {
            Id = Id,
            Kind = viewer ? PluginKind.Viewer : PluginKind.App,
            DisplayName = (viewer ? ViewerTitle : DisplayName) ?? string.Empty,
            Description = Description,
            ExposedModule = ExposedModule,
            Route = viewer || string.IsNullOrWhiteSpace(Route) ? null : Route.StartsWith('/') ? Route : "/" + Route,
            ContainerUrl = ContainerBaseUrl,
            IconPath = IconPath,
            EntrypointPath = EntrypointPath,
            ViewerClassifications = viewer ? MfeLabels.List(labels, MfeLabels.ViewerClassifications) : [],
            ViewerFormats = viewer ? MfeLabels.Formats(labels) : [],
            ViewerIndicator = viewer ? MfeLabels.Value(labels, MfeLabels.ViewerIndicator) : null,
            ViewerKeepMounted = viewer && MfeLabels.IsTrue(labels, MfeLabels.ViewerKeepMounted),
        };
    }
}

/// <summary>A container with <c>app.*</c> labels, MFE or not.</summary>
public class PutPluginsSnapshotContainer
{
    /// <summary>The Compose service of the container.</summary>
    public required string Service { get; set; }

    /// <summary>All <c>app.*</c> labels of the container.</summary>
    public Dictionary<string, string?> Labels { get; set; } = [];
}

public class PutPluginsSnapshotRequest
{
    /// <summary>The MFE containers: the plugin catalog.</summary>
    public required List<PutPluginsSnapshotItem> Plugins { get; set; }

    /// <summary>All containers with <c>app.*</c> labels: the clients they declare are completed.</summary>
    public List<PutPluginsSnapshotContainer> Containers { get; set; } = [];

    /// <summary>Per client id the app servers its plugin tokens name in <c>aud</c> besides the client.</summary>
    public Dictionary<string, List<string>> Audiences { get; set; } = [];

    /// <summary>
    /// Gives each MFE without labels those of its container in <see cref="Containers"/>: the one with the same
    /// <c>app.client</c> and <c>app.mfe.exposedModule</c>, i.e. the same plugin id.
    /// </summary>
    public void CompleteLabels()
    {
        foreach (var item in (Plugins ?? []).Where(item => item is not null && (item.Labels is null || item.Labels.Count == 0)))
        {
            var container = (Containers ?? []).FirstOrDefault(c =>
                c?.Labels is not null
                && string.Equals(c.Labels.GetValueOrDefault(MfeLabels.Client), item.Client, StringComparison.Ordinal)
                && string.Equals(c.Labels.GetValueOrDefault(MfeLabels.ExposedModule), item.ExposedModule, StringComparison.Ordinal));
            if (container is not null)
                item.Labels = new Dictionary<string, string?>(container.Labels, StringComparer.Ordinal);
        }
    }
}

/// <summary>
/// What makes an MFE container a plugin; one that is not is left out of the catalog. It is an app (route and
/// display name) or a viewer (<c>app.mfe.viewer.title</c> and classifications or formats), not both.
/// </summary>
public class PutPluginsSnapshotItemValidator : AbstractValidator<PutPluginsSnapshotItem>
{
    public static readonly PutPluginsSnapshotItemValidator Instance = new();

    public PutPluginsSnapshotItemValidator()
    {
        RuleFor(x => x.Client)
            .Custom((client, context) =>
            {
                foreach (var error in AppLabels.ClientIdErrors(client))
                    context.AddFailure(nameof(PutPluginsSnapshotItem.Client), error);
            });

        RuleFor(x => x.ExposedModule)
            .NotEmpty().WithMessage("Module is required.");

        RuleFor(x => x.Kind)
            .NotNull()
            .WithMessage(x => string.IsNullOrWhiteSpace(x.Route)
                ? $"The container provides neither an app ({MfeLabels.Route}) nor a viewer ({MfeLabels.ViewerTitle})."
                : $"The container provides one frontend: an app ({MfeLabels.Route}) or a viewer ({MfeLabels.ViewerTitle}), not both.");

        RuleFor(x => x.DisplayName)
            .NotEmpty().WithMessage("DisplayName is required.")
            .When(x => x.Kind == PluginKind.App);

        RuleFor(x => x.Labels!)
            .Must(labels => MfeLabels.List(labels, MfeLabels.ViewerClassifications).Count > 0 || MfeLabels.Formats(labels).Count > 0)
            .WithMessage($"A viewer needs {MfeLabels.ViewerClassifications} or {MfeLabels.ViewerFormats}.")
            .Must(labels => MfeLabels.Value(labels, MfeLabels.ViewerIndicator) is not { } indicator || MfeLabels.IsIndicator(indicator))
            .WithMessage($"{MfeLabels.ViewerIndicator} is incoming:<relation IRI> or outgoing:<relation IRI>.")
            .When(x => x.Kind == PluginKind.Viewer);

        RuleFor(x => x.ContainerBaseUrl)
            .NotEmpty().WithMessage("ContainerBaseUrl is required.")
            .Matches(@"^https?://").WithMessage("ContainerBaseUrl must start with http:// or https://.");

        RuleFor(x => x.EntrypointPath)
            .NotEmpty().WithMessage("EntrypointPath is required.");
    }

    /// <summary>True when the item is a plugin.</summary>
    public static bool IsPlugin(PutPluginsSnapshotItem? item) => item is not null && Instance.Validate(item).IsValid;
}

public class PutPluginsSnapshotContainerValidator : Validator<PutPluginsSnapshotContainer>
{
    public PutPluginsSnapshotContainerValidator()
    {
        RuleFor(x => x.Service)
            .NotEmpty().WithMessage("Service is required.");
    }
}

/// <summary>
/// Refuses a snapshot without its lists, a container without its service, two MFEs with the same plugin id or route
/// and a client in audiences without its list of app servers.
/// An MFE that is no plugin (<see cref="PutPluginsSnapshotItemValidator"/>) is left out by the endpoint, not refused.
/// </summary>
public class PutPluginsSnapshotValidator : Validator<PutPluginsSnapshotRequest>
{
    public PutPluginsSnapshotValidator()
    {
        RuleFor(x => x.Plugins)
            .NotNull().WithMessage("Plugins are required.");

        RuleFor(x => x.Plugins)
            .Must(list => Unique(list, p => p.Id))
            .When(x => x.Plugins is not null)
            .WithMessage("Each module of a client may be provided by one MFE in the snapshot.");

        RuleFor(x => x.Plugins)
            .Must(list => Unique([.. list.Where(p => !string.IsNullOrWhiteSpace(p?.Route))], p => p.Route!))
            .When(x => x.Plugins is not null)
            .WithMessage("Route values in snapshot must be unique.");

        RuleFor(x => x.Containers)
            .NotNull().WithMessage("Containers must be a list.");

        RuleForEach(x => x.Containers)
            .SetValidator(new PutPluginsSnapshotContainerValidator());

        RuleFor(x => x.Audiences)
            .Must(audiences => audiences is null || audiences.Values.All(servers => servers is not null && servers.All(s => !string.IsNullOrWhiteSpace(s))))
            .WithMessage("Each client in audiences lists its app servers by name.");
    }

    /// <summary>Counts the MFEs with a plugin id - a valid client id and a module - before their labels are read.</summary>
    private static bool Unique(List<PutPluginsSnapshotItem> plugins, Func<PutPluginsSnapshotItem, string> key)
    {
        var keys = plugins
            .Where(p => p is not null && AppLabels.ClientIdErrors(p.Client).Count == 0 && !string.IsNullOrWhiteSpace(p.ExposedModule))
            .Select(key)
            .ToList();
        return keys.Distinct(StringComparer.Ordinal).Count() == keys.Count;
    }
}

/// <summary>
/// Applies a full snapshot the PlatformConfig Server passes on from the AppOrchestrator. Reconciles the plugins
/// (inserts, updates and removals) from the MFE containers, apps and viewers; the plugin id is
/// <c>&lt;client id&gt;/&lt;module&gt;</c> from <c>app.client</c> and <c>app.mfe.exposedModule</c>.
/// An MFE that is no plugin, e.g. without a valid client id, is left out with a log line, like invalid labels.
/// Keeps the app servers each client's plugin tokens name.
/// </summary>
public class PutPluginsSnapshot(
    IPluginRepository pluginRepository,
    IPluginService pluginService,
    IClientAudiencesRepository clientAudiences,
    IOptions<SignalROptions> signalROptions,
    ILogger<PutPluginsSnapshot> logger)
    : Endpoint<PutPluginsSnapshotRequest>
{
    public override void Configure()
    {
        Put("plugins");
        AuthSchemes(PlatformConfigAuthentication.Scheme);
        Policies(PlatformConfigAuthentication.Policy);
        Summary(s =>
        {
            s.Summary = "Applies a complete plugin snapshot.";
            s.Description = "Accepts the complete list of MFE containers the PlatformConfig Server passes on from the AppOrchestrator and reconciles the plugins (insert/update/delete). Each MFE is an app (app.mfe.route) or a viewer (app.mfe.viewer.*); the plugin id is <client id>/<module> from app.client and app.mfe.exposedModule; an MFE without a valid client id or required field is left out with a log line. The app servers in audiences are what the token exchange of each client asks for besides the client. Requires a token of the PlatformConfig Server's service account.";
            s.Response(200, "Snapshot was applied successfully.");
            s.Response(400, "Snapshot payload is invalid.");
            s.Response(401, "Missing or invalid token.");
            s.Response(403, "The token is not the PlatformConfig Server's.");
        });
    }

    public override async Task HandleAsync(PutPluginsSnapshotRequest req, CancellationToken ct)
    {
        try
        {
            req.CompleteLabels();
            var plugins = new List<PutPluginsSnapshotItem>();
            foreach (var item in req.Plugins.Where(item => item is not null))
            {
                var result = PutPluginsSnapshotItemValidator.Instance.Validate(item);
                if (result.IsValid)
                    plugins.Add(item);
                else
                    logger.LogWarning("Snapshot: the MFE {ContainerBaseUrl} is left out: {Errors}",
                        item.ContainerBaseUrl, string.Join(" ", result.Errors.Select(e => e.ErrorMessage)));
            }

            // Group and order are owned by the host, not by the snapshot sender: the repository
            // keeps them for known plugins and assigns them for new ones.
            var snapshotEntities = plugins.Select(snapshotPlugin => snapshotPlugin.ToPlugin()).ToList();

            // Which plugins were added/removed is decided inside the snapshot transaction.
            // Computing it here from a separate read would be wrong under concurrent snapshots:
            // a plugin inserted by a parallel request would show up as "added" in both requests
            // (or in neither), leaving clients unnotified.
            var snapshotResult = pluginRepository.ApplyPluginSnapshot(
                snapshotEntities, () => clientAudiences.Replace(req.Audiences ?? []));
            var addedPluginIds = snapshotResult.AddedPluginIds.ToList();
            var removedPluginIds = snapshotResult.RemovedPlugins.Select(p => p.Id).ToList();

            if (addedPluginIds.Count > 0 || removedPluginIds.Count > 0)
            {
                var removedPlugins = snapshotResult.RemovedPlugins
                    .Select(p => new PluginChangeItem
                    {
                        Id = p.Id,
                        Name = p.DisplayName,
                        Route = p.Route ?? string.Empty
                    })
                    .ToList();

                var addedPlugins = snapshotEntities
                    .Where(p => addedPluginIds.Contains(p.Id, StringComparer.Ordinal))
                    .Select(p => new PluginChangeItem
                    {
                        Id = p.Id,
                        Name = p.DisplayName,
                        Route = p.Route ?? string.Empty
                    })
                    .ToList();

                var message = $"Plugin-Katalog aktualisiert: {addedPluginIds.Count} hinzugefügt, {removedPluginIds.Count} entfernt.";
                await pluginService.PublishPluginChangeAsync(new PluginChangeEvent
                {
                    ChangeType = "catalog",
                    Operation = signalROptions.Value.Operation.PatchPlugins,
                    Message = message,
                    Source = "snapshot",
                    RequiresTokenRefresh = true,
                    AddedPluginIds = addedPluginIds,
                    RemovedPluginIds = removedPluginIds,
                    AddedPlugins = addedPlugins,
                    RemovedPlugins = removedPlugins,
                    TotalPlugins = snapshotEntities.Count
                });
            }

            await Send.OkAsync(ct);
        }
        catch (InvalidOperationException ex)
        {
            AddError(ex.Message);
            await Send.ErrorsAsync(400, ct);
        }
        catch (DbUpdateException ex)
        {
            AddError("Snapshot violates database constraints.");
            AddError(ex.InnerException?.Message ?? ex.Message);
            await Send.ErrorsAsync(400, ct);
        }
    }
}
