// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { SelectOptions, Selection } from '../../context/PluginProps'
import {
	pickViewer,
	viewerAfterSelect,
	viewersFor,
	ViewerPlugin,
} from './viewerMatching'

/** The query parameters of the selection; the app's own parameters stay as they are. */
const PARAM = {
	node: 'node',
	classification: 'classification',
	useCase: 'useCase',
	viewer: 'viewer',
} as const

export type SelectionState = {
	selection: Selection | null
	/**
	 * The viewer bar: null when closed, otherwise the viewer to show in it (a plugin id,
	 * or empty for the first one that fits).
	 */
	viewer: string | null
}

const fromSearch = (search: string): SelectionState => {
	const params = new URLSearchParams(search)
	const nodeId = params.get(PARAM.node)
	if (!nodeId) return { selection: null, viewer: null }
	return {
		selection: {
			nodeId,
			classification: params.get(PARAM.classification) ?? undefined,
			useCaseId: params.get(PARAM.useCase) ?? undefined,
		},
		viewer: params.get(PARAM.viewer),
	}
}

/** The current query with the selection's parameters set or removed. */
const toSearch = (search: string, { selection, viewer }: SelectionState) => {
	const params = new URLSearchParams(search)
	const set = (key: string, value: string | null | undefined) =>
		value == null ? params.delete(key) : params.set(key, value)
	set(PARAM.node, selection?.nodeId)
	set(PARAM.classification, selection?.classification)
	set(PARAM.useCase, selection?.useCaseId)
	set(PARAM.viewer, selection ? viewer : null)
	const query = params.toString()
	return query ? `?${query}` : ''
}

type State = SelectionState & {
	/** The bar is still to be opened or closed for the selection by the rules of the bar. */
	auto: boolean
}

/** A state from the URL: a viewer it names is shown, without one the rules decide. */
const fromUrlState = (state: SelectionState): State => ({
	...state,
	auto: !!state.selection && state.viewer === null,
})

const CLOSED_KEY = 'pluginhost.viewerBar.closed'

const storedClosed = () => {
	try {
		return window.sessionStorage.getItem(CLOSED_KEY) === 'true'
	} catch {
		return false
	}
}

const storeClosed = (closed: boolean) => {
	try {
		if (closed) window.sessionStorage.setItem(CLOSED_KEY, 'true')
		else window.sessionStorage.removeItem(CLOSED_KEY)
	} catch {
		// Kept for this page only.
	}
}

const keyOf = ({ selection, viewer }: SelectionState) =>
	JSON.stringify([
		selection?.nodeId,
		selection?.classification,
		selection?.useCaseId,
		selection ? viewer : null,
	])

const sameSelection = (a: Selection | null, b: Selection | null) =>
	a?.nodeId === b?.nodeId &&
	a?.classification === b?.classification &&
	a?.useCaseId === b?.useCaseId

/**
 * The selection shared by the app and the viewers, mirrored in the URL
 * (`?node=…&classification=…&useCase=…&viewer=…`).
 *
 * The host owns it: a URL whose parameters were changed from outside - a link, back
 * and forward - is taken over; a URL that lost them because an app navigated with its
 * own query gets them back. Another app or the start page (`app` changes) starts without
 * a selection, unless its URL brings one.
 *
 * The viewer bar follows the selection: it opens for a node a viewer without an indicator
 * fits and closes when a node is selected none fits. Clearing the selection leaves it open
 * with the viewer shown, which then has no selection. Closed by the user, it stays closed for
 * the browser session until the user or an app opens it again. `viewers` is null while the
 * catalog is loading.
 */
export const useSelection = (viewers: ViewerPlugin[] | null, app: string) => {
	const location = useLocation()
	const navigate = useNavigate()
	const [state, setState] = useState<State>(() =>
		fromUrlState(fromSearch(location.search))
	)
	const [closedByUser, setClosedByUser] = useState(storedClosed)
	const [lastViewer, setLastViewer] = useState<string | null>(null)

	// Taken over during render rather than in an effect, as the rest of the shell does.
	const fromUrl = useMemo(
		() => fromSearch(location.search),
		[location.search]
	)
	const urlKey = keyOf(fromUrl)
	const [seenUrlKey, setSeenUrlKey] = useState(urlKey)
	const [seenApp, setSeenApp] = useState(app)
	let current = state
	if (app !== seenApp) {
		setSeenApp(app)
		setSeenUrlKey(urlKey)
		current = fromUrl.selection
			? fromUrlState(fromUrl)
			: { selection: null, viewer: null, auto: false }
		setState(current)
	} else if (urlKey !== seenUrlKey) {
		setSeenUrlKey(urlKey)
		if (fromUrl.selection && urlKey !== keyOf(state)) {
			current = fromUrlState(fromUrl)
			setState(current)
			if (fromUrl.viewer !== null) setClosedByUser(false)
		}
	}

	// The bar for a changed selection, and the viewer for an open bar that names none.
	if (viewers && (current.auto || current.viewer === '')) {
		const viewer = current.auto
			? closedByUser
				? null
				: viewerAfterSelect(
						viewers,
						current.selection,
						current.viewer !== null,
						lastViewer
					)
			: (pickViewer(
					viewersFor(viewers, current.selection, ''),
					lastViewer
				)?.id ?? '')
		if (current.auto || viewer !== current.viewer)
			setState({ selection: current.selection, viewer, auto: false })
	}
	if (current.viewer && current.viewer !== lastViewer)
		setLastViewer(current.viewer)

	useEffect(() => storeClosed(closedByUser), [closedByUser])

	useEffect(() => {
		if (keyOf(fromSearch(location.search)) === keyOf(state)) return
		navigate(
			{
				pathname: location.pathname,
				search: toSearch(location.search, state),
				hash: location.hash,
			},
			{ replace: true }
		)
	}, [location.pathname, location.search, location.hash, navigate, state])

	const select = useCallback(
		(selection: Selection | null, options?: SelectOptions) => {
			const show = options?.viewer !== undefined || !!options?.showViewers
			if (show) setClosedByUser(false)
			setState(current => {
				const next = selection?.nodeId ? { ...selection } : null
				if (!next)
					return current.selection
						? {
								selection: null,
								viewer: current.viewer,
								auto: false,
							}
						: current
				if (show) {
					// Empty: the viewer shown last if it fits, else the first one.
					const viewer = options?.viewer ?? ''
					return sameSelection(current.selection, next) &&
						current.viewer === viewer
						? current
						: { selection: next, viewer, auto: false }
				}
				return sameSelection(current.selection, next)
					? current
					: { selection: next, viewer: current.viewer, auto: true }
			})
		},
		[]
	)

	/** Shows a viewer, or closes the bar for null - the user's choice, kept for the session. */
	const showViewer = useCallback((viewer: string | null) => {
		setClosedByUser(viewer === null)
		setState(current => ({ ...current, viewer, auto: false }))
	}, [])

	return {
		selection: state.selection,
		viewer: state.viewer,
		closedByUser,
		select,
		showViewer,
	}
}
