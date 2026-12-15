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
using Gaeco.PluginHost.Domain.Repositories;

namespace Gaeco.PluginHost.Infrastructure.Repositories;

/// <summary>Stores the users' own arrangements of the app menu, one row per user.</summary>
public class UserMenuLayoutRepository(PluginHostDbContext dbContext) : IUserMenuLayoutRepository
{
    /// <inheritdoc />
    public UserMenuLayout? GetLayout(string userId) =>
        dbContext.UserMenuLayouts.FirstOrDefault(l => l.UserId == userId);

    /// <inheritdoc />
    public void SaveLayout(UserMenuLayout layout)
    {
        var existing = dbContext.UserMenuLayouts.FirstOrDefault(l => l.UserId == layout.UserId);
        if (existing is null)
        {
            dbContext.UserMenuLayouts.Add(layout);
        }
        else
        {
            existing.Groups = layout.Groups;
            existing.UpdatedAt = layout.UpdatedAt;
        }

        dbContext.SaveChanges();
    }

    /// <inheritdoc />
    public void DeleteLayout(string userId)
    {
        var existing = dbContext.UserMenuLayouts.FirstOrDefault(l => l.UserId == userId);
        if (existing is null) return;

        dbContext.UserMenuLayouts.Remove(existing);
        dbContext.SaveChanges();
    }
}
