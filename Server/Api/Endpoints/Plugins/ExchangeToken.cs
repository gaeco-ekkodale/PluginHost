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
using Gaeco.PluginHost.Api.Core.Extensions;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Services.Interfaces;

namespace Gaeco.PluginHost.Api.Endpoints.Plugins;

/// <summary>
/// Exchanges the caller's own access token for one scoped to a specific plugin client.
/// Used in the microfrontend architecture so a plugin can authorize against its own backend.
///
/// Deliberately an <c>EndpointWithoutRequest</c>: everything it needs is the route
/// and the Authorization header, so there is no request body. Declaring a request
/// DTO would make FastEndpoints expect a JSON body on this POST and answer a
/// body-less call with 415 Unsupported Media Type.
/// </summary>
public class ExchangeTokenEndpoint(IPluginService pluginService)
    : EndpointWithoutRequest<TokenResponse>
{
    private const string BearerScheme = "Bearer";

    public override void Configure()
    {
        Post("plugins/{clientId}/token");
        // Authentication is required; which clients a caller may exchange for is
        // decided by the licence check below.
        Summary(s =>
        {
            s.Summary = "Exchanges the caller's access token for one valid for a specific client.";
            s.Description = "The token to exchange is read from the Authorization header. The caller must hold a licence for the requested plugin, i.e. the plugin must appear in the \"aud\" claims of its token - the same rule that decides which plugins the menu shows.";
            s.Response<TokenResponse>(200, "Returns the new token response.");
            s.Response(400, "The client ID is missing.");
            s.Response(401, "The caller is not authenticated, or Keycloak rejected its token because the session has ended.");
            s.Response(403, "The caller holds no licence for this plugin.");
            s.Response(503, "Keycloak is unreachable; retry later.");
        });
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var clientId = Route<string>("clientId");
        if (string.IsNullOrWhiteSpace(clientId))
        {
            await Send.ErrorsAsync(cancellation: ct);
            return;
        }

        // Taking the token from the header rather than the body means a caller
        // can only ever exchange the token it was authenticated with. Accepting
        // it from the body let anyone hand in any token they had picked up.
        // Authentication has already validated this header, so in production the
        // guard below cannot trip - it only keeps the failure honest if the
        // endpoint is ever reached without the middleware.
        if (!AuthenticationHeaderValue.TryParse(HttpContext.Request.Headers.Authorization, out var authorization)
            || !BearerScheme.Equals(authorization.Scheme, StringComparison.OrdinalIgnoreCase)
            || string.IsNullOrWhiteSpace(authorization.Parameter))
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        // GetPluginMenu decides what the user gets to see by the same rule, so
        // any plugin a user can open is a plugin they can exchange a token for.
        if (!User.IsLicensedFor(clientId))
        {
            await Send.ForbiddenAsync(ct);
            return;
        }

        // A session Keycloak no longer knows (401) and an unreachable Keycloak
        // (503) are mapped by ExceptionHandlingMiddleware.
        var result = await pluginService.ExchangeToken(authorization.Parameter, clientId, ct);
        await Send.OkAsync(result, ct);
    }
}
