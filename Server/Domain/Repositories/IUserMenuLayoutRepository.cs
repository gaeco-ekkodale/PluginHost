// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Gaeco.PluginHost.Domain.Models;

namespace Gaeco.PluginHost.Domain.Repositories;

/// <summary>The arrangements users made of the app menu for themselves.</summary>
public interface IUserMenuLayoutRepository
{
    /// <summary>The arrangement of the user, or null when they use the default.</summary>
    /// <param name="userId">The Keycloak user ID.</param>
    UserMenuLayout? GetLayout(string userId);

    /// <summary>Stores the arrangement of a user, replacing the one they had.</summary>
    /// <param name="layout">The arrangement.</param>
    void SaveLayout(UserMenuLayout layout);

    /// <summary>Drops the arrangement of a user, who then sees the default again.</summary>
    /// <param name="userId">The Keycloak user ID.</param>
    void DeleteLayout(string userId);
}
