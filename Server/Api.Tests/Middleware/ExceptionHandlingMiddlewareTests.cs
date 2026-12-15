// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Middleware;
using Gaeco.PluginHost.Api.Services.Keycloak;

namespace Gaeco.PluginHost.Api.Tests.Middleware;

/// <summary>
/// The shell answers a 401 with a renew or a sign-in, a 503 with a retry, and
/// anything else with an error screen. A Keycloak failure that collapses into a
/// 500 makes it retry a token that can never work, or give up on an outage that
/// would have passed.
/// </summary>
public class ExceptionHandlingMiddlewareTests
{
    private static async Task<HttpContext> InvokeThrowing(Exception exception)
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        var middleware = new ExceptionHandlingMiddleware(
            _ => throw exception,
            Substitute.For<ILogger<ExceptionHandlingMiddleware>>());

        await middleware.InvokeAsync(context);
        return context;
    }

    [Fact]
    public async Task InvokeAsync_ReturnsUnauthorized_WhenKeycloakRejectsTheToken()
    {
        var context = await InvokeThrowing(new TokenExchangeRejectedException("invalid_token"));

        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
    }

    [Fact]
    public async Task InvokeAsync_ReturnsServiceUnavailableWithRetryAfter_WhenKeycloakIsUnreachable()
    {
        var context = await InvokeThrowing(new KeycloakUnavailableException("connection refused"));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, context.Response.StatusCode);
        Assert.False(string.IsNullOrEmpty(context.Response.Headers.RetryAfter));
    }

    [Fact]
    public async Task InvokeAsync_ReturnsInternalServerError_ForAnyOtherKeycloakFailure()
    {
        var context = await InvokeThrowing(new KeycloakException("Client not allowed to exchange"));

        Assert.Equal(StatusCodes.Status500InternalServerError, context.Response.StatusCode);
        Assert.True(string.IsNullOrEmpty(context.Response.Headers.RetryAfter));
    }
}
