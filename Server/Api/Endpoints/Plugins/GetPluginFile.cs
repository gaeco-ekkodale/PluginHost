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
using Microsoft.IdentityModel.Tokens;
using Gaeco.PluginHost.Api.Services.Interfaces;

namespace Gaeco.PluginHost.Api.Endpoints.Plugins;

/// <summary>
/// Request payload for retrieving a plugin file via signed token.
/// </summary>
public class GetPluginFileRequest
{
    /// <summary>Signed JWT that grants access to the plugin's files.</summary>
    [BindFrom("token")]
    public string Token { get; set; } = string.Empty;

    }

/// <summary>
/// Serves plugin files (JS modules, icons, etc.) by proxying them from the plugin container.
/// Uses a signed token for validation, allowing secure public access without login.
/// This endpoint intentionally allows anonymous access so microfrontends can load freely.
/// Supports sub-paths via the catch-all route segment.
/// The token is the same all day (see <see cref="Gaeco.PluginHost.Api.Services.SignedUrlService.Window"/>), so the browser
/// caches the files as <see cref="Gaeco.PluginHost.Api.Shared.DTOs.PluginFileCaching"/> says.
/// </summary>
public class GetPluginFile(IPluginService pluginService)
    : Endpoint<GetPluginFileRequest>
{
    public override void Configure()
    {
        Get("plugins/{token}/{**filename}");
        AllowAnonymous();
        Summary(s =>
        {
            s.Summary = "Retrieves a plugin file by token and file path.";
            s.Description = "Proxies a file from the plugin container after validating the signed URL token. No user login is required; the signed token provides scoped access.";
            s.Response(200, "Returns the requested file with its correct content type.");
            s.Response(304, "The browser's copy is still current (If-None-Match or If-Modified-Since).");
            s.Response(401, "The signed token is invalid or has expired.");
            s.Response(403, "The token does not grant access to the requested file.");
            s.Response(404, "The requested file was not found in the plugin container.");
        });
    }

    public override async Task HandleAsync(GetPluginFileRequest req, CancellationToken ct)
    {
        var filename = HttpContext.Request.RouteValues["filename"]?.ToString() ?? string.Empty;
        try
        {
            var headers = HttpContext.Request.GetTypedHeaders();
            var file = await pluginService.GetPluginFileAsync(
                req.Token, filename, HttpContext.Request.Headers.IfNoneMatch.ToString(), headers.IfModifiedSince);

            var response = HttpContext.Response.GetTypedHeaders();
            HttpContext.Response.Headers.CacheControl = file.CacheControl;
            if (file.ETag is not null)
                HttpContext.Response.Headers.ETag = file.ETag.ToString();
            response.LastModified = file.LastModified;

            if (file.NotModified)
            {
                await Send.ResultAsync(TypedResults.StatusCode(StatusCodes.Status304NotModified));
                return;
            }

            await Send.StreamAsync(file.Content!, contentType: file.ContentType, cancellation: ct);
        }
        catch (SecurityTokenException)
        {
            ThrowError("The token is invalid or has expired.", 401);
        }
        catch (UnauthorizedAccessException)
        {
            ThrowError("Access denied.", 403);
        }
        catch (FileNotFoundException)
        {
            await Send.NotFoundAsync(ct);
        }
    }
}
