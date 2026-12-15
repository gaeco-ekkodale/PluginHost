// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useEffect, useRef, useState } from 'react'
import { Button, Menu, MenuItem, Tab, Tabs } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { shownTabs, usedNow } from './tabRanking'
import { ViewerPlugin } from './viewerMatching'

const RECENT_KEY = 'pluginhost.viewerBar.recent'

const storedRecent = (): string[] => {
	try {
		const value: unknown = JSON.parse(
			window.localStorage.getItem(RECENT_KEY) ?? '[]'
		)
		return Array.isArray(value)
			? value.filter((id): id is string => typeof id === 'string')
			: []
	} catch {
		return []
	}
}

const storeRecent = (recent: string[]) => {
	try {
		window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
	} catch {
		// Kept for this page only.
	}
}

const tabSx = { minHeight: 40, py: 0.5, textTransform: 'none' } as const

interface ViewerTabsProps {
	tabs: ViewerPlugin[]
	active: string | undefined
	onShow: (id: string) => void
}

/**
 * The tabs of the viewers, as many as fit; the others are in a menu at the end. The tabs shown
 * are the active one and the ones used last (kept in the browser), in their usual order, so
 * using a shown tab does not move the others.
 */
const ViewerTabs = ({ tabs, active, onShow }: ViewerTabsProps) => {
	const rowRef = useRef<HTMLDivElement>(null)
	const measureRef = useRef<HTMLDivElement>(null)
	const menuButtonRef = useRef<HTMLButtonElement>(null)
	const [available, setAvailable] = useState(0)
	const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
	const [menuWidth, setMenuWidth] = useState(0)
	const [recent, setRecent] = useState(storedRecent)
	const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)

	// The viewer shown counts as used, whether the user, an app or the bar's rules chose it;
	// adjusted during render.
	let current = recent
	if (active && recent[0] !== active) {
		current = usedNow(recent, active)
		setRecent(current)
	}
	useEffect(() => storeRecent(recent), [recent])

	useEffect(() => {
		const row = rowRef.current
		if (!row) return
		const observer = new ResizeObserver(([entry]) =>
			setAvailable(entry.contentRect.width)
		)
		observer.observe(row)
		return () => observer.disconnect()
	}, [])

	// Every tab is rendered once out of sight, to know its width before deciding what fits.
	const tabKey = tabs.map(tab => `${tab.id}:${tab.name}`).join('|')
	useEffect(() => {
		const row = measureRef.current
		if (!row) return
		const elements = [...row.querySelectorAll<HTMLElement>('[data-tab]')]
		const observer = new ResizeObserver(() => {
			setWidths(
				new Map(
					elements.map(element => [
						element.dataset.tab!,
						element.offsetWidth,
					])
				)
			)
			setMenuWidth(menuButtonRef.current?.offsetWidth ?? 0)
		})
		elements.forEach(element => observer.observe(element))
		if (menuButtonRef.current) observer.observe(menuButtonRef.current)
		return () => observer.disconnect()
	}, [tabKey])

	const ids = tabs.map(tab => tab.id)
	const shown = shownTabs(ids, active, current, widths, available, menuWidth)
	const visible = tabs.filter(tab => shown.has(tab.id))
	const hidden = tabs.filter(tab => !shown.has(tab.id))

	const show = (id: string) => {
		setMenuAnchor(null)
		onShow(id)
	}

	return (
		<div ref={rowRef} className='relative flex w-full min-w-0 items-center'>
			<div
				ref={measureRef}
				aria-hidden
				className='pointer-events-none invisible absolute top-0 left-0 flex h-0 w-max overflow-hidden'
			>
				<Tabs value={false} sx={{ minHeight: 40 }}>
					{tabs.map(tab => (
						<Tab
							key={tab.id}
							data-tab={tab.id}
							label={tab.name}
							tabIndex={-1}
							sx={tabSx}
						/>
					))}
				</Tabs>
				<Button
					ref={menuButtonRef}
					size='small'
					tabIndex={-1}
					endIcon={<ExpandMoreIcon />}
					sx={{ textTransform: 'none' }}
				>
					More ({tabs.length})
				</Button>
			</div>
			<Tabs
				value={visible.some(tab => tab.id === active) ? active : false}
				onChange={(_, id: string) => show(id)}
				sx={{ minHeight: 40, minWidth: 0 }}
			>
				{visible.map(tab => (
					<Tab
						key={tab.id}
						value={tab.id}
						label={tab.name}
						title={tab.description ?? undefined}
						sx={tabSx}
					/>
				))}
			</Tabs>
			{hidden.length > 0 && (
				<>
					<Button
						size='small'
						onClick={event => setMenuAnchor(event.currentTarget)}
						endIcon={<ExpandMoreIcon />}
						aria-haspopup='menu'
						aria-expanded={!!menuAnchor}
						sx={{ flexShrink: 0, textTransform: 'none' }}
					>
						More ({hidden.length})
					</Button>
					<Menu
						anchorEl={menuAnchor}
						open={!!menuAnchor}
						onClose={() => setMenuAnchor(null)}
					>
						{hidden.map(tab => (
							<MenuItem
								key={tab.id}
								onClick={() => show(tab.id)}
								title={tab.description ?? undefined}
							>
								{tab.name}
							</MenuItem>
						))}
					</Menu>
				</>
			)}
		</div>
	)
}

export default ViewerTabs
