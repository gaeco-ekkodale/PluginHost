// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useCallback, useMemo, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { CircularProgress } from '@mui/material'

import Navbar from '../components/Navbar'
import RootContent from '../components/RootContent'
import DynComponent from '../components/DynComponent'
import { SignalREvent } from '../features/PluginUpdate/hooks/useSignalRConnection'
import { renewSession } from '../auth/authSession'

import { usePlugins } from './hooks'
import { useDocumentTitle } from './useDocumentTitle'
import { PluginProps } from '../context/PluginProps'
import { showSnackbar } from '../context/snackbar'
import { notify } from '../features/progress/progressBoard'
import { FileViewer } from '../features/Viewers/FileViewer'
import { ViewerHostContext } from '../features/Viewers/viewerHostContext'
import ViewerBar from '../features/Viewers/ViewerBar'
import { useSelection } from '../features/Viewers/useSelection'
import { useFileTab } from '../features/Viewers/useFileTab'
import { toViewerInfo } from '../features/Viewers/viewerMatching'

const Mainpage = () => {
	const handleSignalREvent = useCallback((event: SignalREvent) => {
		if (event.changeType !== 'catalog') return

		if (event.requiresTokenRefresh ?? true) {
			// The catalog changed, so the token's audiences are stale. renewSession
			// coalesces bursts of events into a single silent renew.
			void renewSession()
		}
	}, [])

	const {
		menuGroups,
		storedPlugins,
		homepagePlugin,
		viewers,
		hasLoaded,
		loadFailed,
		refetch,
	} = usePlugins({
		onSignalREvent: handleSignalREvent,
		onPluginListChanged: ({ addedPluginIds, removedPluginIds }) => {
			const parts = [
				addedPluginIds.length ? `${addedPluginIds.length} added` : null,
				removedPluginIds.length
					? `${removedPluginIds.length} removed`
					: null,
			]
				.filter(Boolean)
				.join(', ')

			notify({
				severity: 'info',
				title: parts
					? `App catalog updated (${parts}).`
					: 'App catalog updated.',
			})
		},
	})
	const { pathname } = useLocation()
	useDocumentTitle(pathname, storedPlugins, hasLoaded)

	// The route of the open app, empty on the start page.
	const app =
		storedPlugins
			?.flatMap(({ route }) =>
				route ? [route.startsWith('/') ? route : `/${route}`] : []
			)
			.filter(
				route => pathname === route || pathname.startsWith(`${route}/`)
			)
			.sort((a, b) => b.length - a.length)[0] ?? ''
	const { selection, viewer, closedByUser, select, showViewer } =
		useSelection(hasLoaded ? viewers : null, app)
	const { fileTab, dispatchFileTab, showFile } = useFileTab(app)
	// A maximized bar lies over the app, which keeps its size and state but takes no input.
	const [maximized, setMaximized] = useState(false)

	// Opening the bar on a viewer of the selection shows it rather than the file.
	const selectAndShow = useCallback<PluginProps['select']>(
		(next, options) => {
			if (
				next?.nodeId &&
				(options?.showViewers || options?.viewer !== undefined)
			)
				dispatchFileTab({ type: 'hide' })
			select(next, options)
		},
		[select, dispatchFileTab]
	)

	const viewerInfos = useMemo(() => viewers.map(toViewerInfo), [viewers])
	const pluginProps = useMemo<PluginProps>(
		() => ({
			showSnackbar,
			selection,
			select: selectAndShow,
			FileViewer,
			showFile,
			viewers: viewerInfos,
		}),
		[selection, selectAndShow, showFile, viewerInfos]
	)
	const viewerHost = useMemo(
		() => ({ viewers, pluginProps }),
		[viewers, pluginProps]
	)

	// Routes must not mount before the plugin list is known. Otherwise no route matches
	// the requested plugin path yet and the catch-all renders a 404 for a few frames -
	// visible as a flash whenever a plugin is opened directly or the page is reloaded.
	// `isLoading` is not enough: while the query is still disabled (no token yet) it is
	// false even though nothing has been fetched.
	const showInitialLoader = !hasLoaded

	return (
		<div className='flex h-screen flex-col overflow-hidden'>
			<Navbar
				menuGroups={menuGroups}
				hasLoaded={hasLoaded}
				loadFailed={loadFailed}
				onLayoutSaved={refetch}
				onReload={refetch}
			/>
			{showInitialLoader ? (
				<div className='flex h-full w-full flex-col items-center justify-center gap-2'>
					<CircularProgress />
					<div className='text-gray-600'>Loading apps…</div>
				</div>
			) : (
				<ViewerHostContext.Provider value={viewerHost}>
					<div className='relative flex min-h-0 flex-1 overflow-hidden'>
						{/* isolate: the z-indexes of an app stay inside it, below the maximized viewer bar. */}
						<div
							className='isolate flex min-w-0 flex-1 flex-col'
							inert={maximized}
						>
							<Routes>
								<Route
									path='/'
									element={
										homepagePlugin ? (
											<div className='w-full flex-1 overflow-auto'>
												<DynComponent
													plugin={homepagePlugin}
													key={homepagePlugin.id}
													pluginProps={pluginProps}
												/>
											</div>
										) : (
											<RootContent />
										)
									}
								/>
								{storedPlugins?.map(plugin => (
									<Route
										key={plugin.id}
										path={`${plugin.route}/*`}
										element={
											<div className='w-full flex-1 overflow-auto'>
												<DynComponent
													plugin={plugin}
													key={plugin.id}
													pluginProps={pluginProps}
												/>
											</div>
										}
									/>
								))}

								<Route
									path='*'
									element={
										<div className='flex h-full w-full flex-col items-center justify-center gap-4'>
											<h1 className='text-4xl font-bold text-gray-800'>
												404
											</h1>
											<p className='text-xl text-gray-600'>
												This page could not be found.
											</p>
										</div>
									}
								/>
							</Routes>
						</div>
						<ViewerBar
							viewers={viewers}
							selection={selection}
							viewer={viewer}
							onShowViewer={showViewer}
							fileTab={fileTab}
							onFileTab={dispatchFileTab}
							closedByUser={closedByUser}
							maximized={maximized}
							onMaximize={setMaximized}
							pluginProps={pluginProps}
						/>
					</div>
				</ViewerHostContext.Provider>
			)}
		</div>
	)
}

export default Mainpage
