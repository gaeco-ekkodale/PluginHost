// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useSyncExternalStore } from 'react'
import { ClientRoles } from './clientRoles'

/** The open app and the client roles its exchanged token carries. */
export interface ActiveClient {
	pluginId: string
	/** The app's name in the menu. */
	name: string
	clients: ClientRoles[]
}

let current: ActiveClient | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(listener => listener())

/** Set by the open app after every token exchange. */
export const setActiveClient = (client: ActiveClient) => {
	current = client
	notify()
}

/** Cleared when the app leaves, unless the next app has already taken its place. */
export const clearActiveClient = (pluginId: string) => {
	if (current?.pluginId !== pluginId) return
	current = null
	notify()
}

const subscribe = (listener: () => void) => {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/** The client of the open app, or null while none is open. */
export const useActiveClient = () =>
	useSyncExternalStore(subscribe, () => current)
