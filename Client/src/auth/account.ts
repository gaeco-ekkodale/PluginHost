// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useAuth } from 'react-oidc-context'
import { useActiveClient } from './activeClient'
import { ClientRoles, clientRolesOf } from './clientRoles'

/** The Keycloak group whose members administer the platform; the server's AdminOnly policy checks the same. */
export const ADMIN_GROUP = '/Admin'

/** Who is signed in, as the ID token tells: nothing is asked of another service. */
export interface Account {
	name: string
	email?: string
	userName?: string
	/** The Keycloak groups, as full paths such as `/Admin`. */
	groups: string[]
	isAdmin: boolean
	/** One or two letters for the avatar. */
	initials: string
}

const initialsOf = (name: string) => {
	const words = name.trim().split(/\s+/).filter(Boolean)
	if (words.length === 0) return ''
	const first = words[0].charAt(0)
	const last = words.length > 1 ? words[words.length - 1].charAt(0) : ''
	return (first + last).toUpperCase()
}

/** The signed-in user, from the claims of the ID token. */
export const useAccount = (): Account => {
	const profile = useAuth().user?.profile
	const groups = Array.isArray(profile?.groups)
		? profile.groups.filter((group): group is string => typeof group === 'string')
		: []
	const name = profile?.name || profile?.preferred_username || profile?.email || ''
	return {
		name,
		email: profile?.email,
		userName: profile?.preferred_username,
		groups,
		isAdmin: groups.includes(ADMIN_GROUP),
		initials: initialsOf(name),
	}
}

/** A group as people read it: its path without the leading slash. */
export const groupLabel = (group: string) => group.replace(/^\//, '').split('/').join(' / ')

/** The client roles of the open app and its name. */
export interface AppRoles {
	name: string
	clients: ClientRoles[]
}

/**
 * The user's client roles in the open app, from the token exchanged for it: it carries the clients the app needs.
 * While no app is open, those of the PluginHost's own access token.
 */
export const useAppRoles = (): AppRoles => {
	const activeClient = useActiveClient()
	const accessToken = useAuth().user?.access_token
	if (activeClient) return activeClient
	return { name: 'PluginHost', clients: clientRolesOf(accessToken) }
}
