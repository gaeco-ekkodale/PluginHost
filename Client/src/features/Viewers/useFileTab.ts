// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useCallback, useReducer, useState } from 'react'
import type { FileRef } from '../../context/PluginProps'
import { fileTabAfter } from './fileTab'

/**
 * The file tab of the viewer bar. It lives in the page only, never in the URL: a `blob:` URL is
 * valid in this page alone. Another app (`app` changes) starts without it, as the file belongs to
 * the app that showed it.
 */
export const useFileTab = (app: string) => {
	const [fileTab, dispatch] = useReducer(fileTabAfter, null)

	// Adjusted during render, as useSelection does.
	const [seenApp, setSeenApp] = useState(app)
	if (app !== seenApp) {
		setSeenApp(app)
		if (fileTab) dispatch({ type: 'close' })
	}

	/** The prop `showFile` of the apps. */
	const showFile = useCallback(
		(file: FileRef | null) => dispatch({ type: 'open', file }),
		[]
	)

	return { fileTab, dispatchFileTab: dispatch, showFile }
}
