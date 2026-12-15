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
import type { ReactElement } from 'react'
import { Box, Tooltip, Typography } from '@mui/material'
import type { DraftPlugin } from './types'
import { initialsOf } from './recentApps'
import { TILE } from './appTileStyles'

/** Marks the name on a tile, so that its tooltip can tell whether the tile cuts it. */
const NAME_CLASS = 'app-name'

/** What the tooltip of an app says when it cannot be opened. */
export const UNAVAILABLE_TEXT = 'Currently not available'

/** How an app that cannot be opened is shown: faded, its icon without colour. */
const unavailableSx = { opacity: 0.45, filter: 'grayscale(1)' }

/**
 * The icon of an app from the catalog on its tile; its initials while it has none or the icon does
 * not load.
 */
export const AppIcon = ({
	plugin,
	active,
	unavailable = false,
}: {
	plugin: DraftPlugin
	active: boolean
	unavailable?: boolean
}) => {
	const [broken, setBroken] = useState(false)
	const icon = plugin.iconUrl && !broken
	return (
		<Box
			aria-hidden
			sx={{
				width: 44,
				height: 44,
				flex: 'none',
				borderRadius: '11px',
				display: 'grid',
				placeItems: 'center',
				overflow: 'hidden',
				fontSize: 15,
				fontWeight: 700,
				bgcolor: icon
					? active
						? '#FFFFFF'
						: TILE
					: active
						? 'primary.main'
						: TILE,
				color: active ? '#FFFFFF' : 'primary.main',
				outline:
					icon && active
						? theme => `2px solid ${theme.palette.primary.main}`
						: 'none',
				...(unavailable && unavailableSx),
			}}
		>
			{icon ? (
				<Box
					component='img'
					src={plugin.iconUrl}
					alt=''
					draggable={false}
					onError={() => setBroken(true)}
					sx={{ width: 32, height: 32, objectFit: 'contain' }}
				/>
			) : (
				initialsOf(plugin.name)
			)}
		</Box>
	)
}

/** Icon and name of an app, as its tile shows them; the name takes two lines at most. */
export const AppTileBody = ({
	plugin,
	active,
	unavailable = false,
}: {
	plugin: DraftPlugin
	active: boolean
	unavailable?: boolean
}) => (
	<>
		<AppIcon plugin={plugin} active={active} unavailable={unavailable} />
		<Typography
			className={NAME_CLASS}
			sx={{
				minWidth: 0,
				flex: 1,
				fontSize: 14,
				fontWeight: 600,
				lineHeight: 1.3,
				display: '-webkit-box',
				WebkitBoxOrient: 'vertical',
				WebkitLineClamp: 2,
				overflow: 'hidden',
				overflowWrap: 'anywhere',
				...(unavailable && { opacity: 0.55 }),
			}}
		>
			{plugin.name}
		</Typography>
	</>
)

/**
 * The tooltip of an app tile, on hover and on keyboard focus: the full name when the tile cuts
 * it, the description, and whether the app can be opened.
 */
export const AppTip = ({
	plugin,
	unavailable,
	shown = false,
	hidden = false,
	children,
}: {
	plugin: DraftPlugin
	unavailable: boolean
	/** Open without hover or focus: the app the arrow keys are on. */
	shown?: boolean
	/** Kept closed, while an app is dragged. */
	hidden?: boolean
	children: ReactElement
}) => {
	const tileRef = useRef<HTMLElement>(null)
	const [open, setOpen] = useState(false)
	const [nameCut, setNameCut] = useState(false)

	useEffect(() => {
		const name = tileRef.current?.querySelector<HTMLElement>(
			`.${NAME_CLASS}`
		)
		if (!name) return
		const observer = new ResizeObserver(() =>
			setNameCut(name.scrollHeight > name.clientHeight)
		)
		observer.observe(name)
		return () => observer.disconnect()
	}, [plugin.name])

	const lines = [
		nameCut && { key: 'name', text: plugin.name, strong: true },
		plugin.description && { key: 'description', text: plugin.description },
		unavailable && {
			key: 'unavailable',
			text: UNAVAILABLE_TEXT,
			strong: true,
		},
	].filter(line => !!line)

	return (
		<Tooltip
			ref={tileRef}
			title={
				hidden || lines.length === 0
					? ''
					: lines.map(line => (
							<Box
								key={line.key}
								sx={{ fontWeight: line.strong ? 600 : 400 }}
							>
								{line.text}
							</Box>
						))
			}
			open={!hidden && (open || shown)}
			onOpen={() => setOpen(true)}
			onClose={() => setOpen(false)}
			placement='bottom-start'
			enterDelay={300}
			enterNextDelay={150}
			// The pointer goes through to the tile under the tooltip.
			disableInteractive
			describeChild
		>
			{children}
		</Tooltip>
	)
}
