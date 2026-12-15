// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, Button, InputBase, Tooltip, Typography } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import TuneIcon from '@mui/icons-material/Tune'
import type { DraftGroup, DraftPlugin } from './types'
import { RECENT_COUNT, readRecentApps } from './recentApps'
import { AppTileBody, AppTip, UNAVAILABLE_TEXT } from './appTiles'
import { MUTED, TILE, footerSx, groupColumnSx, groupGridSx, groupLabelSx, headerSx, tileSx } from './appTileStyles'

interface AppListProps {
	groups: DraftGroup[]
	isSelected: (route: string) => boolean
	/** The apps that cannot be opened right now, by id. */
	unavailable: ReadonlySet<string>
	onOpen: () => void
	/** Offered when the list may be arranged. */
	onArrange?: () => void
}

const matches = (plugin: DraftPlugin, wanted: string) =>
	`${plugin.name} ${plugin.description ?? ''}`.toLocaleLowerCase().includes(wanted)

/**
 * The apps in their groups, two columns wide, with a search on top and the apps opened last in this
 * browser. The arrow keys move through what is shown, Enter opens it. Only what the catalog says:
 * name, description and group; the description is in the tooltip of an app.
 */
const AppList = ({ groups, isSelected, unavailable, onOpen, onArrange }: AppListProps) => {
	const navigate = useNavigate()
	const [search, setSearch] = useState('')
	/** The app the keys are on; none until a key is pressed or a search typed. */
	const [cursor, setCursor] = useState<number | null>(null)
	/** The keys moved the cursor: its app shows its tooltip, as if it had the focus. */
	const [stepped, setStepped] = useState(false)
	const wanted = search.trim().toLocaleLowerCase()

	const shownGroups = useMemo(
		() =>
			groups
				.map(group => ({ ...group, plugins: group.plugins.filter(plugin => !wanted || matches(plugin, wanted)) }))
				.filter(group => group.plugins.length > 0),
		[groups, wanted],
	)
	const shown = shownGroups.flatMap(group => group.plugins)
	const recent = useMemo(() => {
		const byId = new Map(groups.flatMap(group => group.plugins).map(plugin => [plugin.id, plugin]))
		return readRecentApps()
			.map(id => byId.get(id))
			.filter((plugin): plugin is DraftPlugin => !!plugin)
			.slice(0, RECENT_COUNT)
	}, [groups])

	const at = cursor === null ? null : Math.min(cursor, Math.max(0, shown.length - 1))

	const open = (plugin: DraftPlugin) => {
		if (unavailable.has(plugin.id)) return
		onOpen()
		navigate(plugin.route)
	}

	/** Follows the link of an app, unless it cannot be opened. */
	const onLinkClick = (plugin: DraftPlugin) => (event: React.MouseEvent) => {
		if (unavailable.has(plugin.id)) event.preventDefault()
		else onOpen()
	}

	const onKeyDown = (event: React.KeyboardEvent) => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault()
			if (shown.length === 0) return
			const step = event.key === 'ArrowDown' ? 1 : -1
			setStepped(true)
			setCursor(at === null ? (step > 0 ? 0 : shown.length - 1) : (at + step + shown.length) % shown.length)
		} else if (event.key === 'Enter' && at !== null && shown[at]) {
			event.preventDefault()
			open(shown[at])
		}
	}

	return (
		<Box onKeyDown={onKeyDown} sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
			<Box sx={headerSx}>
				<Box
					sx={{
						height: 40,
						display: 'flex',
						alignItems: 'center',
						gap: 1,
						px: 1.5,
						border: '1px solid #D5DAE3',
						borderRadius: '8px',
						'&:focus-within': { borderColor: 'primary.main', boxShadow: theme => `0 0 0 1px ${theme.palette.primary.main}` },
					}}
				>
					<SearchIcon sx={{ fontSize: 18, color: MUTED }} />
					<InputBase
						autoFocus
						fullWidth
						placeholder='Find an app'
						value={search}
						onChange={event => {
							setSearch(event.target.value)
							setStepped(false)
							setCursor(event.target.value.trim() ? 0 : null)
						}}
						inputProps={{ 'aria-label': 'Find an app' }}
						sx={{ fontSize: 14 }}
					/>
				</Box>
			</Box>

			{!wanted && recent.length > 0 && (
				<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, pt: 1.5, pb: 0.5, flexWrap: 'wrap' }}>
					<Typography sx={{ fontSize: 12, fontWeight: 600, color: MUTED, width: 120 }}>Last used</Typography>
					{recent.map(plugin => {
						const off = unavailable.has(plugin.id)
						return (
							<Tooltip key={plugin.id} title={off ? UNAVAILABLE_TEXT : ''} describeChild>
								<Box
									component={Link}
									to={plugin.route}
									onClick={onLinkClick(plugin)}
									aria-disabled={off || undefined}
									sx={{
										height: 30,
										minWidth: 0,
										maxWidth: '100%',
										display: 'flex',
										alignItems: 'center',
										px: 1.5,
										borderRadius: '15px',
										bgcolor: TILE,
										color: '#0E1B33',
										fontSize: 12.5,
										fontWeight: 600,
										textDecoration: 'none',
										cursor: off ? 'default' : 'pointer',
										'&:hover': { bgcolor: '#E2E7EF' },
									}}
								>
									<Box
										component='span'
										sx={{
											overflow: 'hidden',
											textOverflow: 'ellipsis',
											whiteSpace: 'nowrap',
											opacity: off ? 0.45 : 1,
										}}
									>
										{plugin.name}
									</Box>
								</Box>
							</Tooltip>
						)
					})}
				</Box>
			)}

			{shown.length === 0 ? (
				<Typography sx={{ px: 2, py: 3, fontSize: 14, color: MUTED }}>No app matches {search.trim()}.</Typography>
			) : (
				<Box sx={groupGridSx}>
					{shownGroups.map(group => (
						<Box key={group.groupId} sx={groupColumnSx}>
							<Typography sx={groupLabelSx}>
								{group.name}
							</Typography>
							{group.plugins.map(plugin => {
								const active = isSelected(plugin.route)
								const cursorHere = at !== null && shown[at]?.id === plugin.id
								const off = unavailable.has(plugin.id)
								return (
									<AppTip key={plugin.id} plugin={plugin} unavailable={off} shown={cursorHere && stepped}>
										<Box
											component={Link}
											to={plugin.route}
											onClick={onLinkClick(plugin)}
											aria-current={active ? 'page' : undefined}
											aria-disabled={off || undefined}
											sx={theme => tileSx(theme, { active, marked: cursorHere, unavailable: off })}
										>
											<AppTileBody plugin={plugin} active={active} unavailable={off} />
										</Box>
									</AppTip>
								)
							})}
						</Box>
					))}
				</Box>
			)}

			<Box sx={footerSx}>
				<span>↑↓ to move · Enter to open · Esc to close</span>
				<Box sx={{ flex: 1 }} />
				{onArrange && (
					<Button size='small' startIcon={<TuneIcon fontSize='small' />} onClick={onArrange}>
						Arrange apps
					</Button>
				)}
			</Box>
		</Box>
	)
}

export default AppList
