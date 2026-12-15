// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import React, {
	Suspense,
	useEffect,
	useState,
	useCallback,
	useMemo,
	useRef,
} from 'react'
import { CircularProgress } from '@mui/material'
import { GetPluginDto, PluginsService } from '../api'
import ErrorBoundary from './ErrorBoundary'
import PluginErrorPanel from './PluginErrorPanel'
import { AuthProvider } from 'react-oidc-context'
import { User, UserManager } from 'oidc-client-ts'
import { appUserManager, pluginUserStore } from '../auth/appUserManager'
import { clearActiveClient, setActiveClient } from '../auth/activeClient'
import { clientRolesOf } from '../auth/clientRoles'
import { PluginProps, ViewerProps } from '../context/PluginProps'
import {
	loadRemoteComponent,
	MissingSessionError,
	PluginLoadAborted,
	PluginLoadFailure,
	runWithRecovery,
	toPluginLoadFailure,
} from './pluginLoading'

const UNAVAILABLE_RETRY_MS = 5_000
const UNAVAILABLE_RETRY_MAX_MS = 60_000

export type DynComponentProps = {
	plugin: GetPluginDto
	pluginProps: PluginProps | ViewerProps
	/** Smaller loading and error states, for a viewer next to an app. */
	compact?: boolean
}

/** An app or a viewer, loaded with a token of its own client. */
const Plugin = ({ plugin, pluginProps, compact }: DynComponentProps) => {
	const [Component, setComponent] =
		useState<React.ComponentType<ViewerProps> | null>(null)
	const [failure, setFailure] = useState<PluginLoadFailure | null>(null)
	// Bumped to load the plugin again.
	const [loadCount, setLoadCount] = useState(0)

	const userManager = useMemo(
		() =>
			new UserManager({
				authority: `${import.meta.env.VITE_KEYCLOAK_URL}/realms/${import.meta.env.VITE_KEYCLOAK_REALM}`,
				client_id: 'plugin',
				redirect_uri: `${window.location.origin}${window.location.pathname}`,
				// Every exchanged token is issued for the same Keycloak client,
				// so a shared store would put them all under one key and two
				// plugins on screen would overwrite each other's token.
				userStore: pluginUserStore(),
				// The exchanged token is derived from the shell session, so it
				// is re-minted with every shell renew rather than refreshed on
				// its own (see the refresh effect below).
				automaticSilentRenew: false,
			}),
		// Every DynComponent is keyed by plugin id, so one manager and one
		// token store live exactly as long as this plugin's mount.
		[]
	)

	// Set while the plugin is unmounted, so an exchange that was still under
	// way when it left does not store a token nobody will use - or restart the
	// expiry timers the unmount just stopped.
	const isDisposedRef = useRef(false)

	const exchangeOnce = useCallback(async () => {
		const currentUser = await appUserManager.getUser()
		if (!currentUser?.access_token) throw new MissingSessionError()

		// The endpoint takes the caller's token from the Authorization header
		// and checks it carries a licence for the plugin's client, so there is
		// nothing to pass in the body.
		const tokenResponse = await PluginsService.exchangeTokenEndpoint(
			plugin.clientId
		)
		if (isDisposedRef.current) return

		const user = new User({
			session_state: tokenResponse.session_state || '',
			access_token: tokenResponse.access_token,
			token_type: tokenResponse.token_type || 'Bearer',
			scope: tokenResponse.scope || '',
			profile: currentUser.profile,
			expires_at: Math.floor(Date.now() / 1000) + tokenResponse.expires_in,
		})

		await userManager.storeUser(user)
		await userManager.events.load(user, true)

		// An app is the active client: the account menu shows the client roles its token carries. A viewer next to it
		// is not.
		if (plugin.kind === 'app')
			setActiveClient({
				pluginId: plugin.id,
				name: plugin.name,
				clients: clientRolesOf(tokenResponse.access_token),
			})
	}, [plugin.clientId, plugin.id, plugin.kind, plugin.name, userManager])

	/**
	 * Exchanges the token, one exchange at a time. A request that arrives while
	 * one is running is not dropped but queued behind it: the shell token it
	 * reacts to may be newer than the one the running exchange sent, and
	 * dropping it would leave the plugin on the old one - after a user switch in
	 * another window, on the previous user's.
	 */
	const exchangeRef = useRef<{ running: Promise<void> | null; again: boolean }>(
		{ running: null, again: false }
	)
	const exchangeToken = useCallback((): Promise<void> => {
		const exchange = exchangeRef.current
		if (exchange.running) {
			exchange.again = true
			return exchange.running
		}

		exchange.running = (async () => {
			try {
				do {
					exchange.again = false
					await exchangeOnce()
					// A request queued while the plugin was leaving has no one to
					// serve; exchangeOnce would drop its token anyway.
				} while (exchange.again && !isDisposedRef.current)
			} finally {
				exchange.running = null
			}
		})()
		return exchange.running
	}, [exchangeOnce])

	// A different remote, or another attempt, starts from a clean loading
	// state. Adjusted during render instead of in the load effect; the initial
	// state covers the mount.
	const loadKey = [
		plugin.id,
		plugin.clientId,
		plugin.url,
		plugin.module,
		plugin.name,
		loadCount,
	].join('|')
	const [prevLoadKey, setPrevLoadKey] = useState(loadKey)
	if (loadKey !== prevLoadKey) {
		setPrevLoadKey(loadKey)
		setComponent(null)
		setFailure(null)
	}

	useEffect(() => {
		const controller = new AbortController()
		const { signal } = controller

		const load = async () => {
			try {
				// Independent of each other - the module fetch needs no token -
				// so the plugin waits for the slower one, not for both in turn.
				const [, loadedComponent] = await Promise.all([
					runWithRecovery(exchangeToken, {
						stage: 'token',
						pluginName: plugin.name,
						signal,
					}),
					runWithRecovery(
						() =>
							loadRemoteComponent(
								remoteName(plugin.id),
								plugin.url,
								plugin.module
							),
						{ stage: 'module', pluginName: plugin.name, signal }
					),
				])

				if (!signal.aborted) setComponent(() => loadedComponent)
			} catch (error) {
				if (signal.aborted || error instanceof PluginLoadAborted) return
				const loadFailure = toPluginLoadFailure(error, 'module')
				console.error(
					`[plugin] "${plugin.name}" could not be loaded:`,
					error
				)
				setFailure(loadFailure)
				// The other step may still be retrying; its result is not needed.
				controller.abort()
			}
		}

		void load()

		return () => controller.abort()
	}, [
		exchangeToken,
		plugin.id,
		plugin.url,
		plugin.module,
		plugin.name,
		loadCount,
	])

	/**
	 * Keeps the plugin's token alive for as long as the plugin is on screen: it
	 * is re-minted whenever the shell session is loaded or renewed, in this
	 * window or adopted from another one. The shell renews ahead of its own
	 * expiry, and the plugin token is minted from it right after, so the plugin
	 * token never runs out first.
	 *
	 * Failures go through the same recovery as the first load; one that is left
	 * over is only logged, because the plugin keeps working on its current
	 * token until it expires, and the next renew tries again.
	 */
	useEffect(() => {
		const controller = new AbortController()

		const refresh = () => {
			runWithRecovery(exchangeToken, {
				stage: 'token',
				pluginName: plugin.name,
				signal: controller.signal,
			}).catch(error => {
				if (error instanceof PluginLoadAborted) return
				console.warn(
					`[plugin] Token for "${plugin.name}" could not be refreshed:`,
					error
				)
			})
		}

		appUserManager.events.addUserLoaded(refresh)

		return () => {
			controller.abort()
			appUserManager.events.removeUserLoaded(refresh)
		}
	}, [exchangeToken, plugin.name])

	// Drops the token with the plugin. Besides the token itself this cancels
	// the manager's expiry timers, which would otherwise keep both alive until
	// the token ran out.
	useEffect(() => {
		isDisposedRef.current = false
		return () => {
			isDisposedRef.current = true
			void userManager.removeUser()
			clearActiveClient(plugin.id)
		}
	}, [userManager, plugin.id])

	const retry = useCallback(() => setLoadCount(count => count + 1), [])

	// Timed retries since the plugin was last on screen; sets the backoff.
	const unavailableRetriesRef = useRef(0)
	useEffect(() => {
		if (Component) unavailableRetriesRef.current = 0
	}, [Component])

	// A plugin that could not be reached is most likely fixed by the
	// connection coming back, by the session coming back after Keycloak was
	// down, or by its service coming back - so each retries it without waiting
	// for the user to click. Nothing announces the service, so a timer backs
	// off from 5 s to 60 s for it.
	useEffect(() => {
		if (failure?.kind !== 'unavailable') return
		const delay = Math.min(
			UNAVAILABLE_RETRY_MS * 2 ** unavailableRetriesRef.current,
			UNAVAILABLE_RETRY_MAX_MS
		)
		const timer = window.setTimeout(() => {
			unavailableRetriesRef.current += 1
			retry()
		}, delay)
		window.addEventListener('online', retry)
		appUserManager.events.addUserLoaded(retry)
		return () => {
			window.clearTimeout(timer)
			window.removeEventListener('online', retry)
			appUserManager.events.removeUserLoaded(retry)
		}
	}, [failure, retry])

	/**
	 * Keeps one continuous loading state from mount until the remote is on screen.
	 * The remote is fetched, its token exchanged and its own data loaded afterwards, so
	 * anything less than a spinner here reads as a broken page rather than as progress.
	 */
	const loadingFallback = (
		<div
			className={`flex h-full w-full items-center justify-center ${compact ? 'py-6' : 'py-16'}`}
		>
			<CircularProgress size={compact ? 28 : 40} />
		</div>
	)

	return (
		<Suspense fallback={loadingFallback}>
			<ErrorBoundary
				pluginName={plugin.name}
				onRetry={retry}
				resetKey={loadCount}
				compact={compact}
			>
				<AuthProvider userManager={userManager}>
					{failure ? (
						<PluginErrorPanel
							pluginName={plugin.name}
							failure={failure}
							onRetry={retry}
							compact={compact}
						/>
					) : Component ? (
						<Component {...pluginProps} />
					) : (
						loadingFallback
					)}
				</AuthProvider>
			</ErrorBoundary>
		</Suspense>
	)
}

/**
 * The module federation name of a plugin. The plugin id `<client id>/<module>` contains a
 * slash, which `loadRemote` reads as the start of the module.
 */
const remoteName = (pluginId: string) =>
	pluginId.replace(
		/[^A-Za-z0-9]/g,
		char => `_${char.charCodeAt(0).toString(16)}`
	)

/** A refetched plugin list brings new signed URLs; the plugin only re-renders for new props. */
const arePropsEqual = (
	prevProps: DynComponentProps,
	nextProps: DynComponentProps
) => {
	return (
		prevProps.plugin.id === nextProps.plugin.id &&
		prevProps.plugin.module === nextProps.plugin.module &&
		prevProps.plugin.route === nextProps.plugin.route &&
		prevProps.pluginProps === nextProps.pluginProps &&
		prevProps.compact === nextProps.compact
	)
}

// Memoize the component to prevent unnecessary re-renders
export default React.memo(Plugin, arePropsEqual)
