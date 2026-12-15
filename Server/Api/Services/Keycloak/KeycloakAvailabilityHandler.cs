// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

namespace Gaeco.PluginHost.Api.Services.Keycloak;

/// <summary>
/// Sits on the "KeycloakClient" HttpClient and turns a Keycloak that does not
/// answer at all - no connection, or no response within <see cref="Timeout"/> -
/// into a <see cref="KeycloakUnavailableException"/>, which the exception
/// handling middleware answers with a retryable 503 instead of a 500.
///
/// Error responses are deliberately passed through: the admin calls on this
/// client treat a failed sub-call as "skip it and carry on", and throwing on a
/// 5xx here would turn that into an aborted plugin registration. Callers that
/// want a 5xx reported as an outage check the status themselves.
/// </summary>
public class KeycloakAvailabilityHandler : DelegatingHandler
{
    /// <summary>
    /// How long Keycloak gets to answer. Well below HttpClient's default 100 s,
    /// which would hold every request - and the plugin spinner that waits on
    /// it - for that long before anyone learns Keycloak is down.
    /// </summary>
    public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken cancellationToken)
    {
        // A timeout of our own rather than HttpClient.Timeout: that one cancels
        // the token passed in here, which makes it indistinguishable from the
        // caller cancelling - and a caller that gives up is no outage.
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(Timeout);

        try
        {
            return await base.SendAsync(request, timeout.Token);
        }
        catch (HttpRequestException ex)
        {
            throw new KeycloakUnavailableException($"Keycloak is unreachable: {ex.Message}", ex);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            throw new KeycloakUnavailableException(
                $"Keycloak did not answer within {Timeout.TotalSeconds:0} s.", ex);
        }
    }
}
