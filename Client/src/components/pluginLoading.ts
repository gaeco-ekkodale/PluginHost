// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type React from 'react'
import { loadRemote, registerRemotes } from '@module-federation/runtime'
import { ApiError } from '../api'
import {
	describeAuthError,
	handleAuthFailure,
	isAuthError,
	renewSession,
} from '../auth/authSession'
import { ViewerProps } from '../context/PluginProps'

/**
 * Loading a plugin takes two steps that fail for different reasons: exchanging
 * the shell token for one of the plugin's own, and fetching its remote module.
 * Both run through `runWithRecovery`, which answers every failure with the one
 * reaction that can fix it - a renew, a sign-in, a pause and another attempt -
 * and only gives up with a failure that says what went wrong.
 */

/** Which step of loading a plugin failed. */
export type PluginLoadStage = 'token' | 'module' | 'render'

/** What went wrong, in the terms the error screen explains it to the user. */
export type PluginFailureKind =
	/** The user holds no licence for this plugin. */
	| 'forbidden'
	/** The plugin or its service cannot be reached right now. */
	| 'unavailable'
	/** The module URL does not exist. */
	| 'not-found'
	/** The module is reachable but broken or misconfigured. */
	| 'broken'

export interface PluginLoadFailure {
	kind: PluginFailureKind
	stage: PluginLoadStage
	/** Technical reason, for the error screen and the console. */
	detail: string
}

/** Pauses between attempts while something cannot be reached. */
const TRANSIENT_RETRY_DELAYS_MS = [1_000, 2_500, 5_000]

/**
 * Statuses that mean "not now" rather than "not like this". The exchange
 * endpoint reports an unreachable Keycloak as 503 and a session Keycloak no
 * longer knows as 401, so a plain 500 is a real error and not worth retrying.
 */
const TRANSIENT_STATUSES = [408, 425, 429, 502, 503, 504]

/** Thrown when loading a plugin ended in a state that needs the user. */
class PluginLoadError extends Error {
	readonly failure: PluginLoadFailure

	constructor(failure: PluginLoadFailure) {
		super(failure.detail)
		this.name = 'PluginLoadError'
		this.failure = failure
	}
}

/**
 * Thrown when loading stopped because nobody needs the result any more: the
 * plugin was unmounted, or the shell left for a sign-in. Never shown.
 */
export class PluginLoadAborted extends Error {
	constructor() {
		super('Plugin loading was aborted.')
		this.name = 'PluginLoadAborted'
	}
}

/** The shell has no session to exchange - a sign-in problem, not a plugin one. */
export class MissingSessionError extends Error {
	constructor() {
		super('No shell session available for the token exchange.')
		this.name = 'MissingSessionError'
	}
}

/** The remote's URL did not answer, or answered with an error status. */
class RemoteUnreachableError extends Error {
	readonly kind: 'unavailable' | 'not-found'

	constructor(url: string, status?: number) {
		super(
			status === undefined
				? `${url} did not respond.`
				: `${url} answered ${status}.`
		)
		this.name = 'RemoteUnreachableError'
		this.kind = status === 404 ? 'not-found' : 'unavailable'
	}
}

type FailureClass = 'auth' | 'forbidden' | 'transient' | 'permanent'

const classify = (error: unknown): FailureClass => {
	if (error instanceof MissingSessionError || isAuthError(error)) return 'auth'
	if (error instanceof ApiError) {
		if (error.status === 403) return 'forbidden'
		if (TRANSIENT_STATUSES.includes(error.status)) return 'transient'
		return 'permanent'
	}
	// fetch rejects with a bare TypeError when no response arrived at all.
	if (error instanceof RemoteUnreachableError || error instanceof TypeError) {
		return 'transient'
	}
	return 'permanent'
}

const throwIfAborted = (signal: AbortSignal) => {
	if (signal.aborted) throw new PluginLoadAborted()
}

/**
 * Waits before the next attempt. Wakes early when the browser reports the
 * connection back - that is the moment an attempt is most likely to succeed.
 */
const pause = (ms: number, signal: AbortSignal) =>
	new Promise<void>(resolve => {
		const done = () => {
			clearTimeout(timer)
			window.removeEventListener('online', done)
			signal.removeEventListener('abort', done)
			resolve()
		}
		const timer = setTimeout(done, ms)
		window.addEventListener('online', done)
		signal.addEventListener('abort', done)
	})

interface RecoveryOptions {
	stage: Exclude<PluginLoadStage, 'render'>
	pluginName: string
	signal: AbortSignal
}

/**
 * Runs one loading step until it succeeds or a failure is reached that another
 * attempt cannot fix.
 *
 * - 401 / no session: handled centrally by authSession. A renew means another
 *   attempt, an unreachable Keycloak is waited out like any outage, and a
 *   sign-in ends the load - it replaces the page anyway.
 * - 403: the licence may be younger than the token, whose audiences carry the
 *   licences - renewed once before it is reported.
 * - no response, 502-504, 429: tried again after a short pause. A service that
 *   restarts or a connection that drops for a moment is not an error the user
 *   should have to deal with.
 * - anything else: reported at once, retrying would only delay the message.
 */
export const runWithRecovery = async <T>(
	task: () => Promise<T>,
	{ stage, pluginName, signal }: RecoveryOptions
): Promise<T> => {
	let renewedForLicence = false
	let transientFailures = 0

	for (;;) {
		throwIfAborted(signal)
		try {
			return await task()
		} catch (error) {
			throwIfAborted(signal)
			const detail = describeAuthError(error) || String(error)
			let failureClass = classify(error)

			if (failureClass === 'auth') {
				const recovery = await handleAuthFailure(
					`Plugin "${pluginName}" was rejected as unauthenticated.`,
					error
				)
				if (recovery === 'ended') throw new PluginLoadAborted()
				if (recovery === 'renewed') continue
				failureClass = 'transient'
			}

			if (failureClass === 'forbidden') {
				if (renewedForLicence) {
					throw new PluginLoadError({ kind: 'forbidden', stage, detail })
				}
				renewedForLicence = true
				await renewSession()
				continue
			}

			if (failureClass === 'transient') {
				const delay = TRANSIENT_RETRY_DELAYS_MS[transientFailures]
				if (delay === undefined) {
					throw new PluginLoadError({
						kind:
							error instanceof RemoteUnreachableError
								? error.kind
								: 'unavailable',
						stage,
						detail,
					})
				}
				transientFailures++
				console.warn(
					`[plugin] "${pluginName}" (${stage}) failed, retrying in ${delay / 1000}s:`,
					error
				)
				await pause(delay, signal)
				continue
			}

			throw new PluginLoadError({ kind: 'broken', stage, detail })
		}
	}
}

/**
 * Plugins whose remote entry has loaded. The signed URL changes once a day,
 * but a loaded container is kept for the page's lifetime,
 * so only a remote that has not loaded yet is checked and (re-)registered with
 * the current URL.
 */
const loadedRemotes = new Set<string>()
const registeredRemotes = new Set<string>()

/** Registering again with `force` drops a remote entry that failed to load. */
const registerPluginRemote = (name: string, url: string) => {
	registerRemotes([{ name, entry: url, type: 'module' }], {
		force: registeredRemotes.has(name),
	})
	registeredRemotes.add(name)
}

/**
 * Checks the remote answers before importing it. A failed import stays failed
 * in the browser's module map for the rest of the page's life, so importing a
 * remote that is down would make every later attempt fail too. A plain fetch
 * has no such memory.
 *
 * GET, not HEAD: remote URLs point at PluginHost's file proxy, which only
 * serves GET - a HEAD would be answered 405 by PluginHost itself and never
 * reach the plugin's container, which is what has to be up. Only the status
 * is needed, so the body is dropped as soon as it arrives.
 *
 * `no-cache` revalidates: PluginHost asks the container, which answers 304
 * while the browser's copy is current, so an unchanged remote entry is not
 * downloaded again and a new deploy is.
 */
const ensureReachable = async (url: string, signal?: AbortSignal) => {
	let response: Response
	try {
		response = await fetch(url, { cache: 'no-cache', signal })
	} catch {
		throw new RemoteUnreachableError(url)
	}
	void response.body?.cancel().catch(() => {
		// Nothing to clean up if the body is already gone.
	})
	if (!response.ok) throw new RemoteUnreachableError(url, response.status)
}

/**
 * Whether the plugin's remote answers in time - the check loading it starts
 * with, so that the app menu can tell the apps that would open from those that
 * would not.
 */
export const isRemoteReachable = async (url: string, timeoutMs: number) => {
	try {
		await ensureReachable(url, AbortSignal.timeout(timeoutMs))
		return true
	} catch {
		return false
	}
}

/**
 * Fetches the plugin's remote and returns its exposed component. Once the
 * remote answered, an import that still fails is the module's own problem -
 * its code, its CORS headers, its build - and reported as such.
 */
export const loadRemoteComponent = async (
	remoteName: string,
	url: string,
	module: string
): Promise<React.ComponentType<ViewerProps>> => {
	if (!loadedRemotes.has(remoteName)) {
		await ensureReachable(url)
		registerPluginRemote(remoteName, url)
	}

	let remoteModule: { default?: unknown } | null
	try {
		remoteModule = await loadRemote<{ default?: unknown }>(
			`${remoteName}/${module}`
		)
	} catch (error) {
		throw new PluginLoadError({
			kind: 'broken',
			stage: 'module',
			detail: describeAuthError(error) || String(error),
		})
	}
	if (!remoteModule) {
		throw new PluginLoadError({
			kind: 'broken',
			stage: 'module',
			detail: `Remote "${remoteName}" returned no module "./${module}".`,
		})
	}
	loadedRemotes.add(remoteName)

	const component = remoteModule.default
	// memo, forwardRef and lazy components are objects, plain ones functions.
	if (
		typeof component !== 'function' &&
		(typeof component !== 'object' || component === null)
	) {
		throw new PluginLoadError({
			kind: 'broken',
			stage: 'module',
			detail: `Module "./${module}" has no component as default export.`,
		})
	}

	return component as React.ComponentType<ViewerProps>
}

/** Turns anything thrown while loading into a failure the error screen can show. */
export const toPluginLoadFailure = (
	error: unknown,
	stage: PluginLoadStage
): PluginLoadFailure =>
	error instanceof PluginLoadError
		? error.failure
		: { kind: 'broken', stage, detail: describeAuthError(error) || String(error) }
