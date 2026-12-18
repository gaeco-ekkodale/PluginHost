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
	useRef,
	useState,
	type KeyboardEvent,
	type PointerEvent,
} from 'react'
import { IconButton, Tab, Tabs, Tooltip } from '@mui/material'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import CloseIcon from '@mui/icons-material/Close'
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import DynComponent from '../../components/DynComponent'
import { PluginProps, Selection } from '../../context/PluginProps'
import { FileTab, FileTabAction, isFileShown } from './fileTab'
import { FileViewer } from './FileViewer'
import { pickViewer, viewersFor, ViewerPlugin } from './viewerMatching'
import ViewerTabs from './ViewerTabs'

const WIDTH_KEY = 'pluginhost.viewerBar.width'
const MIN_WIDTH = 320
/** What the app keeps at least when the bar is widened. */
const MIN_APP_WIDTH = 360
const KEY_STEP = 32
/** The width of the bar until the user sets one: a third of the content area. */
const DEFAULT_WIDTH = '33.333%'

const storedWidth = () => {
	try {
		const width = Number(window.localStorage.getItem(WIDTH_KEY))
		return width >= MIN_WIDTH ? width : null
	} catch {
		return null
	}
}

const storeWidth = (width: number | null) => {
	try {
		if (width === null) window.localStorage.removeItem(WIDTH_KEY)
		else window.localStorage.setItem(WIDTH_KEY, String(width))
	} catch {
		// Not remembered, still applied.
	}
}

/** The width of the bar, changed by dragging its left edge or with the arrow keys on it. */
const useBarWidth = () => {
	const barRef = useRef<HTMLDivElement>(null)
	const [width, setWidth] = useState<number | null>(storedWidth)
	const [dragging, setDragging] = useState(false)
	const drag = useRef<{ startX: number; startWidth: number } | null>(null)

	const clamp = (value: number) => {
		const available =
			barRef.current?.parentElement?.clientWidth ?? window.innerWidth
		return Math.round(
			Math.max(MIN_WIDTH, Math.min(value, available - MIN_APP_WIDTH))
		)
	}
	const commit = (value: number) => {
		const next = clamp(value)
		setWidth(next)
		storeWidth(next)
	}
	const current = () => barRef.current?.offsetWidth ?? width ?? MIN_WIDTH

	const handleProps = {
		role: 'separator',
		'aria-orientation': 'vertical' as const,
		'aria-label': 'Resize viewers',
		tabIndex: 0,
		onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
			event.currentTarget.setPointerCapture(event.pointerId)
			drag.current = { startX: event.clientX, startWidth: current() }
			setDragging(true)
		},
		onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
			// The bar sits right of the handle: moving left widens it.
			if (drag.current)
				setWidth(
					clamp(
						drag.current.startWidth +
							drag.current.startX -
							event.clientX
					)
				)
		},
		onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
			if (!drag.current) return
			commit(
				drag.current.startWidth + drag.current.startX - event.clientX
			)
			drag.current = null
			setDragging(false)
		},
		onDoubleClick: () => {
			setWidth(null)
			storeWidth(null)
		},
		onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
			if (event.key === 'ArrowLeft') commit(current() + KEY_STEP)
			else if (event.key === 'ArrowRight') commit(current() - KEY_STEP)
			else return
			event.preventDefault()
		},
	}

	return { barRef, width, dragging, handleProps }
}

interface ViewerBarProps {
	viewers: ViewerPlugin[]
	selection: Selection | null
	/**
	 * null: the bar is closed; otherwise the viewer to show, empty for the one shown last if it
	 * fits, else the first one without an indicator.
	 */
	viewer: string | null
	onShowViewer: (viewer: string | null) => void
	/** The file an app shows in the bar (`showFile`), as a tab before the viewers. */
	fileTab: FileTab
	onFileTab: (action: FileTabAction) => void
	/** The user closed the bar; a handle at the edge opens it again. */
	closedByUser: boolean
	/** The bar takes the whole content area. */
	maximized: boolean
	onMaximize: (maximized: boolean) => void
	pluginProps: PluginProps
	/**
	 * The bar slides in while it opens, out while it closes, over the app; the app gives way once,
	 * not on every frame (see SlidingViewerBar).
	 */
	motion?: 'enter' | 'leave'
}

/** How long the bar takes to slide in or out, as in index.css. */
const SLIDE_MS = 200

/** The tabs of the bar; without a selection, the viewer left open stays alone in the bar. */
const tabsOf = ({ viewers, selection, viewer }: ViewerBarProps) =>
	selection
		? viewersFor(viewers, selection, viewer)
		: viewers.filter(tab => tab.id === viewer)

/** Whether the bar is open for the viewers of the selection. */
const viewersOpenFor = (props: ViewerBarProps) =>
	props.viewer !== null &&
	(props.selection !== null || tabsOf(props).length > 0)

/**
 * The viewers for the selection, as tabs next to the app. A viewer is mounted anew for every
 * node unless it declares keepMounted. A keepMounted viewer stays mounted once opened - while
 * another tab is shown, while the selection is not one of its classes and while the bar is
 * closed - hidden and with the props of the selection it showed last; taking it out would
 * start it anew (a 3D viewer loads its models again).
 *
 * The file tab stays mounted while a viewer is shown; a file replacing it is mounted anew.
 */
const ViewerBar = ({
	viewers,
	selection,
	viewer,
	onShowViewer,
	fileTab,
	onFileTab,
	closedByUser,
	maximized,
	onMaximize,
	pluginProps,
	motion,
}: ViewerBarProps) => {
	const { barRef, width, dragging, handleProps } = useBarWidth()
	const props = { viewers, selection, viewer, fileTab } as ViewerBarProps
	const tabs = tabsOf(props)
	const active = pickViewer(tabs, viewer)
	const viewersOpen = viewersOpenFor(props)
	const fileShown = isFileShown(fileTab, viewersOpen)
	const open = viewersOpen || !!fileTab
	const viewerShown = viewersOpen && !fileShown

	// The keepMounted viewers opened so far, with the props they showed last; adjusted during render.
	const [kept, setKept] = useState<Record<string, PluginProps>>({})
	if (
		viewerShown &&
		active?.viewer.keepMounted &&
		kept[active.id] !== pluginProps
	)
		setKept({ ...kept, [active.id]: pluginProps })

	// A bar that closes, also because its viewer left the catalog, leaves no app behind it locked.
	useEffect(() => {
		if (maximized && !open) onMaximize(false)
	}, [maximized, open, onMaximize])

	useEffect(() => {
		if (!maximized) return
		const restore = (event: globalThis.KeyboardEvent) => {
			if (event.key === 'Escape' && !event.defaultPrevented)
				onMaximize(false)
		}
		window.addEventListener('keydown', restore)
		return () => window.removeEventListener('keydown', restore)
	}, [maximized, onMaximize])

	const reopen =
		!open &&
		selection &&
		closedByUser &&
		tabs.some(tab => !tab.viewer.indicator) ? (
			// Outlined in the host's primary colour: noticed at the edge of the window, without taking over.
			<Tooltip title='Show viewers' placement='left'>
				<button
					type='button'
					onClick={() => onShowViewer('')}
					aria-label={`Show viewers (${tabs.length})`}
					className='viewer-handle-enter border-primary/40 text-primary hover:bg-primary/5 focus-visible:ring-primary/30 absolute top-1/3 right-0 z-10 flex cursor-pointer items-center gap-1 rounded-l-md border border-r-0 bg-white px-1 py-2 text-xs font-medium shadow-md outline-none [writing-mode:vertical-rl] focus-visible:ring-2'
				>
					<ChevronLeftIcon
						sx={{ fontSize: 16, transform: 'rotate(90deg)' }}
					/>
					Viewers
					<span className='bg-primary/10 rounded-full px-0.5 py-1 leading-none'>
						{tabs.length}
					</span>
				</button>
			</Tooltip>
		) : null

	// The kept viewers first and in a fixed order: moving an iframe in the page reloads it.
	const mounted = [
		...viewers.filter(tab => tab.viewer.keepMounted && kept[tab.id]),
		...(viewerShown && active && !active.viewer.keepMounted
			? [active]
			: []),
	]

	const showViewer = (id: string) => {
		onFileTab({ type: 'hide' })
		onShowViewer(id)
	}
	// Closing the bar leaves the user's choice for the viewers as it is when it was open for the file alone.
	const close = () => {
		if (viewersOpen) onShowViewer(null)
		onFileTab({ type: 'close' })
	}
	const fileTitle = fileTab?.file.title ?? 'File'

	return (
		<>
			{reopen}
			{(open || mounted.length > 0) && (
				<aside
					ref={barRef}
					aria-label='Viewers'
					className={
						open
							? `flex min-h-0 flex-col border-l border-gray-200 bg-white ${maximized ? 'absolute inset-0 z-20' : motion ? `absolute inset-y-0 right-0 z-20 viewer-bar-${motion}` : 'relative shrink-0'}`
							: 'hidden'
					}
					style={
						open
							? {
									width: maximized
										? undefined
										: (width ?? DEFAULT_WIDTH),
									minWidth: MIN_WIDTH,
								}
							: undefined
					}
				>
					{open && !maximized && (
						<Tooltip
							title='Drag to resize, double-click to reset'
							placement='left'
						>
							<div
								{...handleProps}
								className={`hover:bg-primary/40 focus-visible:bg-primary/40 absolute inset-y-0 left-0 z-10 w-2 cursor-col-resize touch-none outline-none ${dragging ? 'bg-primary/40' : ''}`}
							/>
						</Tooltip>
					)}
					{open && (
						<div className='flex items-center border-b border-gray-200 pr-1 pl-3'>
							<div className='flex min-w-0 flex-1 items-center'>
								{fileTab && (
									<div className='flex max-w-1/2 min-w-0 shrink-0 items-center border-r border-gray-200 pr-1'>
										<Tabs
											value={fileShown ? 'file' : false}
											onChange={() =>
												onFileTab({ type: 'show' })
											}
											sx={{ minHeight: 40, minWidth: 0 }}
										>
											<Tab
												value='file'
												label={fileTitle}
												title={fileTitle}
												sx={{
													minHeight: 40,
													py: 0.5,
													textTransform: 'none',
													display: 'block',
													overflow: 'hidden',
													textOverflow: 'ellipsis',
													whiteSpace: 'nowrap',
												}}
											/>
										</Tabs>
										<Tooltip title='Close file'>
											<IconButton
												size='small'
												onClick={() =>
													onFileTab({ type: 'close' })
												}
												aria-label={`Close ${fileTitle}`}
											>
												<CloseIcon
													sx={{ fontSize: 16 }}
												/>
											</IconButton>
										</Tooltip>
									</div>
								)}
								{tabs.length > 0 ? (
									<div className='min-w-0 flex-1 pl-1'>
										<ViewerTabs
											tabs={tabs}
											active={
												viewerShown
													? active?.id
													: undefined
											}
											onShow={showViewer}
										/>
									</div>
								) : fileTab ? null : (
									<div className='py-2.5 text-sm font-medium text-gray-700'>
										Viewers
									</div>
								)}
							</div>
							<Tooltip title={maximized ? 'Restore' : 'Maximize'}>
								<IconButton
									size='small'
									onClick={() => onMaximize(!maximized)}
									aria-label={
										maximized
											? 'Restore viewers'
											: 'Maximize viewers'
									}
									aria-pressed={maximized}
								>
									{maximized ? (
										<CloseFullscreenIcon fontSize='small' />
									) : (
										<OpenInFullIcon fontSize='small' />
									)}
								</IconButton>
							</Tooltip>
							<Tooltip title='Close'>
								<IconButton
									size='small'
									onClick={close}
									aria-label='Close viewers'
								>
									<CloseIcon fontSize='small' />
								</IconButton>
							</Tooltip>
						</div>
					)}
					<div
						className='flex min-h-0 flex-1 flex-col overflow-auto'
						style={{ pointerEvents: dragging ? 'none' : undefined }}
					>
						{mounted.map(tab => {
							const shown = viewerShown && tab.id === active?.id
							return (
								<div
									key={
										tab.viewer.keepMounted
											? tab.id
											: `${tab.id}/${selection?.nodeId}`
									}
									className={`min-h-0 flex-1 flex-col ${shown ? 'flex' : 'hidden'}`}
								>
									<DynComponent
										plugin={tab}
										pluginProps={
											shown ? pluginProps : kept[tab.id]
										}
										compact
									/>
								</div>
							)
						})}
						{fileTab && (
							<div
								key={fileTab.file.url}
								className={`min-h-0 flex-1 flex-col ${fileShown ? 'flex' : 'hidden'}`}
							>
								<FileViewer file={fileTab.file} />
							</div>
						)}
						{viewerShown && tabs.length === 0 && (
							<p className='p-4 text-sm text-gray-600'>
								There is no viewer for this element.
							</p>
						)}
					</div>
				</aside>
			)}
		</>
	)
}

/**
 * The bar, sliding in when it opens and out when it closes. While it slides out it keeps showing
 * what it showed last, then it closes.
 */
const SlidingViewerBar = (props: ViewerBarProps) => {
	const open = viewersOpenFor(props) || !!props.fileTab
	const [shownOpen, setShownOpen] = useState<ViewerBarProps | null>(null)
	const [entering, setEntering] = useState(false)
	const [leaving, setLeaving] = useState<ViewerBarProps | null>(null)
	// Adjusted during render: the props it showed open last, and those it slides out with.
	if (open && shownOpen !== props) {
		setShownOpen(props)
		if (!shownOpen && !props.maximized) setEntering(true)
		if (leaving) setLeaving(null)
	} else if (!open && shownOpen) {
		setShownOpen(null)
		setEntering(false)
		if (!props.maximized) setLeaving(shownOpen)
	}
	useEffect(() => {
		if (!entering && !leaving) return
		const done = window.setTimeout(() => {
			setEntering(false)
			setLeaving(null)
		}, SLIDE_MS)
		return () => window.clearTimeout(done)
	}, [entering, leaving])
	return leaving ? (
		<ViewerBar {...leaving} motion='leave' />
	) : (
		<ViewerBar {...props} motion={entering ? 'enter' : undefined} />
	)
}

export default SlidingViewerBar
