// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useEffect } from 'react'
import { GetPluginDto } from '../api'

const PLATFORM = 'gaeco'

/** The module shown at `path`: the one of the longest route it lies under. */
export const pluginAt = (path: string, plugins: readonly GetPluginDto[] | undefined) =>
	plugins
		?.filter(plugin => plugin.route && (path === plugin.route || path.startsWith(`${plugin.route.replace(/\/$/, '')}/`)))
		.sort((a, b) => (b.route?.length ?? 0) - (a.route?.length ?? 0))[0]

/**
 * Names the browser tab after the module shown, by its name in the catalog - "Instances · gaeco" -
 * so that tabs of the platform can be told apart. The start page and the time before the catalog
 * is known are "gaeco", a path no module serves "Not found · gaeco".
 */
export const useDocumentTitle = (
	path: string,
	plugins: readonly GetPluginDto[] | undefined,
	hasLoaded: boolean,
) => {
	const shown = pluginAt(path, plugins)
	const title =
		!hasLoaded || path === '/'
			? PLATFORM
			: shown
				? `${shown.name} · ${PLATFORM}`
				: `Not found · ${PLATFORM}`

	useEffect(() => {
		document.title = title
	}, [title])
}
