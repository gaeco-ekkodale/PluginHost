// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

namespace Gaeco.PluginHost.Api.Core.Options;

/// <summary>
/// The PlatformConfig Server registers the apps and passes the plugin snapshot on (<c>PUT /api/plugins</c>) with a token
/// of its service account from the realm of the PluginHost.
/// </summary>
public class PlatformConfigOptions
{
    public const string SectionName = "PlatformConfig";

    public const string DefaultClientId = "core-platform-config";

    /// <summary>The client of the PlatformConfig Server: the token's <c>azp</c>.</summary>
    public string ClientId { get; set; } = DefaultClientId;
}
