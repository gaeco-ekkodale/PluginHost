// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type { SxProps, Theme } from '@mui/material'

/**
 * What the app list and its arranging share, so that arranging shows the menu exactly as it will
 * look: the two columns of groups, their labels and the tiles of the apps.
 */

export const MUTED = '#5B6576'
export const TILE = '#EEF1F6'

/**
 * The groups, two columns wide. The columns split the width of the menu, whatever the apps are
 * called, so that a tile never widens it.
 */
export const groupGridSx: SxProps<Theme> = {
	display: 'grid',
	gridTemplateColumns: {
		xs: 'minmax(0, 1fr)',
		sm: 'repeat(2, minmax(0, 1fr))',
	},
	columnGap: 2.25,
	rowGap: 0.75,
	px: 2,
	pt: 1,
	pb: 1.5,
	// The only scroll area of the menu: it takes the height the search and the bar of actions leave.
	flex: '1 1 auto',
	minHeight: 0,
	overflowY: 'auto',
	alignContent: 'start',
}

/** One group: its label, then its apps. */
export const groupColumnSx: SxProps<Theme> = {
	display: 'flex',
	flexDirection: 'column',
	gap: 0.25,
	minWidth: 0,
	pt: 1,
}

/** The label of a group. */
export const groupLabelSx: SxProps<Theme> = {
	fontSize: 12,
	fontWeight: 700,
	color: MUTED,
	letterSpacing: 0.3,
	textTransform: 'uppercase',
	overflowWrap: 'anywhere',
	px: 1,
	pb: 0.5,
}

/** The row of an app; one that cannot be opened does not invite a click. */
export const tileSx = (
	theme: Theme,
	{
		active,
		marked,
		unavailable,
	}: { active: boolean; marked?: boolean; unavailable?: boolean }
) => ({
	display: 'flex',
	alignItems: 'center',
	gap: 1.5,
	minWidth: 0,
	p: 1,
	borderRadius: '10px',
	color: '#0E1B33',
	textDecoration: 'none',
	bgcolor: active ? '#EEF0FB' : marked ? '#F5F7FA' : 'transparent',
	boxShadow: active ? `inset 3px 0 0 ${theme.palette.primary.main}` : 'none',
	outline: marked && !active ? '1px solid #D5DAE3' : 'none',
	cursor: unavailable ? 'default' : 'pointer',
	'&:hover': { bgcolor: active ? '#EEF0FB' : '#F5F7FA' },
	'&:focus-visible': {
		outline: `2px solid ${theme.palette.primary.main}`,
		outlineOffset: -2,
	},
})

/** The bar under the list, for hints and actions. */
export const footerSx: SxProps<Theme> = {
	display: 'flex',
	flexWrap: 'wrap',
	alignItems: 'center',
	gap: 1.5,
	px: 2,
	py: 1,
	bgcolor: '#FAFBFC',
	borderTop: '1px solid #EEF1F6',
	fontSize: 12,
	color: MUTED,
}

/** The bar above the list, where the search is. */
export const headerSx: SxProps<Theme> = {
	px: 2,
	py: 1.75,
	borderBottom: '1px solid #EEF1F6',
}
