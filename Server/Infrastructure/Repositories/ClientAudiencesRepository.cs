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

/// <inheritdoc />
public class ClientAudiencesRepository(PluginHostDbContext dbContext) : IClientAudiencesRepository
{
    /// <inheritdoc />
    public List<string> GetAudiences(string clientId) =>
        dbContext.ClientAudiences.FirstOrDefault(c => c.ClientId == clientId)?.Audiences ?? [];

    /// <inheritdoc />
    public void Replace(IReadOnlyDictionary<string, List<string>> audiences)
    {
        var known = dbContext.ClientAudiences.ToDictionary(c => c.ClientId, StringComparer.Ordinal);
        foreach (var (clientId, entry) in known)
        {
            if (!audiences.TryGetValue(clientId, out var servers) || servers.Count == 0)
                dbContext.ClientAudiences.Remove(entry);
            else
                entry.Audiences = [.. servers.Distinct().Order(StringComparer.Ordinal)];
        }
        foreach (var (clientId, servers) in audiences.Where(a => a.Value.Count > 0 && !known.ContainsKey(a.Key)))
            dbContext.ClientAudiences.Add(new ClientAudiences
            {
                ClientId = clientId,
                Audiences = [.. servers.Distinct().Order(StringComparer.Ordinal)],
            });
        dbContext.SaveChanges();
    }
}
