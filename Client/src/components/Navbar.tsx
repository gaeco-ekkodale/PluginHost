// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useEffect, useState } from 'react'
import { Box, ButtonBase, Popover } from '@mui/material'
import { Link, useLocation } from 'react-router-dom'
import AppsIcon from '@mui/icons-material/Apps'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { PluginMenuGroupDto } from '../api'
import Logo from '../assets/gaeco_logo_horizontal_white.svg'
import AccountMenu from './AccountMenu'
import PluginMenuContent from './AppMenu/PluginMenuContent'
import PanelClickAway from './PanelClickAway'
import { rememberApp } from './AppMenu/recentApps'
import { useAccount } from '../auth/account'
import { pluginAt } from '../pages/useDocumentTitle'

interface NavbarProps {
	menuGroups: PluginMenuGroupDto[]
	hasLoaded: boolean
	loadFailed: boolean
	onLayoutSaved: () => void
	onReload: () => void
}

/** The height of the bar; the menu and its shade start below it. */
const BAR_HEIGHT = 64

/**
 * The bar of the shell: the logo on the left - the room beside it is kept for choosing a tenant
 * later - and on the right the app menu, named after the app shown, and the account.
 */
const Navbar = ({ menuGroups, hasLoaded, loadFailed, onLayoutSaved, onReload }: NavbarProps) => {
	const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
	const currentPath = useLocation().pathname
	const { isAdmin } = useAccount()
	const shown = pluginAt(
		currentPath,
		menuGroups.flatMap(group => group.plugins ?? []),
	)

	// "Last used" in the app menu: which app was opened, never where in it.
	const shownId = shown?.id
	useEffect(() => {
		if (shownId) rememberApp(shownId)
	}, [shownId])

	const close = () => setAnchorEl(null)
	const isSelected = (pluginRoute: string) => currentPath.startsWith(pluginRoute)
	const open = Boolean(anchorEl)

	return (
		<nav
			className='bg-primary sticky top-0 z-[1101] flex w-full flex-none items-center gap-2.5 pr-3 pl-4 text-white'
			style={{ height: BAR_HEIGHT }}
			role='navigation'
		>
			<Link to='/' className='flex items-center' aria-label='Start'>
				<img src={Logo} alt='gaeco' className='h-10 w-auto' />
			</Link>
			<span className='flex-1' />
			<ButtonBase
				onClick={event => setAnchorEl(open ? null : event.currentTarget)}
				aria-label={`Apps, ${shown?.name ?? 'Start'} shown`}
				aria-haspopup='dialog'
				aria-expanded={open ? 'true' : undefined}
				sx={{
					height: 36,
					gap: 1,
					px: 1.25,
					borderRadius: '8px',
					bgcolor: open ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)',
					color: '#FFFFFF',
					fontSize: 14,
					fontWeight: 600,
					'&:hover': { bgcolor: 'rgba(255,255,255,0.2)' },
					'&.Mui-focusVisible': { outline: '2px solid rgba(255,255,255,0.7)' },
				}}
			>
				<AppsIcon sx={{ fontSize: 18 }} />
				<Box component='span' sx={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
					{shown?.name ?? 'Start'}
				</Box>
				<ExpandMoreIcon
					sx={{ fontSize: 18, transition: 'transform 0.15s', transform: open ? 'rotate(180deg)' : 'none' }}
				/>
			</ButtonBase>
			<Popover
				open={open}
				anchorEl={anchorEl}
				onClose={close}
				anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
				transformOrigin={{ vertical: 'top', horizontal: 'right' }}
				// The layer of the menu lets pointers through to the bar above the backdrop: a pointer
				// down there closes the menu and still does what it does, and the app button toggles it.
				sx={{ pointerEvents: 'none' }}
				slotProps={{
					backdrop: {
						invisible: false,
						sx: { top: BAR_HEIGHT, bgcolor: 'rgba(14,27,51,0.28)', pointerEvents: 'auto' },
					},
					paper: {
						role: 'dialog',
						'aria-label': 'Apps',
						sx: {
							mt: 2,
							width: 760,
							maxWidth: 'calc(100vw - 24px)',
							// The menu shrinks to the window, so that its bar of actions stays in reach.
							maxHeight: `calc(100vh - ${BAR_HEIGHT + 32}px)`,
							display: 'flex',
							flexDirection: 'column',
							borderRadius: '14px',
							boxShadow: '0 18px 48px rgba(14,27,51,0.28)',
							overflow: 'hidden',
							pointerEvents: 'auto',
						},
					},
				}}
			>
				<PanelClickAway anchor={anchorEl} onClose={close}>
					<Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
						<PluginMenuContent
							menuGroups={menuGroups}
							hasLoaded={hasLoaded}
							loadFailed={loadFailed}
							isOpen={open}
							isAdmin={isAdmin}
							onClose={close}
							onLayoutSaved={onLayoutSaved}
							onReload={onReload}
							isSelected={isSelected}
						/>
					</Box>
				</PanelClickAway>
			</Popover>
			<AccountMenu />
		</nav>
	)
}

export default Navbar
