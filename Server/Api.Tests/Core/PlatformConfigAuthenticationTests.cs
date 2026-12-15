// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using System.Security.Claims;
using Gaeco.PluginHost.Api.Core.Extensions;

namespace Gaeco.PluginHost.Api.Tests.Core;

/// <summary>Only the PlatformConfig Server's service account may send the plugin snapshot.</summary>
public class PlatformConfigAuthenticationTests
{
    private static ClaimsPrincipal User(params (string Type, string Value)[] claims) =>
        new(new ClaimsIdentity(claims.Select(c => new Claim(c.Type, c.Value)), "test"));

    [Fact]
    public void IsPlatformConfig_ReadsTheAuthorizedParty() =>
        Assert.True(PlatformConfigAuthentication.IsPlatformConfig(User(("azp", "core-platform-config")), "core-platform-config"));

    [Fact]
    public void IsPlatformConfig_ReadsTheClientId_WithoutAzp() =>
        Assert.True(PlatformConfigAuthentication.IsPlatformConfig(User(("client_id", "core-platform-config")), "core-platform-config"));

    [Theory]
    [InlineData("core-use-case")]
    [InlineData("core-plugin-host-client")]
    public void IsPlatformConfig_IsFalseForAnotherClient(string azp) =>
        Assert.False(PlatformConfigAuthentication.IsPlatformConfig(User(("azp", azp)), "core-platform-config"));
}
