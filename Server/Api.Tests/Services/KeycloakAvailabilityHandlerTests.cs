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
using Gaeco.PluginHost.Api.Services.Keycloak;

namespace Gaeco.PluginHost.Api.Tests.Services;

public class KeycloakAvailabilityHandlerTests
{
    private sealed class StubHandler(Func<CancellationToken, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(respond(cancellationToken));
    }

    private static HttpMessageInvoker CreateInvoker(Func<CancellationToken, HttpResponseMessage> respond) =>
        new(new KeycloakAvailabilityHandler { InnerHandler = new StubHandler(respond) });

    private static HttpRequestMessage Request() => new(HttpMethod.Get, "http://keycloak.test/");

    /// <summary>
    /// The admin calls treat a failed sub-call as "skip it and carry on". Throwing
    /// on a 5xx here once aborted whole plugin registrations.
    /// </summary>
    [Fact]
    public async Task SendAsync_PassesErrorResponsesThrough()
    {
        using var invoker = CreateInvoker(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));

        using var request = Request();
        using var response = await invoker.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Fact]
    public async Task SendAsync_ReportsAnOutage_WhenThereIsNoConnection()
    {
        using var invoker = CreateInvoker(_ => throw new HttpRequestException("Connection refused"));
        using var request = Request();

        await Assert.ThrowsAsync<KeycloakUnavailableException>(
            () => invoker.SendAsync(request, TestContext.Current.CancellationToken));
    }

    /// <summary>A caller that gives up is not a Keycloak outage.</summary>
    [Fact]
    public async Task SendAsync_LetsTheCallersOwnCancellationThrough()
    {
        using var cts = new CancellationTokenSource();
        using var invoker = CreateInvoker(ct =>
        {
            cts.Cancel();
            ct.ThrowIfCancellationRequested();
            return new HttpResponseMessage(HttpStatusCode.OK);
        });

        using var request = Request();

        await Assert.ThrowsAsync<OperationCanceledException>(
            () => invoker.SendAsync(request, cts.Token));
    }
}
