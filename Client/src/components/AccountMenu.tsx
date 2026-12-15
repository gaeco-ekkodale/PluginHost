// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import React from 'react'
import {
	Avatar,
	Box,
	Chip,
	Divider,
	IconButton,
	ListItemIcon,
	MenuItem,
	MenuList,
	Popover,
	Tooltip,
	Typography,
} from '@mui/material'
import Fade from '@mui/material/Fade'
import LogoutIcon from '@mui/icons-material/Logout'
import { signOut } from '../auth/authSession'
import { groupLabel, useAccount, useAppRoles } from '../auth/account'
import PanelClickAway from './PanelClickAway'

const AVATAR_SX = {
	bgcolor: 'var(--app-color-secondary)',
	color: 'var(--app-color-primary)',
	fontWeight: 600,
}

const ROLE_CHIP_SX = {
	height: 18,
	fontSize: 11,
	'& .MuiChip-label': { px: 0.75 },
}

/** A client as people read it: its ID without the `app-` prefix; the full ID is in the tooltip. */
const clientLabel = (clientId: string) => clientId.replace(/^app-/, '')

/** The user's client roles in the open app, else in the PluginHost: one line per client, its roles beside it. */
function AppRolesSection() {
	const { name, clients } = useAppRoles()

	return (
		<Box sx={{ px: 2, pb: 1.5 }}>
			<Tooltip title={name} placement='left'>
				<Typography
					variant='caption'
					color='text.secondary'
					noWrap
					component='p'
				>
					Your app roles
				</Typography>
			</Tooltip>
			{clients.length > 0 ? (
				<Box
					sx={{
						display: 'grid',
						gridTemplateColumns: 'minmax(0, 88px) 1fr',
						columnGap: 1,
						rowGap: 0.5,
						alignItems: 'start',
						maxHeight: 240,
						overflowY: 'auto',
						mt: 0.75,
					}}
				>
					{clients.map(client => (
						<React.Fragment key={client.clientId}>
							<Tooltip title={client.clientId} placement='left'>
								<Typography
									variant='body2'
									noWrap
									sx={{ fontSize: 13, lineHeight: '18px' }}
								>
									{clientLabel(client.clientId)}
								</Typography>
							</Tooltip>
							<Box
								sx={{
									display: 'flex',
									flexWrap: 'wrap',
									gap: 0.5,
								}}
							>
								{client.roles.map(role => (
									<Chip
										key={role}
										size='small'
										label={role}
										sx={ROLE_CHIP_SX}
									/>
								))}
							</Box>
						</React.Fragment>
					))}
				</Box>
			) : (
				<Typography
					variant='body2'
					color='text.secondary'
					sx={{ mt: 0.5 }}
				>
					None
				</Typography>
			)}
		</Box>
	)
}

/**
 * Who is signed in, in which groups, and with which client roles in the open app.
 */
export default function AccountMenu() {
	const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null)
	const account = useAccount()
	const close = () => setAnchorEl(null)

	return (
		<div>
			<Tooltip title={account.name || 'Account'}>
				<IconButton
					onClick={event =>
						setAnchorEl(anchorEl ? null : event.currentTarget)
					}
					aria-label='Account'
					aria-haspopup='menu'
					aria-expanded={anchorEl ? 'true' : undefined}
				>
					<Avatar
						sx={{
							...AVATAR_SX,
							width: 36,
							height: 36,
							fontSize: 15,
						}}
					>
						{account.initials}
					</Avatar>
				</IconButton>
			</Tooltip>

			<Popover
				anchorEl={anchorEl}
				open={Boolean(anchorEl)}
				onClose={close}
				slots={{ transition: Fade }}
				anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
				transformOrigin={{ vertical: 'top', horizontal: 'right' }}
				// Without a backdrop, pointers go through to the bar and the page: a pointer down there
				// closes the menu and still does what it does, and the avatar toggles it.
				hideBackdrop
				sx={{ pointerEvents: 'none' }}
				slotProps={{
					paper: {
						sx: { width: 300, mt: 0.5, pointerEvents: 'auto' },
					},
				}}
			>
				<PanelClickAway anchor={anchorEl} onClose={close}>
					<Box sx={{ py: 1 }}>
						<Box
							sx={{
								display: 'flex',
								alignItems: 'center',
								gap: 1.5,
								px: 2,
								pt: 1,
								pb: 1.5,
							}}
						>
							<Avatar
								sx={{ ...AVATAR_SX, width: 40, height: 40 }}
							>
								{account.initials}
							</Avatar>
							<Box sx={{ minWidth: 0 }}>
								<Typography sx={{ fontWeight: 600 }} noWrap>
									{account.name}
								</Typography>
								{account.email && (
									<Typography
										variant='body2'
										color='text.secondary'
										noWrap
									>
										{account.email}
									</Typography>
								)}
							</Box>
						</Box>

						<Box sx={{ px: 2, pb: 1.5 }}>
							<Typography
								variant='caption'
								color='text.secondary'
							>
								Your groups
							</Typography>
							<Box
								sx={{
									display: 'flex',
									flexWrap: 'wrap',
									gap: 0.75,
									mt: 0.5,
								}}
							>
								{account.groups.length > 0 ? (
									account.groups.map(group => (
										<Chip
											key={group}
											size='small'
											label={groupLabel(group)}
										/>
									))
								) : (
									<Typography
										variant='body2'
										color='text.secondary'
									>
										None
									</Typography>
								)}
							</Box>
						</Box>

						<AppRolesSection />

						<Divider />
						<MenuList sx={{ pb: 0 }}>
							<MenuItem
								onClick={() => {
									// Shared sign-out: clears local state first and falls back to a local reset if
									// Keycloak is unreachable.
									void signOut()
								}}
							>
								<ListItemIcon>
									<LogoutIcon fontSize='small' />
								</ListItemIcon>
								Sign out
							</MenuItem>
						</MenuList>
					</Box>
				</PanelClickAway>
			</Popover>
		</div>
	)
}
