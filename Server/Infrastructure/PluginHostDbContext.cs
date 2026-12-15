// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Gaeco.PluginHost.Domain.Models;

namespace Gaeco.PluginHost.Infrastructure;

/// <summary>
/// Entity Framework Core database context for the Plugin Host application.
/// Manages the database schema and entity relationships for plugins and plugin groups.
/// </summary>
public class PluginHostDbContext : DbContext
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <summary>
    /// Gets or sets the DbSet for Plugin entities.
    /// </summary>
    public DbSet<Plugin> Plugins { get; set; }

    /// <summary>
    /// Gets or sets the DbSet for PluginGroup entities.
    /// </summary>
    public DbSet<PluginGroup> PluginGroups { get; set; }

    /// <summary>
    /// Gets or sets the DbSet for the users' own arrangements of the app menu.
    /// </summary>
    public DbSet<UserMenuLayout> UserMenuLayouts { get; set; }

    /// <summary>
    /// Gets or sets the DbSet for the app servers the plugin tokens of each client name.
    /// </summary>
    public DbSet<ClientAudiences> ClientAudiences { get; set; }

    /// <summary>
    /// Initializes a new instance of the <see cref="PluginHostDbContext"/> class.
    /// </summary>
    /// <param name="options">The options to be used by the DbContext.</param>
    public PluginHostDbContext(DbContextOptions<PluginHostDbContext> options) : base(options)
    {
    }

    /// <summary>
    /// Configures the entity relationships and database schema.
    /// </summary>
    /// <param name="modelBuilder">The builder being used to construct the model for the context.</param>
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Plugin>(p =>
        {
            p.HasKey(e => e.Id);
            p.Property(e => e.Kind).HasConversion<string>().HasMaxLength(20);
            // Viewers have no route; PostgreSQL treats the NULLs as distinct.
            p.HasIndex(e => e.Route).IsUnique();
        });

        modelBuilder.Entity<PluginGroup>(p =>
        {
            p.HasKey(e => e.GroupId);
            p.HasMany(p => p.Plugins)
                .WithOne(p => p.Group)
                .HasForeignKey(p => p.GroupId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<UserMenuLayout>(l =>
        {
            l.HasKey(e => e.UserId);
            l.Property(e => e.UserId).HasMaxLength(200);
            // The groups are only ever read and written whole, so they are one JSON column.
            l.Property(e => e.Groups)
                .HasColumnType("jsonb")
                .HasConversion(
                    groups => JsonSerializer.Serialize(groups, JsonOptions),
                    json => JsonSerializer.Deserialize<List<UserMenuGroup>>(json, JsonOptions) ?? new List<UserMenuGroup>(),
                    new ValueComparer<List<UserMenuGroup>>(
                        (a, b) => JsonSerializer.Serialize(a, JsonOptions) == JsonSerializer.Serialize(b, JsonOptions),
                        groups => JsonSerializer.Serialize(groups, JsonOptions).GetHashCode(),
                        groups => groups.Select(g => new UserMenuGroup(g.GroupId, g.Name, g.Plugins.ToList())).ToList()));
        });

        modelBuilder.Entity<ClientAudiences>(c =>
        {
            c.HasKey(e => e.ClientId);
            c.Property(e => e.ClientId).HasMaxLength(200);
            Json(c.Property(e => e.Audiences));
        });
    }

    /// <summary>
    /// Stores a value that is only ever read and written whole as one JSON column. Changes inside it
    /// are found by comparing its JSON.
    /// </summary>
    private static void Json<T>(PropertyBuilder<T> property) where T : class =>
        property
            .HasColumnType("jsonb")
            .HasConversion(
                value => JsonSerializer.Serialize(value, JsonOptions),
                json => JsonSerializer.Deserialize<T>(json, JsonOptions)!,
                new ValueComparer<T>(
                    (a, b) => JsonSerializer.Serialize(a, JsonOptions) == JsonSerializer.Serialize(b, JsonOptions),
                    value => JsonSerializer.Serialize(value, JsonOptions).GetHashCode(),
                    value => JsonSerializer.Deserialize<T>(JsonSerializer.Serialize(value, JsonOptions), JsonOptions)!));
}
