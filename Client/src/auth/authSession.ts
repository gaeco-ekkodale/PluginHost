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
import { ErrorResponse, ErrorTimeout, type User } from 'oidc-client-ts'
import { ApiError } from '../api'
import { appUserManager, OIDC_USER_KEY_PREFIX } from './appUserManager'

/** Where plugin tokens were stored before they moved to memory. */
const LEGACY_PLUGIN_STORE_NAMESPACE = 'pluginhost.plugin:'

/**
 * Central handling of auth failures, and of everything that has to stay in sync
 * between the windows of one browser.
 *
 * Every auth failure - a 401 from the API, an expired access token, a Keycloak
 * session that is no longer active - must end in exactly one of two outcomes: a
 * successful renew, or a new sign-in. Anything in between leaves the user in a
 * half-authenticated shell that keeps firing requests that cannot succeed. The
 * one exception is Keycloak being unreachable: a sign-in could not fix that
 * either, so the renew is retried until the connection is back.
 *
 * Two rules the rest of the shell relies on:
 *
 * 1. A session that is already dead at Keycloak is never answered with a logout
 *    redirect. There is nothing left to log out, and Keycloak cannot validate
 *    the stale id_token_hint, so it asks the user "Do you want to log out?" -
 *    in every open window at once, and confirming would end the session that
 *    was just created in another one. Dead sessions go to a sign-in instead;
 *    the logout endpoint is reserved for a sign-out the user asked for, while
 *    the session is still alive and the hint still valid.
 * 2. Only one window drives a recovery. The others wait for the shared session
 *    to reappear, so signing in once puts every window back to work.
 *
 * The two cross-window channels have one job each and never overlap: the
 * BroadcastChannel carries intent ("I am recovering", "the user signed out"),
 * and `storage` events carry data ("a session appeared, take it"). Nothing has
 * to infer intent from an absence, so no ordering contract between them exists.
 */

/** OIDC/Keycloak errors that mean the session cannot be renewed at all. */
const UNRECOVERABLE_AUTH_ERRORS = [
	'login_required',
	'consent_required',
	'interaction_required',
	'invalid_grant',
	'invalid_token',
	'session not active',
	'session_not_active',
	'token is not active',
	'not_active',
	'user session not found',
]

/**
 * Marks that this window already started a recovery. Kept in sessionStorage
 * because it has to survive the redirect to Keycloak and back, and because the
 * loop it guards against is per window.
 */
const RECOVERY_MARKER = 'pluginhost.recoveryStartedAt'

/** Two recoveries within this window are treated as a redirect loop. */
const RECOVERY_LOOP_WINDOW_MS = 30_000

/** Renews are coalesced within this window instead of being repeated. */
const RENEW_THROTTLE_MS = 2_500

/** A failure this soon after a fresh token was issued cannot be fixed by renewing. */
const RENEW_GRACE_MS = 10_000

/** Serialises renews across all windows of this browser. */
const RENEW_LOCK = 'pluginhost.auth.renew'

/** How long a window waits for another one's sign-in before offering its own. */
const RECOVERY_WAIT_MS = 120_000

/** Carries sign-in and sign-out intent between the windows of this browser. */
const CHANNEL_NAME = 'pluginhost.auth'

/** A token closer than this to its expiry is renewed before it is sent. */
const MIN_TOKEN_VALIDITY_SECONDS = 30

/** First and longest pause between renews while Keycloak is unreachable. */
const UNREACHABLE_RETRY_BASE_MS = 5_000
const UNREACHABLE_RETRY_MAX_MS = 60_000

/**
 * How a renew ended. 'unreachable' is kept apart from 'rejected' because a
 * sign-in redirect cannot fix a missing connection - it only swaps the shell for
 * the browser's error page.
 */
type RenewOutcome = 'renewed' | 'rejected' | 'unreachable'

/** What handling an auth failure led to, for callers that retry their own work. */
export type AuthRecovery =
	/** A fresh token is in place - the work is worth another attempt. */
	| 'renewed'
	/** Keycloak is unreachable; a renew is scheduled for when it is back. */
	| 'unreachable'
	/** The window is signing in, or needs the user - stop, do not retry. */
	| 'ended'

export type AuthSessionStatus =
	/** Usable session, or at least one worth retrying work against. */
	| 'active'
	/** This window is redirecting to Keycloak to re-authenticate. */
	| 'signing-in'
	/** Another window is re-authenticating; we wait for the shared session. */
	| 'waiting'
	/** This window is redirecting to the Keycloak logout endpoint. */
	| 'signing-out'
	/** The session ended and this window is not the one recovering it. */
	| 'signed-out'
	/** Recovery did not stick - hand over to the user instead of looping. */
	| 'failed'

export interface AuthSessionState {
	status: AuthSessionStatus
	/** Technical reason of the last transition, for the error screen and logs. */
	reason?: string
}

/** Intent one window announces to the others. */
type AuthBroadcast = 'recovering' | 'signed-out'

let state: AuthSessionState = { status: 'active' }
const listeners = new Set<() => void>()

let renewInFlight: Promise<RenewOutcome> | null = null
let lastRenew: { at: number; outcome: RenewOutcome } | null = null
let lastSuccessfulRenewAt = 0
let isWatching = false
let waitTimer: ReturnType<typeof setTimeout> | null = null
let unreachableRetry: { timer: ReturnType<typeof setTimeout>; wake: () => void } | null =
	null
let unreachableStreak = 0
/** Whose data this page shows. Survives a sign-out, so a switch is noticed. */
let windowUserSub: string | undefined

const channel = (() => {
	try {
		return new BroadcastChannel(CHANNEL_NAME)
	} catch {
		// Without the channel the windows stop coordinating and each recovers on
		// its own - the old behaviour, and no longer a problem now that a
		// recovery is a sign-in rather than a logout redirect.
		return null
	}
})()

const broadcast = (message: AuthBroadcast) => {
	try {
		channel?.postMessage(message)
	} catch {
		// Best effort - the other windows recover on their next failure.
	}
}

const clearWaitTimer = () => {
	if (waitTimer === null) return
	clearTimeout(waitTimer)
	waitTimer = null
}

const setState = (next: AuthSessionState) => {
	state = next
	listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/**
 * Subscribes a component to the current auth session status.
 */
export const useAuthSessionState = (): AuthSessionState =>
	useSyncExternalStore(subscribe, () => state)

/**
 * True while this window is on its way to Keycloak and about to be replaced.
 * `setState` is synchronous, so the status doubles as the re-entrancy guard and
 * there is no second flag to keep in step with it.
 */
const isLeavingWindow = (): boolean =>
	state.status === 'signing-in' || state.status === 'signing-out'

/**
 * True while the shell has a usable session, i.e. no sign-in, sign-out or
 * terminal auth failure is being handled. Use it before retrying work that
 * needs a token.
 */
export const isAuthSessionActive = (): boolean => state.status === 'active'

/**
 * Flattens anything that was thrown into searchable text (Error, OIDC
 * ErrorResponse, plain object or string).
 */
export const describeAuthError = (error: unknown): string => {
	if (!error) return ''
	if (typeof error === 'string') return error
	if (typeof error === 'object') {
		const candidate = error as {
			name?: unknown
			message?: unknown
			error?: unknown
			error_description?: unknown
			status?: unknown
			body?: unknown
		}
		const body =
			typeof candidate.body === 'string' ? candidate.body : undefined
		return [
			candidate.name,
			candidate.error,
			candidate.error_description,
			candidate.message,
			candidate.status !== undefined
				? `status ${candidate.status}`
				: undefined,
			body,
		]
			.filter(part => typeof part === 'string' && part.length > 0)
			.join(' ')
	}
	return String(error)
}

/**
 * True for errors that mean the current session is dead and cannot be renewed.
 */
export const isUnrecoverableAuthError = (error: unknown): boolean => {
	const text = describeAuthError(error).toLowerCase()
	return UNRECOVERABLE_AUTH_ERRORS.some(code => text.includes(code))
}

/**
 * True for errors that must be answered with a renew or a new sign-in.
 * A 403 is deliberately not an auth failure: the user is authenticated but not
 * permitted, and signing them out would hide that difference.
 */
export const isAuthError = (error: unknown): boolean => {
	if (error instanceof ApiError) return error.status === 401
	return isUnrecoverableAuthError(error)
}

/**
 * OAuth error codes with which a server says "not now" rather than "no":
 * RFC 6749's two outage codes, and the one Keycloak uses for its own 500s.
 */
const OUTAGE_OAUTH_ERRORS = ['server_error', 'temporarily_unavailable', 'unknown_error']

/**
 * A 5xx without an OAuth error in the body, which oidc-client-ts reports as a
 * plain Error "<status text> (<status>)" - it has no type of its own for it.
 */
const SERVER_ERROR_STATUS = /\(5\d\d\)/

/**
 * Whether a failed renew means "Keycloak is not available" rather than
 * "Keycloak said no". Decided by the error's type wherever oidc-client-ts has
 * one, not by its wording, which differs between browsers:
 * - ErrorResponse: Keycloak answered with an OAuth error - the session is
 *   gone, unless the code itself says the server is failing.
 * - TypeError: fetch got no response at all.
 * - ErrorTimeout: on the refresh-token path the request timed out. On the
 *   iframe path the iframe never came back, usually because the Keycloak
 *   cookie is blocked - a sign-in fixes that, waiting does not.
 * - A plain Error for a 5xx, or for a proxy error page that stood in for
 *   Keycloak's JSON.
 * Anything else counts as a session problem, so a dead session cannot hide
 * behind endless retries.
 */
const isKeycloakUnreachable = (
	error: unknown,
	usedRefreshToken: boolean
): boolean => {
	if (error instanceof ErrorResponse) {
		return OUTAGE_OAUTH_ERRORS.includes(error.error ?? '')
	}
	if (error instanceof ErrorTimeout) return usedRefreshToken
	if (error instanceof TypeError) return true
	return (
		error instanceof Error &&
		(error.message.startsWith('Invalid response Content-Type') ||
			SERVER_ERROR_STATUS.test(error.message))
	)
}

const hasRecentRecovery = (): boolean => {
	try {
		const marker = window.sessionStorage.getItem(RECOVERY_MARKER)
		if (!marker) return false
		return Date.now() - Number(marker) < RECOVERY_LOOP_WINDOW_MS
	} catch {
		return false
	}
}

const markRecovery = () => {
	try {
		window.sessionStorage.setItem(RECOVERY_MARKER, String(Date.now()))
	} catch {
		// Storage is not essential - without it we only lose loop detection.
	}
}

const clearRecoveryMarker = () => {
	try {
		window.sessionStorage.removeItem(RECOVERY_MARKER)
	} catch {
		// Ignore - only affects loop detection.
	}
}

/**
 * Drops everything this browser holds for the current session. The exchanged
 * plugin tokens live in memory and go with the page; what is left is the shell
 * user in localStorage, plus the per-plugin tokens earlier versions kept in
 * sessionStorage, which would otherwise outlive the session they were issued
 * for.
 */
const clearStoredSession = async () => {
	try {
		// Drop the managed user first so a failing redirect cannot leave a stale
		// user behind that the shell would treat as signed in.
		await appUserManager.removeUser()
	} catch (error) {
		console.warn('[auth] Could not clear the local user:', error)
	}

	for (const store of [window.localStorage, window.sessionStorage]) {
		try {
			Object.keys(store)
				.filter(
					key =>
						key.startsWith(OIDC_USER_KEY_PREFIX) ||
						key.startsWith(LEGACY_PLUGIN_STORE_NAMESPACE)
				)
				.forEach(key => store.removeItem(key))
		} catch {
			// Nothing we can do if storage is unavailable.
		}
	}
}

const runRenew = async (): Promise<RenewOutcome> => {
	let usedRefreshToken = false
	try {
		usedRefreshToken = !!(await appUserManager.getUser())?.refresh_token
		const user = await appUserManager.signinSilent()
		return user?.access_token ? 'renewed' : 'rejected'
	} catch (error) {
		console.warn('[auth] Silent renew failed:', error)
		return isKeycloakUnreachable(error, usedRefreshToken)
			? 'unreachable'
			: 'rejected'
	}
}

/**
 * Renews under a browser-wide lock. The session is shared between windows, so
 * one renew serves all of them: whoever gets the lock refreshes, everybody else
 * finds the fresh token already in place and skips the round trip.
 */
const runRenewExclusive = async (): Promise<RenewOutcome> => {
	if (!navigator.locks) return runRenew()

	// Read before queuing for the lock: this is what tells us afterwards whether
	// the window that held it renewed on our behalf.
	const staleToken = (await appUserManager.getUser())?.access_token

	return navigator.locks.request(RENEW_LOCK, async () => {
		const current = await appUserManager.getUser()
		if (
			current?.access_token &&
			current.access_token !== staleToken &&
			!current.expired
		) {
			// Another window renewed while we were waiting for the lock.
			return 'renewed'
		}
		return runRenew()
	})
}

/**
 * Renews the session. Concurrent callers share one attempt and repeated calls
 * within a short window reuse its result, so a burst of failing requests cannot
 * start a burst of renews.
 */
const renewSessionOutcome = async (): Promise<RenewOutcome> => {
	if (renewInFlight) return renewInFlight
	if (lastRenew && Date.now() - lastRenew.at < RENEW_THROTTLE_MS) {
		return lastRenew.outcome
	}

	renewInFlight = runRenewExclusive()
	let outcome: RenewOutcome
	try {
		outcome = await renewInFlight
	} catch (error) {
		// runRenew never rejects, but the lock and the storage read around it
		// can. Treated like any other failed renew rather than rethrown.
		console.warn('[auth] Renew failed unexpectedly:', error)
		outcome = 'rejected'
	} finally {
		// Always cleared: a promise left here would answer every later renew
		// with the same failure for the rest of the page's life.
		renewInFlight = null
	}
	lastRenew = { at: Date.now(), outcome }
	if (outcome === 'renewed') lastSuccessfulRenewAt = lastRenew.at
	return outcome
}

/** Renews the session and reports whether a usable token came back. */
export const renewSession = async (): Promise<boolean> =>
	(await renewSessionOutcome()) === 'renewed'

/**
 * The shell token, renewed first if it is about to expire. Used wherever a
 * token leaves the shell, so a window that slept through its renew - a laptop
 * lid, a throttled background tab - does not open with a request that is bound
 * to fail. When the renew does not work out the current token is returned
 * anyway and the 401 goes through the normal failure handling.
 */
export const getFreshAccessToken = async (): Promise<string> => {
	const user = await appUserManager.getUser()
	if (!user?.access_token) return ''
	// Never send another person's token from a page that shows this one's data.
	if (reloadOnUserSwitch(user)) return ''

	const expiresIn = user.expires_in ?? Number.POSITIVE_INFINITY
	if (
		expiresIn > MIN_TOKEN_VALIDITY_SECONDS ||
		!isAuthSessionActive() ||
		// An outage is being waited out - the scheduled retry is the only renew.
		unreachableRetry
	) {
		return user.access_token
	}

	if (!(await renewSession())) return user.access_token
	return (await appUserManager.getUser())?.access_token ?? user.access_token
}

const clearUnreachableRetry = () => {
	if (!unreachableRetry) return
	clearTimeout(unreachableRetry.timer)
	window.removeEventListener('online', unreachableRetry.wake)
	unreachableRetry = null
}

/**
 * Tries again later when Keycloak could not be reached, instead of redirecting
 * to it. Backs off while the outage lasts and wakes early when the browser
 * reports the connection back. Only one retry is ever pending, however many
 * requests ran into the outage.
 */
const retryWhenReachable = (context: string) => {
	if (unreachableRetry || isLeavingWindow()) return

	const delay = Math.min(
		UNREACHABLE_RETRY_BASE_MS * 2 ** unreachableStreak,
		UNREACHABLE_RETRY_MAX_MS
	)
	unreachableStreak++
	console.warn(
		`[auth] Keycloak is unreachable, retrying in ${delay / 1000}s: ${context}`
	)

	const wake = () => {
		clearUnreachableRetry()
		// The connection may be back within the renew throttle; its cached
		// 'unreachable' must not stand in for a real attempt.
		lastRenew = null
		void handleAuthFailure(context)
	}
	unreachableRetry = { timer: setTimeout(wake, delay), wake }
	window.addEventListener('online', wake)
}

/**
 * Answers a dead session with a fresh sign-in rather than a logout redirect.
 * Only the window that noticed drives the redirect; the others are told to wait
 * and pick the new session up from shared storage.
 */
const recoverSignIn = async (
	reason: string,
	options: { force?: boolean } = {}
): Promise<void> => {
	if (isLeavingWindow()) return
	console.warn(`[auth] Renewing the sign-in: ${reason}`)

	if (!options.force && hasRecentRecovery()) {
		// We went through this moments ago and are in the same state again.
		// Redirecting once more would bounce between Keycloak and the shell, so
		// hand over to the user instead.
		setState({ status: 'failed', reason })
		return
	}

	setState({ status: 'signing-in', reason })
	if (!options.force) markRecovery()
	broadcast('recovering')
	clearUnreachableRetry()

	await clearStoredSession()

	try {
		await appUserManager.signinRedirect()
	} catch (error) {
		console.warn('[auth] Sign-in redirect failed:', error)
		// Local state is already gone; a reload restarts the flow cleanly.
		window.location.replace(window.location.origin)
	}
}

/** Renews; waits out an unreachable Keycloak; answers anything else with a sign-in. */
const renewOrRecover = async (
	context: string,
	reason: string
): Promise<AuthRecovery> => {
	const outcome = await renewSessionOutcome()
	if (outcome === 'renewed') return 'renewed'
	if (outcome === 'unreachable') {
		retryWhenReachable(context)
		return 'unreachable'
	}
	await recoverSignIn(reason)
	return 'ended'
}

/**
 * Single entry point for auth failures: renew once if there is any chance of
 * recovery, otherwise start a new sign-in. Tells the caller how it ended, so
 * work that ran into the failure knows whether to try again.
 */
export const handleAuthFailure = async (
	context: string,
	error?: unknown
): Promise<AuthRecovery> => {
	if (state.status !== 'active') return 'ended'

	const details = describeAuthError(error)
	const reason = details ? `${context} (${details})` : context

	// Before the outage check: a failure that says the session is dead needs a
	// sign-in whether or not Keycloak was unreachable a moment ago.
	if (error !== undefined && isUnrecoverableAuthError(error)) {
		await recoverSignIn(reason)
		return 'ended'
	}

	// An outage is already being waited out; another renew now would only run
	// into it again.
	if (unreachableRetry) return 'unreachable'

	if (Date.now() - lastSuccessfulRenewAt < RENEW_GRACE_MS) {
		// The token was just refreshed and is still rejected - renewing again
		// would only loop.
		await recoverSignIn(reason)
		return 'ended'
	}

	return renewOrRecover(context, reason)
}

/**
 * Renews ahead of the expiry. Unlike handleAuthFailure nothing has failed yet,
 * so the grace rule does not apply: a renew that succeeded a few seconds ago
 * is no reason to give up on the next one.
 */
const renewBeforeExpiry = async (): Promise<void> => {
	if (state.status !== 'active' || unreachableRetry) return
	const message = 'The session could not be renewed.'
	await renewOrRecover(message, message)
}

/**
 * Gets this window a session when it has none at all, e.g. on a first visit.
 * Routed through the same path as a recovery so that a first sign-in is
 * coordinated too: one loop guard, one status, one message to the other
 * windows. Without this, several windows opened at once would each redirect to
 * Keycloak on their own.
 */
export const ensureSignedIn = (): Promise<void> =>
	recoverSignIn('The shell has no session.')

/**
 * Starts a fresh sign-in from a clean state. Used by the recovery buttons on the
 * auth screens, and therefore exempt from the loop guard.
 */
export const restartSignIn = async (): Promise<void> => {
	clearRecoveryMarker()
	await recoverSignIn('The user started a new sign-in.', { force: true })
}

/**
 * Ends the session on the user's request. This is the only path that goes to
 * Keycloak's logout endpoint, and it does so while the session is still alive,
 * so the id_token_hint is valid and Keycloak logs out without asking for
 * confirmation.
 */
export const signOut = async (): Promise<void> => {
	if (isLeavingWindow()) return
	console.warn('[auth] Ending session: the user signed out.')

	setState({ status: 'signing-out', reason: 'The user signed out.' })
	broadcast('signed-out')
	clearUnreachableRetry()

	let idTokenHint: string | undefined
	try {
		idTokenHint = (await appUserManager.getUser())?.id_token
	} catch {
		// Without the hint Keycloak falls back to asking for confirmation.
	}

	await clearStoredSession()
	clearRecoveryMarker()

	try {
		await appUserManager.signoutRedirect(
			idTokenHint ? { id_token_hint: idTokenHint } : undefined
		)
		return
	} catch (error) {
		console.warn(
			'[auth] Sign-out redirect failed, resetting locally instead:',
			error
		)
	}

	window.location.replace(window.location.origin)
}

/**
 * Reloads the page when the session in storage belongs to someone other than
 * the user this page shows. The usual way to switch users is to sign out in
 * one tab and back in as the other person. Carrying on in place would keep
 * everything this page still holds for the previous user: the shell's query
 * cache, and above all the plugins' module state, which outlives an unmount.
 * Only a reload clears that, and with the session already in storage it comes
 * back signed in without a redirect.
 *
 * Returns true when the page is being replaced.
 */
const reloadOnUserSwitch = (user: User): boolean => {
	if (!windowUserSub || user.profile.sub === windowUserSub) return false
	if (!isLeavingWindow()) {
		setState({
			status: 'signing-in',
			reason: 'Another user signed in in another window.',
		})
		window.location.reload()
	}
	return true
}

/**
 * Takes over a session another window put into shared storage: hands it to
 * react-oidc-context, restarts the renew timer and lets the plugins exchange
 * their tokens against the new one.
 */
const adoptSharedSession = async (): Promise<void> => {
	if (isLeavingWindow()) return

	const user = await appUserManager.getUser()
	if (!user?.access_token || user.expired) return
	// Checked before raising userLoaded, so not even the plugins' token refresh
	// runs against the other person's session.
	if (reloadOnUserSwitch(user)) return

	// Raising userLoaded is all this has to do: it hands the session to
	// react-oidc-context, restarts the renew timer, lets the plugins exchange
	// their tokens against the new one - and puts this window back to 'active'
	// through the one handler that watches for a usable session.
	await appUserManager.events.load(user, true)
}

/**
 * Parks this window while another one re-authenticates. Two windows racing to
 * Keycloak is what made the old flow bounce users around.
 */
const waitForOtherWindow = (reason: string) => {
	if (state.status !== 'active') return

	setState({ status: 'waiting', reason })
	clearWaitTimer()
	waitTimer = setTimeout(() => {
		waitTimer = null
		if (state.status !== 'waiting') return
		// Whoever started the sign-in never finished it - that window may well
		// be closed by now. Offer this user a way in rather than spin forever.
		setState({ status: 'signed-out', reason })
	}, RECOVERY_WAIT_MS)
}

const handleRemoteSignOut = () => {
	if (isLeavingWindow()) return

	clearWaitTimer()
	setState({
		status: 'signed-out',
		reason: 'The session was ended in another window.',
	})
}

/**
 * Reacts to session events and to the other windows of this browser. Registered
 * once for the lifetime of the shell.
 */
export const startAuthSessionWatch = (): void => {
	if (isWatching) return
	isWatching = true

	// Takes the place of oidc-client-ts' automatic renew, see appUserManager.
	// Every window gets this event at the same moment; the renew lock lets the
	// first one refresh and the others pick its token up.
	appUserManager.events.addAccessTokenExpiring(() => {
		void renewBeforeExpiry()
	})

	// The access token expired without a renew taking its place.
	appUserManager.events.addAccessTokenExpired(() => {
		void handleAuthFailure('The access token expired.')
	})

	// Whose data this page is about to show. When nothing is stored yet, the
	// first userLoaded sets it.
	void appUserManager
		.getUser()
		.then(user => {
			windowUserSub ??= user?.profile.sub
		})
		.catch(() => {
			// Nothing stored - see above.
		})

	// A usable session arrived - from the sign-in redirect coming back, from a
	// renew, or adopted from another window. One handler for all three, so no
	// caller has to remember to report it.
	//
	// Clearing the marker here is what makes the loop guard count *consecutive*
	// failures. Leaving it armed after a sign-in that plainly worked turns the
	// next unrelated hiccup within the guard window into the "Session ended"
	// screen - including on a first visit, where getting a session is the normal
	// path and nothing went wrong at all. A session that really does die again
	// straight away re-arms the marker on its own recovery and is still caught.
	appUserManager.events.addUserLoaded(user => {
		// Also catches a different user arriving by a way other than storage,
		// e.g. a silent renew that picked up someone else's Keycloak cookie.
		if (reloadOnUserSwitch(user)) return
		windowUserSub = user.profile.sub
		clearWaitTimer()
		clearUnreachableRetry()
		unreachableStreak = 0
		clearRecoveryMarker()
		lastSuccessfulRenewAt = Date.now()
		if (state.status !== 'active') setState({ status: 'active' })
	})

	// Another window stored a session. oidc-client-ts writes the user on every
	// completed sign-in and every renew, so this is the only signal needed to
	// keep the windows on one session.
	window.addEventListener('storage', event => {
		if (event.storageArea !== window.localStorage) return
		if (!event.newValue) return
		if (!event.key?.startsWith(OIDC_USER_KEY_PREFIX)) return

		void adoptSharedSession()
	})

	// What another window is doing, which no storage write can express.
	channel?.addEventListener('message', event => {
		switch (event.data as AuthBroadcast) {
			case 'recovering':
				waitForOtherWindow('Another window is renewing the sign-in.')
				break
			case 'signed-out':
				handleRemoteSignOut()
				break
		}
	})
}
