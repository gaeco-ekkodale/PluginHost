// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Gaeco.PluginHost.Api.Core.Options;
using Gaeco.PluginHost.Api.Shared.DTOs;
using Gaeco.PluginHost.Api.Hubs;
using Gaeco.PluginHost.Api.Services.Interfaces;
using Gaeco.PluginHost.Api.Services.Interfaces.Keycloak;
using Gaeco.PluginHost.Domain.Models;
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Api.Services;

/// <summary>
/// Implementation of the IPluginService interface.
/// Manages plugin operations including adding, deleting, and retrieving plugin files.
/// </summary>
public class PluginService : IPluginService
{
    private readonly IPluginRepository _pluginRepository;
    private readonly IPluginGroupService _pluginGroupService;
    private readonly IKeycloakClientManager _keycloakClientManager;
    private readonly IClientAudiencesRepository _clientAudiences;
    private readonly ISignedUrlService _signedUrlService;
    private readonly ILogger<PluginService> _logger;
    private readonly IHubContext<DataHub> _hubContext;
    private readonly SignalROptions _signalROptions;
    private readonly HttpClient _httpClient;

    /// <summary>
    /// Initializes a new instance of the PluginService class.
    /// </summary>
    /// <param name="pluginRepository">The plugin repository</param>
    /// <param name="keycloakHelper">The Keycloak helper service</param>
    /// <param name="signedUrlService">The signed URL service</param>
    /// <param name="logger">The logger</param>
    /// <param name="signalROptions">The options for SignalR defining messaging.</param>
    public PluginService(
        IPluginRepository pluginRepository,
        IPluginGroupService pluginGroupService,
        IKeycloakClientManager keycloakClientManager,
        IClientAudiencesRepository clientAudiences,
        ISignedUrlService signedUrlService,
        ILogger<PluginService> logger,
        IHubContext<DataHub> hubContext,
        IOptions<SignalROptions> signalROptions,
        IHttpClientFactory httpClientFactory)
    {
        _pluginRepository = pluginRepository;
        _pluginGroupService = pluginGroupService;
        _keycloakClientManager = keycloakClientManager;
        _clientAudiences = clientAudiences;
        _signedUrlService = signedUrlService;
        _logger = logger;
        _hubContext = hubContext;
        _signalROptions = signalROptions.Value;
        _httpClient = httpClientFactory.CreateClient();
    }

    /// <inheritdoc />
    public async Task RegisterPluginAsync(Plugin plugin)
    {
        try
        {
            // Data is already set by the endpoint, just validate
            if (string.IsNullOrEmpty(plugin.ContainerUrl))
            {
                throw new ArgumentException("ContainerUrl is required for container plugins");
            }

            if (string.IsNullOrEmpty(plugin.EntrypointPath))
            {
                throw new ArgumentException("EntrypointPath is required for container plugins");
            }

            plugin.GroupId = ResolveDefaultGroup();

            // Add plugin to the database
            _pluginRepository.AddPlugin(plugin);

            await PublishPluginChangeAsync(new PluginChangeEvent
            {
                ChangeType = "catalog",
                Operation = _signalROptions.Operation.AddPlugin,
                Message = $"Plugin '{plugin.DisplayName}' wurde hinzugefügt.",
                Source = "create",
                RequiresTokenRefresh = true,
                AddedPluginIds = [plugin.Id],
                AddedPlugins =
                [
                    new PluginChangeItem
                    {
                        Id = plugin.Id,
                        Name = plugin.DisplayName,
                        Route = plugin.Route ?? string.Empty
                    }
                ],
                TotalPlugins = (_pluginRepository.GetAllPlugins() ?? []).Count
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error registering container plugin {PluginId}", plugin.Id);
            throw;
        }
    }

    /// <inheritdoc />
    public async Task DeletePluginAsync(string pluginId)
    {
        try
        {
            var plugin = _pluginRepository.GetPluginById(pluginId) ?? throw new FileNotFoundException($"Plugin with ID {pluginId} not found");

            // Delete plugin from the database
            _pluginRepository.DeletePlugin(pluginId);

            await PublishPluginChangeAsync(new PluginChangeEvent
            {
                ChangeType = "catalog",
                Operation = _signalROptions.Operation.DeletePlugin,
                Message = $"Plugin '{plugin.DisplayName}' wurde entfernt.",
                Source = "delete",
                RequiresTokenRefresh = true,
                RemovedPluginIds = [pluginId],
                RemovedPlugins =
                [
                    new PluginChangeItem
                    {
                        Id = plugin.Id,
                        Name = plugin.DisplayName,
                        Route = plugin.Route ?? string.Empty
                    }
                ],
                TotalPlugins = (_pluginRepository.GetAllPlugins() ?? []).Count
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deleting plugin {PluginId}", pluginId);
            throw;
        }
    }

    /// <inheritdoc />
    public async Task<PluginFile> GetPluginFileAsync(string token, string filename, string? ifNoneMatch = null, DateTimeOffset? ifModifiedSince = null)
    {
        try
        {
            var pluginToken = _signedUrlService.ValidateJwtToken(token)
                ?? throw new SecurityTokenException("Invalid JWT token.");

            if (!string.IsNullOrEmpty(pluginToken.Filename) &&
                !string.Equals(pluginToken.Filename, filename, StringComparison.OrdinalIgnoreCase))
            {
                throw new UnauthorizedAccessException($"Token is not valid for file {filename}");
            }

            var plugin = _pluginRepository.GetPluginById(pluginToken.PluginId)
                ?? throw new FileNotFoundException($"Plugin with ID {pluginToken.PluginId} not found");

            // Build URL: ensure we handle slashes correctly
            var baseUrl = plugin.ContainerUrl.TrimEnd('/');
            var relativePath = filename.TrimStart('/');
            var url = $"{baseUrl}/{relativePath}";

            _logger.LogInformation("Proxying request to: {Url}", url);

            // The browser's conditional request goes on to the container, which knows whether the file changed.
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            if (!string.IsNullOrEmpty(ifNoneMatch))
                request.Headers.TryAddWithoutValidation("If-None-Match", ifNoneMatch);
            else if (ifModifiedSince is { } since)
                request.Headers.IfModifiedSince = since;

            var response = await _httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);

            if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
            {
                throw new FileNotFoundException($"File {filename} not found at {url}");
            }

            var cacheControl = PluginFileCaching.For(relativePath, plugin.EntrypointPath);
            var etag = response.Headers.ETag;
            var lastModified = response.Content.Headers.LastModified;

            if (response.StatusCode == System.Net.HttpStatusCode.NotModified)
            {
                response.Dispose();
                return new PluginFile(null, string.Empty, true, etag, lastModified, cacheControl);
            }

            response.EnsureSuccessStatusCode();

            var contentType = response.Content.Headers.ContentType?.ToString() ?? "application/octet-stream";
            var stream = await response.Content.ReadAsStreamAsync();

            return new PluginFile(stream, contentType, false, etag, lastModified, cacheControl);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error serving plugin file {Filename}", filename);
            throw;
        }
    }

    /// <summary>
    /// Generates a token for plugin access.
    /// </summary>
    /// <param name="pluginId">The plugin ID to generate a token for</param>
    /// <returns>A JWT token for accessing the plugin</returns>
    public string GeneratePluginToken(string pluginId)
    {
        return _signedUrlService.GenerateToken(new PluginToken { PluginId = pluginId });
    }

    public async Task<TokenResponse> ExchangeToken(string accessToken, string targetClientId, CancellationToken ct)
    {
        return await _keycloakClientManager.ExchangeToken(
            accessToken, targetClientId, _clientAudiences.GetAudiences(targetClientId), ct);
    }

    public Task EnablePluginAsync(string pluginId)
    {
        throw new NotImplementedException();
    }

    public Task DisablePluginAsync(string pluginId)
    {
        throw new NotImplementedException();
    }

    /// <inheritdoc />
    /// <summary>
    /// Returns the GroupId of the first empty group, or creates a new "Neue Plugins" group.
    /// </summary>
    private Guid ResolveDefaultGroup()
    {
        var allGroups = _pluginGroupService.GetAllPluginGroups() ?? [];
        var usedGroupIds = (_pluginRepository.GetAllPlugins() ?? [])
            .Select(p => p.GroupId)
            .ToHashSet();

        var emptyGroup = allGroups.FirstOrDefault(g => !usedGroupIds.Contains(g.GroupId));
        if (emptyGroup is not null)
            return emptyGroup.GroupId;

        var newGroup = new PluginGroup
        {
            GroupId = Guid.NewGuid(),
            Name = "Neue Plugins",
            Order = allGroups.Count
        };
        _pluginGroupService.AddPluginGroup(newGroup);
        return newGroup.GroupId;
    }

    public async Task PatchPluginOrdersAsync(IEnumerable<PluginOrderPatch> patches)
    {
        try
        {
            _pluginRepository.PatchPluginOrders(patches);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error patching plugin orders");
            throw;
        }
    }

    public async Task PublishPluginChangeAsync(PluginChangeEvent changeEvent)
    {
        await _hubContext.Clients.All.SendAsync(_signalROptions.PluginEvent, changeEvent);
    }
}