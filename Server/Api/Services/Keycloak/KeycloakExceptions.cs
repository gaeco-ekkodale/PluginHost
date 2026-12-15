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
/// Exception thrown when Keycloak operations fail.
/// </summary>
public class KeycloakException : Exception
{
    /// <summary>
    /// Initializes a new instance of the KeycloakException class.
    /// </summary>
    /// <param name="message">The exception message</param>
    public KeycloakException(string message) : base(message)
    {
    }

    /// <summary>
    /// Initializes a new instance of the KeycloakException class.
    /// </summary>
    /// <param name="message">The exception message</param>
    /// <param name="innerException">The inner exception</param>
    public KeycloakException(string message, Exception? innerException) : base(message, innerException)
    {
    }
}

/// <summary>
/// Keycloak refused the token handed in for an exchange - it is invalid, or the
/// session behind it has ended. The caller has to renew its sign-in; retrying
/// with the same token cannot succeed.
/// </summary>
public class TokenExchangeRejectedException(string message) : KeycloakException(message);

/// <summary>
/// Keycloak could not be reached or failed on its own side. Says nothing about
/// the caller's token - the same request may well succeed a moment later.
/// </summary>
public class KeycloakUnavailableException(string message, Exception? innerException = null)
    : KeycloakException(message, innerException);
