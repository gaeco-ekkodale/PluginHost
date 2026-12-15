// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Hubs;
using Gaeco.PluginHost.Api.Services;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Tests.Services;

/// <summary>How the file proxy passes conditional requests on and which caching it gives the browser.</summary>
public class PluginFileProxyTests
{
    private const string Token = "token";
    private readonly ContainerStub _container = new();
    private readonly PluginService _sut;

    public PluginFileProxyTests()
    {
        var plugins = Substitute.For<IPluginRepository>();
        plugins.GetPluginById("app-x/M").Returns(new Plugin
        {
            Id = "app-x/M",
            DisplayName = "X",
            ExposedModule = "./M",
            ContainerUrl = "http://x-client:80/",
            EntrypointPath = "/assets/remoteEntry.js",
        });

        var signedUrls = Substitute.For<ISignedUrlService>();
        signedUrls.ValidateJwtToken(Token).Returns(new PluginToken { PluginId = "app-x/M" });

        var httpClientFactory = Substitute.For<IHttpClientFactory>();
        httpClientFactory.CreateClient().Returns(new HttpClient(_container));
        httpClientFactory.CreateClient(Arg.Any<string>()).Returns(new HttpClient(_container));

        _sut = new PluginService(
            plugins,
            Substitute.For<IPluginGroupService>(),
            Substitute.For<IKeycloakClientManager>(),
            Substitute.For<IClientAudiencesRepository>(),
            signedUrls,
            Substitute.For<ILogger<PluginService>>(),
            Substitute.For<IHubContext<DataHub>>(),
            Options.Create(new SignalROptions { PluginEvent = "PluginChange", Operation = new Operation { AddPlugin = "Add", DeletePlugin = "Delete", PatchPlugins = "Patch" } }),
            httpClientFactory);
    }

    [Fact]
    public async Task TheRemoteEntry_IsRevalidated_WithTheContainersETag()
    {
        _container.Respond = _ => Ok("\"abc\"");

        var file = await _sut.GetPluginFileAsync(Token, "assets/remoteEntry.js");

        Assert.False(file.NotModified);
        Assert.Equal(PluginFileCaching.Revalidate, file.CacheControl);
        Assert.Equal("\"abc\"", file.ETag?.Tag);
        Assert.Equal("text/javascript", file.ContentType);
    }

    [Fact]
    public async Task AHashedChunk_IsImmutable()
    {
        _container.Respond = _ => Ok("\"abc\"");

        var file = await _sut.GetPluginFileAsync(Token, "assets/index-BtR3xK_a.js");

        Assert.Equal(PluginFileCaching.Immutable, file.CacheControl);
    }

    [Fact]
    public async Task TheBrowsersETag_GoesToTheContainer_AndItsNotModifiedComesBack()
    {
        _container.Respond = request =>
            request.Headers.IfNoneMatch.Any(t => t.Tag == "\"abc\"")
                ? new HttpResponseMessage(HttpStatusCode.NotModified) { Headers = { ETag = new EntityTagHeaderValue("\"abc\"") } }
                : Ok("\"def\"");

        var file = await _sut.GetPluginFileAsync(Token, "assets/remoteEntry.js", ifNoneMatch: "\"abc\"");

        Assert.True(file.NotModified);
        Assert.Null(file.Content);
        Assert.Equal("\"abc\"", file.ETag?.Tag);
        Assert.Equal(PluginFileCaching.Revalidate, file.CacheControl);
    }

    [Fact]
    public async Task AfterADeploy_TheOldETag_GetsTheNewFile()
    {
        _container.Respond = request =>
            request.Headers.IfNoneMatch.Any(t => t.Tag == "\"new\"")
                ? new HttpResponseMessage(HttpStatusCode.NotModified)
                : Ok("\"new\"");

        var file = await _sut.GetPluginFileAsync(Token, "assets/remoteEntry.js", ifNoneMatch: "\"old\"");

        Assert.False(file.NotModified);
        Assert.NotNull(file.Content);
        Assert.Equal("\"new\"", file.ETag?.Tag);
    }

    [Fact]
    public async Task IfModifiedSince_GoesToTheContainer_WithoutAnETag()
    {
        var since = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);
        _container.Respond = _ => new HttpResponseMessage(HttpStatusCode.NotModified);

        var file = await _sut.GetPluginFileAsync(Token, "icon.svg", ifModifiedSince: since);

        Assert.True(file.NotModified);
        Assert.Equal(since, _container.Last!.Headers.IfModifiedSince);
    }

    private static HttpResponseMessage Ok(string etag)
    {
        var response = new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent("export {}", System.Text.Encoding.UTF8, "text/javascript"),
        };
        response.Content.Headers.ContentType = new MediaTypeHeaderValue("text/javascript");
        response.Headers.ETag = new EntityTagHeaderValue(etag);
        return response;
    }

    private sealed class ContainerStub : HttpMessageHandler
    {
        public Func<HttpRequestMessage, HttpResponseMessage> Respond { get; set; } = _ => new HttpResponseMessage(HttpStatusCode.NotFound);
        public HttpRequestMessage? Last { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Last = request;
            return Task.FromResult(Respond(request));
        }
    }
}

public class PluginFileCachingTests
{
    [Theory]
    [InlineData("assets/index-BtR3xK_a.js")]
    [InlineData("assets/pdf.worker.min-yatZIOMy.mjs")]
    [InlineData("assets/__federation_shared_react-D2x-9qLm.js")]
    [InlineData("assets/style-a1b2c3d4.css")]
    public void BuildHashes_AreRecognised(string file) => Assert.True(PluginFileCaching.HasBuildHash(file));

    [Theory]
    [InlineData("assets/remoteEntry.js")]
    [InlineData("assets/my-settings.js")]
    [InlineData("Instance.svg")]
    [InlineData("ekkodale-logo.png")]
    [InlineData("assets/-Ab3.js")]
    public void PlainNames_AreNot(string file) => Assert.False(PluginFileCaching.HasBuildHash(file));

    [Fact]
    public void TheEntrypoint_IsRevalidated_EvenWithAHashInItsName() =>
        Assert.Equal(PluginFileCaching.Revalidate, PluginFileCaching.For("assets/remote-Ab3dE5fG.js", "/assets/remote-Ab3dE5fG.js"));
}
