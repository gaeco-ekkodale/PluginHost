// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

/** The roles the user holds in one client. */
export interface ClientRoles {
	clientId: string
	roles: string[]
}

/**
 * Every client in the `resource_access` claim of a JWT access token with its roles, clients by ID and roles by
 * name; clients without roles are left out. The token is read for display only, not validated.
 */
export const clientRolesOf = (accessToken: string | undefined): ClientRoles[] => {
	const payload = accessToken?.split('.')[1]
	if (!payload) return []
	try {
		const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
		const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
		const access: unknown = JSON.parse(new TextDecoder().decode(bytes))?.resource_access
		if (!access || typeof access !== 'object') return []
		return Object.entries(access)
			.map(([clientId, entry]) => {
				const roles: unknown = (entry as { roles?: unknown })?.roles
				return {
					clientId,
					roles: Array.isArray(roles)
						? roles.filter((role): role is string => typeof role === 'string').sort()
						: [],
				}
			})
			.filter(client => client.roles.length > 0)
			.sort((a, b) => a.clientId.localeCompare(b.clientId))
	} catch {
		return []
	}
}
