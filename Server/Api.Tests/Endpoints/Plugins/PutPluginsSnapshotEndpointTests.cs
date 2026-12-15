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
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Endpoints.Plugins;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Tests.Endpoints.Plugins;

public class PutPluginsSnapshotEndpointTests
{
    private readonly IPluginRepository _pluginRepository = Substitute.For<IPluginRepository>();
    private readonly IClientAudiencesRepository _audiences = Substitute.For<IClientAudiencesRepository>();
    private readonly PutPluginsSnapshot _endpoint;
    private List<Plugin> _applied = [];

    public PutPluginsSnapshotEndpointTests()
    {
        _endpoint = Factory.Create<PutPluginsSnapshot>(
            _pluginRepository,
            Substitute.For<IPluginService>(),
            _audiences,
            Options.Create(new SignalROptions { PluginEvent = "PluginChange", Operation = new Operation() }),
            NullLogger<PutPluginsSnapshot>.Instance);
        _pluginRepository.ApplyPluginSnapshot(Arg.Do<IEnumerable<Plugin>>(plugins => _applied = [.. plugins]), Arg.Any<Action?>())
            .Returns(call =>
            {
                call.ArgAt<Action?>(1)?.Invoke();
                return new PluginSnapshotResult([], []);
            });
    }

    private static PutPluginsSnapshotItem Item(string? client) => new()
    {
        Client = client,
        DisplayName = client ?? "none",
        ContainerBaseUrl = $"http://{client}-client:8080",
        EntrypointPath = "assets/remoteEntry.js",
        ExposedModule = "./Module",
        Route = $"/{client}",
        State = SnapshotPluginState.Running,
    };

    /// <summary>The plugin id is the client id in app.client and the module, without its leading ./.</summary>
    [Fact]
    public async Task HandleAsync_TakesThePluginIdsFromTheClientIds()
    {
        await _endpoint.HandleAsync(
            new PutPluginsSnapshotRequest { Plugins = [Item("core-use-case"), Item("app-excel-admin")] },
            TestContext.Current.CancellationToken);

        Assert.Equal(200, _endpoint.HttpContext.Response.StatusCode);
        Assert.Equal(["core-use-case/Module", "app-excel-admin/Module"], _applied.Select(p => p.Id));
    }

    /// <summary>An MFE without a valid client id is no plugin: it is left out, the rest of the snapshot applies.</summary>
    [Fact]
    public async Task HandleAsync_LeavesOutAnMfeWithoutAValidClientId()
    {
        var request = new PutPluginsSnapshotRequest
        {
            Plugins = [Item("core-use-case"), Item(null), Item(""), Item("use-case"), Item("core-graph")],
            Containers = [new() { Service = "use-case-client", Labels = new() { ["app.client"] = "core-use-case" } }],
        };
        Assert.True(new PutPluginsSnapshotValidator().Validate(request).IsValid);

        await _endpoint.HandleAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(200, _endpoint.HttpContext.Response.StatusCode);
        Assert.Equal(["core-use-case/Module"], _applied.Select(p => p.Id));
    }

    /// <summary>The app servers each client's plugin tokens name are kept as the PlatformConfig Server sends them.</summary>
    [Fact]
    public async Task HandleAsync_KeepsTheAudiencesOfTheClients()
    {
        await _endpoint.HandleAsync(new PutPluginsSnapshotRequest
        {
            Plugins = [Item("core-platform-config")],
            Audiences = new() { ["core-platform-config"] = ["core-guideline", "core-ontology"] },
        }, TestContext.Current.CancellationToken);

        Assert.Equal(200, _endpoint.HttpContext.Response.StatusCode);
        _audiences.Received(1).Replace(Arg.Is<IReadOnlyDictionary<string, List<string>>>(a =>
            a.Count == 1 && a["core-platform-config"].SequenceEqual(new[] { "core-guideline", "core-ontology" })));
    }

    [Fact]
    public void Validator_RefusesAClientWithoutItsListOfAppServers()
    {
        var result = new PutPluginsSnapshotValidator().Validate(new PutPluginsSnapshotRequest
        {
            Plugins = [],
            Audiences = new() { ["core-use-case"] = null! },
        });

        Assert.Single(result.Errors);
    }

    [Fact]
    public void Validator_RefusesAContainerWithoutService()
    {
        var result = new PutPluginsSnapshotValidator().Validate(new PutPluginsSnapshotRequest
        {
            Plugins = [],
            Containers = [new() { Service = "" }],
        });

        Assert.Single(result.Errors);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("use-case")]
    [InlineData("tools-use-case")]
    [InlineData("core-Use-case")]
    [InlineData("core-use.case")]
    [InlineData("core-use--case")]
    [InlineData("core-2d")]
    [InlineData("core-graph")]
    [InlineData("app-debug")]
    public void IsPlugin_IsFalseForAnEmptyMalformedOrReservedClientId(string? client) =>
        Assert.False(PutPluginsSnapshotItemValidator.IsPlugin(Item(client)));

    /// <summary>Two MFEs of one module of a client are refused; the second one may not hide the first.</summary>
    [Fact]
    public void Validator_RefusesTwoMfesOfOneModule()
    {
        var second = Item("core-use-case");
        second.Route = "/other";

        var result = new PutPluginsSnapshotValidator().Validate(
            new PutPluginsSnapshotRequest { Plugins = [Item("core-use-case"), second] });

        Assert.False(result.IsValid);
    }

    /// <summary>Items that are no plugins, null ones included, count in no rule over all items and never throw.</summary>
    [Fact]
    public void Validator_IgnoresItemsWithoutClientId_InTheRulesOverAllItems()
    {
        var other = Item(null);
        other.Route = "/core-use-case";

        var result = new PutPluginsSnapshotValidator().Validate(
            new PutPluginsSnapshotRequest { Plugins = [Item("core-use-case"), Item(null), other, null!] });

        Assert.True(result.IsValid);
    }

    [Fact]
    public void Validator_AcceptsAValidSnapshot() =>
        Assert.True(new PutPluginsSnapshotValidator().Validate(
            new PutPluginsSnapshotRequest { Plugins = [Item("core-use-case"), Item("app-excel-worker-2")] }).IsValid);

    private static PutPluginsSnapshotItem Viewer(string client, string module) => new()
    {
        Client = client,
        DisplayName = $"{client}-viewer",
        ContainerBaseUrl = $"http://{client}-viewer:8080",
        EntrypointPath = "assets/remoteEntry.js",
        ExposedModule = module,
        Route = "",
        State = SnapshotPluginState.Running,
    };

    private static Dictionary<string, string?> ViewerLabels(string client, string module, Dictionary<string, string?> viewer)
    {
        var labels = new Dictionary<string, string?> { ["app.client"] = client, ["app.mfe.exposedModule"] = module };
        foreach (var (key, value) in viewer) labels[key] = value;
        return labels;
    }

    /// <summary>
    /// An app and a viewer from one image are two plugins of one client; the viewer labels are read from its
    /// container in the list of all containers.
    /// </summary>
    [Fact]
    public async Task HandleAsync_ReadsAViewerFromTheLabelsOfItsContainer()
    {
        var app = Item("app-aasx");
        app.ExposedModule = "App";
        await _endpoint.HandleAsync(new PutPluginsSnapshotRequest
        {
            Plugins = [app, Viewer("app-aasx", "AasViewer")],
            Containers =
            [
                new() { Service = "app-aasx-client", Labels = new() { ["app.client"] = "app-aasx", ["app.mfe.exposedModule"] = "App", ["app.mfe.route"] = "/aasx" } },
                new()
                {
                    Service = "app-aasx-viewer",
                    Labels = ViewerLabels("app-aasx", "AasViewer", new()
                    {
                        ["app.mfe.viewer.title"] = "AAS",
                        ["app.mfe.viewer.classifications"] = "https://example.org/ifc/*, https://example.org/mont#AASResource",
                        ["app.mfe.viewer.formats"] = ".AASX",
                        ["app.mfe.viewer.indicator"] = "incoming:https://example.org/mont#isAbout",
                        ["app.mfe.viewer.keepMounted"] = "true",
                    }),
                },
            ],
        }, TestContext.Current.CancellationToken);

        Assert.Equal(200, _endpoint.HttpContext.Response.StatusCode);
        Assert.Equal(["app-aasx/App", "app-aasx/AasViewer"], _applied.Select(p => p.Id));
        Assert.All(_applied, p => Assert.Equal("app-aasx", p.ClientId));
        Assert.Equal(PluginKind.App, _applied[0].Kind);
        var viewer = _applied[1];
        Assert.Equal(PluginKind.Viewer, viewer.Kind);
        Assert.Equal("AAS", viewer.DisplayName);
        Assert.Null(viewer.Route);
        Assert.Equal(["https://example.org/ifc/*", "https://example.org/mont#AASResource"], viewer.ViewerClassifications);
        Assert.Equal(["aasx"], viewer.ViewerFormats);
        Assert.Equal("incoming:https://example.org/mont#isAbout", viewer.ViewerIndicator);
        Assert.True(viewer.ViewerKeepMounted);
    }

    /// <summary>Labels sent with the MFE itself are read as they are.</summary>
    [Fact]
    public async Task HandleAsync_ReadsAViewerFromTheLabelsOfTheMfe()
    {
        var pdf = Viewer("app-pdf", "PdfViewer");
        pdf.Labels = new() { ["app.mfe.viewer.title"] = "PDF", ["app.mfe.viewer.formats"] = "pdf" };

        await _endpoint.HandleAsync(new PutPluginsSnapshotRequest { Plugins = [pdf] }, TestContext.Current.CancellationToken);

        var viewer = Assert.Single(_applied);
        Assert.Equal("app-pdf/PdfViewer", viewer.Id);
        Assert.Equal(["pdf"], viewer.ViewerFormats);
        Assert.Empty(viewer.ViewerClassifications);
        Assert.False(viewer.ViewerKeepMounted);
    }

    /// <summary>A container provides an app or a viewer; one that is both, neither, or an incomplete viewer is left out.</summary>
    [Theory]
    [InlineData("/both", "Both", "pdf", null)]
    [InlineData("", null, "pdf", null)]
    [InlineData("", "No formats", null, null)]
    [InlineData("", "Bad indicator", "pdf", "isAbout")]
    public void IsPlugin_IsFalseForAContainerThatIsNoAppOrViewer(string route, string? title, string? formats, string? indicator)
    {
        var item = Viewer("app-pdf", "PdfViewer");
        item.Route = route;
        item.Labels = new()
        {
            ["app.mfe.viewer.title"] = title,
            ["app.mfe.viewer.formats"] = formats,
            ["app.mfe.viewer.indicator"] = indicator,
        };

        Assert.False(PutPluginsSnapshotItemValidator.IsPlugin(item));
    }

    /// <summary>Viewers have no route, so several of them do not collide.</summary>
    [Fact]
    public void Validator_AcceptsSeveralViewersWithoutRoute() =>
        Assert.True(new PutPluginsSnapshotValidator().Validate(
            new PutPluginsSnapshotRequest { Plugins = [Viewer("app-pdf", "PdfViewer"), Viewer("app-ifc", "IfcViewer")] }).IsValid);
}
