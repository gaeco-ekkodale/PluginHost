// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { createTheme, darken } from '@mui/material'

/** A colour of the platform, as set on the root in index.css for the shell and every module. */
const platformColour = (name: string, fallback: string) =>
	getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

/** The neutral border of outlined controls, and its hover, as in the modules. */
const BORDER = '#D5DAE3'
const BORDER_HOVER = '#9AA3B2'
const HOVER_FILL = '#F8F9FB'

/**
 * The theme of the shell: the platform colours, and buttons as the modules draw them - flat,
 * in sentence case, semibold, rounded by 8 px; outlined ones neutral.
 */
export const createShellTheme = () => {
	const primary = platformColour('--app-color-primary', '#0d0599')
	return createTheme({
		palette: {
			primary: { main: primary },
			secondary: { main: platformColour('--app-color-secondary', '#98cdfa') },
			background: { default: platformColour('--app-color-light', '#f5f7f9') },
		},
		typography: {
			fontFamily: ['Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'].join(','),
		},
		components: {
			MuiButton: {
				defaultProps: { disableElevation: true },
				styleOverrides: {
					root: { textTransform: 'none', fontWeight: 600, borderRadius: 8 },
					sizeMedium: { minHeight: 36 },
					contained: ({ ownerState }) =>
						ownerState.color === 'primary'
							? { '&:hover': { backgroundColor: darken(primary, 0.2) } }
							: {},
					outlined: ({ ownerState }) =>
						ownerState.color === 'error'
							? {}
							: {
									color: 'rgba(0, 0, 0, 0.87)',
									borderColor: BORDER,
									'&:hover': { borderColor: BORDER_HOVER, backgroundColor: HOVER_FILL },
								},
				},
			},
			MuiToggleButton: {
				styleOverrides: { root: { textTransform: 'none' } },
			},
			MuiTooltip: {
				styleOverrides: { tooltip: { fontSize: 12 } },
			},
		},
	})
}
