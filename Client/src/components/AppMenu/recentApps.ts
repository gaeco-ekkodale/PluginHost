// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

const KEY = 'gaeco.recentApps'

/** How many apps "Last used" names. */
export const RECENT_COUNT = 3

/**
 * The apps opened last in this browser, newest first, by id - which app only, never where in it.
 * Storage may be unavailable (private windows, blocked site data); then there is no history.
 */
export const readRecentApps = (): string[] => {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
		return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []
	} catch {
		return []
	}
}

/** Puts the app opened first in the history. */
export const rememberApp = (id: string) => {
	try {
		const next = [id, ...readRecentApps().filter(other => other !== id)].slice(0, RECENT_COUNT * 2)
		localStorage.setItem(KEY, JSON.stringify(next))
	} catch {
		// Without storage there is no history; nothing else depends on it.
	}
}

/** The short name on an app's tile: the initials of its first words, or its first letters. */
export const initialsOf = (name: string) => {
	const words = name.trim().split(/\s+/).filter(Boolean)
	const initials =
		words.length > 1 ? words.map(word => word[0]).join('') : (words[0] ?? '?').slice(0, 2)
	return initials.slice(0, 3).toUpperCase()
}
