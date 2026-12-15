// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type React from 'react'
import { SnackbarContextType } from './snackbar'

/** What is selected, shared by the app and the viewers. */
export type Selection = {
	nodeId: string
	classification?: string
	useCaseId?: string
}

/** A file to show; an app passes a file it owns as a `blob:` URL. */
export type FileRef = {
	url: string
	/** e.g. `pdf`; otherwise taken from the MIME type or the file extension. */
	format?: string
	mimeType?: string
	title?: string
}

export type SelectOptions = {
	/** Opens the viewer bar next to the app. */
	showViewers?: boolean
	/** The viewer to show in the bar, by its plugin id `<client id>/<module>`. */
	viewer?: string
}

/** A viewer the host can show, for an app that marks what has something to show. */
export type ViewerInfo = {
	/** Plugin id `<client id>/<module>`. */
	id: string
	title: string
	/** Classification IRIs; a trailing `*` matches a prefix. */
	classifications: string[]
	formats: string[]
	/** When a node has something for the viewer: nodes at the other end of `relation`. */
	indicator?: { direction: 'incoming' | 'outgoing'; relation: string }
}

/** The props the host passes to every app and viewer. */
export type PluginProps = {
	showSnackbar?: SnackbarContextType
	/** What is selected, shared by the app and the viewers. */
	selection: Selection | null
	/** Changes the selection; `showViewers` opens the viewer bar. */
	select: (selection: Selection | null, options?: SelectOptions) => void
	/** Shows a file in the viewer for its format (PDF, IFC …). */
	FileViewer: React.ComponentType<{ file: FileRef }>
	/**
	 * Opens the viewer bar on a tab with the file in the viewer for its format, titled
	 * `file.title`, next to the viewers of the selection. The bar has one file tab: the next
	 * file replaces it, null removes it. The user may close the tab; another app starts
	 * without it. The caller keeps owning the URL: it revokes a `blob:` URL only after
	 * replacing or removing it here, and the host never shows a replaced file again.
	 */
	showFile?: (file: FileRef | null) => void
	/** The viewers the user may open. */
	viewers?: ViewerInfo[]
}

/** A format viewer also gets the file. */
export type ViewerProps = PluginProps & { file?: FileRef }
