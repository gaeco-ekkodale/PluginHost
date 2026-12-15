// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

namespace Gaeco.PluginHost.Domain.Models;

/// <summary>
/// The app servers the plugin tokens of a client name in <c>aud</c> besides the client itself, as the PlatformConfig
/// Server reports them with the plugins.
/// </summary>
public class ClientAudiences
{
    /// <summary>The client id of a module, e.g. <c>core-use-case</c>.</summary>
    public required string ClientId { get; set; }

    /// <summary>The client ids of the app servers.</summary>
    public List<string> Audiences { get; set; } = [];
}
