// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

/** The ids most recently used first, with `id` moved to the front; at most `limit` of them. */
export const usedNow = (recent: readonly string[], id: string, limit = 50) =>
	[id, ...recent.filter(entry => entry !== id)].slice(0, limit)

/**
 * The tabs shown in the bar, the rest going to the overflow menu: the active one, then the most
 * recently used ones, then the others in their order, as long as they fit next to the menu. All
 * of them when all fit; the active one always.
 *
 * @param tabs The tab ids in their order.
 * @param widths The width of each tab.
 * @param available The width for the tabs.
 * @param menuWidth The width of the overflow menu's button.
 */
export const shownTabs = (
	tabs: readonly string[],
	active: string | undefined,
	recent: readonly string[],
	widths: ReadonlyMap<string, number>,
	available: number,
	menuWidth: number
): Set<string> => {
	const widthOf = (id: string) => widths.get(id) ?? 0
	if (tabs.reduce((sum, id) => sum + widthOf(id), 0) <= available)
		return new Set(tabs)

	const ranked = [
		...new Set([
			...(active && tabs.includes(active) ? [active] : []),
			...recent.filter(id => tabs.includes(id)),
			...tabs,
		]),
	]
	const shown = new Set<string>()
	let used = menuWidth
	for (const id of ranked) {
		if (shown.size > 0 && used + widthOf(id) > available) break
		shown.add(id)
		used += widthOf(id)
	}
	return shown
}
