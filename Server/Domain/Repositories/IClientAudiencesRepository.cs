// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

namespace Gaeco.PluginHost.Domain.Repositories;

/// <summary>The app servers the plugin tokens of each client name, see <see cref="Models.ClientAudiences"/>.</summary>
public interface IClientAudiencesRepository
{
    /// <summary>The app servers of the client; empty when it names none.</summary>
    List<string> GetAudiences(string clientId);

    /// <summary>Makes <paramref name="audiences"/> the app servers of all clients.</summary>
    void Replace(IReadOnlyDictionary<string, List<string>> audiences);
}
