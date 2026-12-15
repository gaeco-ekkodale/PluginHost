// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useQueries } from '@tanstack/react-query'
import { isRemoteReachable } from '../pluginLoading'
import type { DraftPlugin } from './types'

/** How long a result holds before the open menu checks again. */
const CHECK_TTL_MS = 60_000
/** How long an app has to answer before it counts as unavailable. */
const CHECK_TIMEOUT_MS = 4_000

/**
 * The apps that cannot be opened right now: their remote does not answer. All are checked at once
 * while the menu is open, at most once a minute; until an answer is in, an app counts as available.
 */
export const useUnavailableApps = (
	plugins: DraftPlugin[],
	enabled: boolean
): ReadonlySet<string> =>
	useQueries({
		queries: plugins.map(plugin => ({
			queryKey: ['pluginhost-app-reachable', plugin.id],
			queryFn: () => isRemoteReachable(plugin.url, CHECK_TIMEOUT_MS),
			enabled: enabled && !!plugin.url,
			staleTime: CHECK_TTL_MS,
			retry: false,
			refetchOnWindowFocus: false,
		})),
		combine: results =>
			new Set(
				plugins
					.filter((_, index) => results[index]?.data === false)
					.map(plugin => plugin.id)
			),
	})
