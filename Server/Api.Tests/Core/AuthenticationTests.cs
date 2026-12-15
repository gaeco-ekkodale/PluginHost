// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using NSubstitute;
using Gaeco.PluginHost.Api.Core.Extensions;
using Gaeco.PluginHost.Api.Core.Options;

namespace Gaeco.PluginHost.Api.Tests.Core;

/// <summary>Both schemes check the tokens fully, in Development as anywhere else.</summary>
public class AuthenticationTests
{
    private static JwtBearerOptions Scheme(string name)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        var environment = Substitute.For<IWebHostEnvironment>();
        environment.EnvironmentName.Returns(Environments.Development);
        services.AddSingleton(environment);
        services.AddSingleton(Options.Create(new KeycloakOptions
        {
            Host = "http://keycloak.test", Realm = "gaeco", ClientId = "core-plugin-host-server", ClientSecret = "secret",
        }));
        services.ConfigureAuthentication();
        return services.BuildServiceProvider().GetRequiredService<IOptionsMonitor<JwtBearerOptions>>().Get(name);
    }

    [Theory]
    [InlineData(JwtBearerDefaults.AuthenticationScheme)]
    [InlineData(PlatformConfigAuthentication.Scheme)]
    public void InDevelopment_TheSchemeChecksIssuerAudienceAndLifetime(string scheme)
    {
        var parameters = Scheme(scheme).TokenValidationParameters;

        Assert.True(parameters.ValidateIssuer);
        Assert.True(parameters.ValidateAudience);
        Assert.True(parameters.ValidateLifetime);
    }
}
