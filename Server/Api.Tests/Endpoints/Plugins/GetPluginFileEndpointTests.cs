// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Net.Http.Headers;
using FastEndpoints;
using Microsoft.IdentityModel.Tokens;
using NSubstitute;
using Gaeco.PluginHost.Api.Endpoints.Plugins;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Services.Interfaces;

namespace Gaeco.PluginHost.Api.Tests.Endpoints.Plugins;

public class GetPluginFileEndpointTests
{
    private readonly IPluginService _pluginService = Substitute.For<IPluginService>();
    private readonly GetPluginFile _endpoint;

    public GetPluginFileEndpointTests()
    {
        _endpoint = Factory.Create<GetPluginFile>(_pluginService);
        _endpoint.HttpContext.Request.RouteValues["filename"] = "assets/remoteEntry.js";
    }

    [Fact]
    public async Task AnInvalidToken_Is401()
    {
        _pluginService.GetPluginFileAsync("bad", Arg.Any<string>(), Arg.Any<string?>(), Arg.Any<DateTimeOffset?>())
            .Returns<PluginFile>(_ => throw new SecurityTokenException("Invalid JWT token."));

        var ex = await Assert.ThrowsAsync<ValidationFailureException>(
            () => _endpoint.HandleAsync(new GetPluginFileRequest { Token = "bad" }, TestContext.Current.CancellationToken));

        Assert.Equal(401, ex.StatusCode);
    }

    [Fact]
    public async Task NotModified_Is304_WithTheValidatorAndCaching()
    {
        _endpoint.HttpContext.Request.Headers.IfNoneMatch = "\"abc\"";
        _pluginService.GetPluginFileAsync("t", "assets/remoteEntry.js", "\"abc\"", null)
            .Returns(new PluginFile(null, string.Empty, true, new EntityTagHeaderValue("\"abc\""), null, PluginFileCaching.Revalidate));

        await _endpoint.HandleAsync(new GetPluginFileRequest { Token = "t" }, TestContext.Current.CancellationToken);

        Assert.Equal(304, _endpoint.HttpContext.Response.StatusCode);
        Assert.Equal("\"abc\"", _endpoint.HttpContext.Response.Headers.ETag.ToString());
        Assert.Equal(PluginFileCaching.Revalidate, _endpoint.HttpContext.Response.Headers.CacheControl.ToString());
    }
}
