// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { notify } from '../features/progress/progressBoard'

export type SnackbarOptions = {
	/** A button in the notice; clicking it runs `onAction` and closes the notice. */
	actionLabel?: string
	onAction?: () => void
	/** How long the notice stays, in ms. */
	autoHideDuration?: number
	/** Keeps the notice until it is closed. */
	persist?: boolean
}

/**
 * Shows a message as a notice in the progress snackbar of the shell. Success and info close after
 * 4 s, a warning after 8 s, an error stays until it is closed.
 */
export type SnackbarContextType = (
	message: string,
	severity?: 'info' | 'success' | 'warning' | 'error',
	options?: SnackbarOptions
) => void

/** The `showSnackbar` the shell passes to the apps in `PluginProps`. */
export const showSnackbar: SnackbarContextType = (
	message,
	severity = 'info',
	options
) =>
	void notify({
		severity,
		title: message,
		action:
			options?.actionLabel && options.onAction
				? { label: options.actionLabel, onClick: options.onAction }
				: undefined,
		closeAfterMs: options?.persist ? Infinity : options?.autoHideDuration,
	})

/** The module federation export `plugin-host/useSnackbar`. */
export const useSnackbar = () => showSnackbar
