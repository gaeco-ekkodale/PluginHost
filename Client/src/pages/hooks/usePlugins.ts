// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import {
	useEffect,
	useEffectEvent,
	useState,
	useCallback,
	useMemo,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from 'react-oidc-context'

import {
	GetPluginDto,
	PluginMenuGroupDto,
	PluginMenuService,
	PluginsService,
} from '../../api'
import { isViewer, ViewerPlugin } from '../../features/Viewers/viewerMatching'
import {
	SignalREvent,
	useSignalRConnection,
} from '../../features/PluginUpdate/hooks/useSignalRConnection'

interface UsePluginsOptions {
	onSignalREvent: (event: SignalREvent) => void
	onPluginListChanged?: (payload: {
		addedPluginIds: string[]
		removedPluginIds: string[]
	}) => void
}

export interface UsePluginsReturn {
	menuGroups: PluginMenuGroupDto[]
	storedPlugins: GetPluginDto[] | undefined
	homepagePlugin: GetPluginDto | undefined
	/** The viewers the user may open; they are not in the menu. */
	viewers: ViewerPlugin[]
	refetch: () => void
	isLoading: boolean
	/**
	 * True once the menu request has settled at least once - also when it failed,
	 * so a failing menu cannot leave the shell in an endless loading state.
	 */
	hasLoaded: boolean
	/** True when the last menu request failed. */
	loadFailed: boolean
}

/**
 * Custom hook to manage plugin fetching via plugin-menu endpoint, storage, and SignalR updates
 */
const toSortedPluginIds = (plugins: GetPluginDto[] | undefined): string[] =>
	(plugins?.map(plugin => plugin.id) ?? []).sort()

const areSortedIdListsEqual = (left: string[], right: string[]): boolean =>
	left.length === right.length &&
	left.every((value, index) => value === right[index])

type PluginListChange = {
	addedPluginIds: string[]
	removedPluginIds: string[]
}

const NO_MENU_GROUPS: PluginMenuGroupDto[] = []
const NO_VIEWERS: ViewerPlugin[] = []

/** What a viewer is, without its signed URLs, which change once a day. */
const viewerSignature = (viewers: ViewerPlugin[]) =>
	JSON.stringify(
		viewers.map(({ id, clientId, name, module, viewer }) => [
			id,
			clientId,
			name,
			module,
			viewer,
		])
	)

export const usePlugins = ({
	onSignalREvent,
	onPluginListChanged,
}: UsePluginsOptions): UsePluginsReturn => {
	const [storedPlugins, setStoredPlugins] = useState<
		GetPluginDto[] | undefined
	>(undefined)
	const [storedMenuGroups, setStoredMenuGroups] =
		useState<PluginMenuGroupDto[]>(NO_MENU_GROUPS)
	const [pluginListChange, setPluginListChange] =
		useState<PluginListChange | null>(null)
	const auth = useAuth()

	const {
		data: menuGroups,
		refetch,
		isLoading,
		isError,
	} = useQuery({
		queryKey: ['pluginhost-plugin-menu'],
		queryFn: () => PluginMenuService.getPluginMenu(),
		enabled: !!auth.user?.access_token,
	})

	const { data: myPlugins, refetch: refetchMyPlugins } = useQuery({
		queryKey: ['pluginhost-my-plugins'],
		queryFn: () => PluginsService.getMyPlugins(),
		enabled: !!auth.user?.access_token,
	})

	/**
	 * The viewers, kept while they stay the same, so the props of the plugins on screen do not
	 * change with every fetch. Adjusted during render, like the plugins below.
	 */
	const [storedViewers, setStoredViewers] =
		useState<ViewerPlugin[]>(NO_VIEWERS)
	if (myPlugins) {
		const fetchedViewers = myPlugins.filter(isViewer)
		if (viewerSignature(fetchedViewers) !== viewerSignature(storedViewers))
			setStoredViewers(fetchedViewers)
	}

	// Flatten all plugins from all groups
	const fetchedPlugins = useMemo<GetPluginDto[]>(
		() => (menuGroups ?? []).flatMap(g => g.plugins ?? []),
		[menuGroups]
	)

	/**
	 * Sync fetched groups/plugins into stored state. Adjusted during render
	 * instead of in an effect; the stored plugin list only changes when the set
	 * of plugin IDs changes, so mounted plugins are not re-created on refetch.
	 */
	if (!isLoading && menuGroups) {
		if (storedPlugins === undefined) {
			setStoredPlugins(fetchedPlugins)
		} else {
			const newIds = toSortedPluginIds(fetchedPlugins)
			const oldIds = toSortedPluginIds(storedPlugins)

			if (!areSortedIdListsEqual(newIds, oldIds)) {
				setStoredPlugins(fetchedPlugins)
				setPluginListChange({
					addedPluginIds: newIds.filter(id => !oldIds.includes(id)),
					removedPluginIds: oldIds.filter(id => !newIds.includes(id)),
				})
			}
		}

		if (menuGroups !== storedMenuGroups) setStoredMenuGroups(menuGroups)
	}

	/**
	 * Notify the caller about added/removed plugins (a side effect, so it stays
	 * in an effect - once per detected change).
	 */
	const notifyPluginListChanged = useEffectEvent((change: PluginListChange) =>
		onPluginListChanged?.(change)
	)

	useEffect(() => {
		if (pluginListChange) notifyPluginListChanged(pluginListChange)
	}, [pluginListChange])

	/**
	 * Homepage plugin derived from stored plugins
	 */
	const homepagePlugin = useMemo(() => {
		return storedPlugins?.find(plugin =>
			plugin.id.toLowerCase().includes('homepage')
		)
	}, [storedPlugins])

	/**
	 * Handle SignalR events
	 */
	const handleSignalREvent = useCallback(
		(event: SignalREvent) => {
			onSignalREvent(event)
			refetch()
			refetchMyPlugins()
		},
		[onSignalREvent, refetch, refetchMyPlugins]
	)

	useSignalRConnection(handleSignalREvent)

	/**
	 * Refetch when auth token changes
	 */
	useEffect(() => {
		refetch()
		refetchMyPlugins()
	}, [auth.user?.access_token, refetch, refetchMyPlugins])

	return {
		menuGroups: storedMenuGroups,
		storedPlugins,
		homepagePlugin,
		viewers: storedViewers,
		refetch,
		isLoading,
		hasLoaded: storedPlugins !== undefined || isError,
		loadFailed: isError,
	}
}
