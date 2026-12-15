// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type { FileRef } from '../../context/PluginProps'

/** The file tab of the viewer bar: the one file an app shows there, null without one. */
export type FileTab = {
	file: FileRef
	/** The tab is the one shown, rather than a viewer of the selection. */
	active: boolean
} | null

export type FileTabAction =
	/** An app shows a file (`showFile`), or removes it with null. */
	| { type: 'open'; file: FileRef | null }
	/** The user picks the file tab. */
	| { type: 'show' }
	/** A viewer of the selection is shown instead. */
	| { type: 'hide' }
	/** The user closes the tab or the bar, or another app opens. */
	| { type: 'close' }

/** A file replaces the one before, so a URL the app has revoked since is never shown again. */
export const fileTabAfter = (tab: FileTab, action: FileTabAction): FileTab => {
	switch (action.type) {
		case 'open':
			return action.file ? { file: action.file, active: true } : null
		case 'show':
			return tab && !tab.active ? { ...tab, active: true } : tab
		case 'hide':
			return tab?.active ? { ...tab, active: false } : tab
		case 'close':
			return null
	}
}

/** The file is shown when its tab is active or the bar is open for nothing else. */
export const isFileShown = (tab: FileTab, viewersOpen: boolean) =>
	!!tab && (tab.active || !viewersOpen)
