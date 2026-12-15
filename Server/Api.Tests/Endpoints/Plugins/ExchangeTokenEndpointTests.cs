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
using Microsoft.AspNetCore.Http;
using NSubstitute;
using Gaeco.PluginHost.Api.Endpoints.Plugins;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Services.Interfaces;

namespace Gaeco.PluginHost.Api.Tests.Endpoints.Plugins;

public class ExchangeTokenEndpointTests
{
    private readonly IPluginService _pluginService;

    public ExchangeTokenEndpointTests()
    {
        _pluginService = Substitute.For<IPluginService>();
        _pluginService.ExchangeToken(Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(new TokenResponse
            {
                AccessToken = "exchanged-token",
                TokenType = "Bearer",
                Scope = "openid",
                SessionState = "session-state",
                ExpiresIn = 300
            });
    }

    private ExchangeTokenEndpoint CreateEndpoint(
        string? authorizationHeader,
        string? routeClientId,
        params string[] licenseIds)
    {
        var endpoint = Factory.Create<ExchangeTokenEndpoint>(_pluginService);

        var claims = licenseIds.Select(id => new Claim("aud", id)).ToArray();
        endpoint.HttpContext.User = new ClaimsPrincipal(
            new ClaimsIdentity(claims, authenticationType: "Test"));

        if (authorizationHeader is not null)
            endpoint.HttpContext.Request.Headers.Authorization = authorizationHeader;

        if (routeClientId is not null)
            endpoint.HttpContext.Request.RouteValues["clientId"] = routeClientId;

        return endpoint;
    }

    /// <summary>
    /// The caller sends no body at all - the plugin ID is in the route and the
    /// token in the Authorization header. Declaring a request DTO here would make
    /// FastEndpoints demand a JSON content type and answer this with 415, which is
    /// exactly how this endpoint broke once.
    /// </summary>
    [Fact]
    public async Task HandleAsync_NeedsNoRequestBody()
    {
        // Arrange – no body, no Content-Type, as the shell sends it
        var endpoint = CreateEndpoint("Bearer caller-token", "plugin-a", "plugin-a");
        Assert.Null(endpoint.HttpContext.Request.ContentType);

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(200, endpoint.HttpContext.Response.StatusCode);
    }

    [Fact]
    public async Task HandleAsync_ExchangesTheBearerTokenFromTheHeader_WhenTheUserIsLicensed()
    {
        // Arrange
        var endpoint = CreateEndpoint("Bearer caller-token", "plugin-a", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert – the token that is exchanged is the caller's own, not one from the body
        await _pluginService.Received(1).ExchangeToken("caller-token", "plugin-a", Arg.Any<CancellationToken>());
        Assert.Equal(200, endpoint.HttpContext.Response.StatusCode);
    }

    [Fact]
    public async Task HandleAsync_ReturnsForbidden_WhenTheUserHoldsNoLicenseForThePlugin()
    {
        // Arrange – a caller with a valid token, asking for a plugin not in its "aud"
        var endpoint = CreateEndpoint("Bearer caller-token", "plugin-b", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(403, endpoint.HttpContext.Response.StatusCode);
        await _pluginService.DidNotReceiveWithAnyArgs().ExchangeToken(default!, default!, default);
    }

    [Fact]
    public async Task HandleAsync_ReturnsForbidden_WhenTheCallerHasNoLicensesAtAll()
    {
        // Arrange
        var endpoint = CreateEndpoint("Bearer caller-token", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(403, endpoint.HttpContext.Response.StatusCode);
        await _pluginService.DidNotReceiveWithAnyArgs().ExchangeToken(default!, default!, default);
    }

    [Fact]
    public async Task HandleAsync_ReturnsUnauthorized_WhenTheAuthorizationHeaderIsMissing()
    {
        // Arrange – licensed, but nothing to exchange
        var endpoint = CreateEndpoint(null, "plugin-a", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(401, endpoint.HttpContext.Response.StatusCode);
        await _pluginService.DidNotReceiveWithAnyArgs().ExchangeToken(default!, default!, default);
    }

    [Fact]
    public async Task HandleAsync_ReturnsUnauthorized_WhenTheAuthorizationHeaderIsNotABearerToken()
    {
        // Arrange
        var endpoint = CreateEndpoint("Basic dXNlcjpwYXNz", "plugin-a", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(401, endpoint.HttpContext.Response.StatusCode);
        await _pluginService.DidNotReceiveWithAnyArgs().ExchangeToken(default!, default!, default);
    }

    [Fact]
    public async Task HandleAsync_ReturnsUnauthorized_WhenTheBearerTokenIsEmpty()
    {
        // Arrange
        var endpoint = CreateEndpoint("Bearer   ", "plugin-a", "plugin-a");

        // Act
        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        // Assert
        Assert.Equal(401, endpoint.HttpContext.Response.StatusCode);
        await _pluginService.DidNotReceiveWithAnyArgs().ExchangeToken(default!, default!, default);
    }
}
