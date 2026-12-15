// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shownTabs, usedNow } from './tabRanking.ts'

const tabs = ['a', 'b', 'c', 'd', 'e']
const widths = new Map(tabs.map(id => [id, 100]))

test('all tabs are shown when they fit', () => {
	assert.deepEqual([...shownTabs(tabs, 'e', [], widths, 500, 80)], tabs)
})

test('the active and the most recently used tabs are shown next to the menu', () => {
	const shown = shownTabs(tabs, 'e', ['c', 'a'], widths, 400, 80)

	assert.deepEqual([...shown], ['e', 'c', 'a'])
})

test('the others follow in their order', () => {
	assert.deepEqual(
		[...shownTabs(tabs, undefined, ['d'], widths, 400, 80)],
		['d', 'a', 'b']
	)
})

test('the active tab is shown even when nothing else fits', () => {
	assert.deepEqual([...shownTabs(tabs, 'c', [], widths, 50, 80)], ['c'])
})

test('using a shown tab keeps the same tabs shown', () => {
	const before = shownTabs(tabs, 'e', ['e', 'c', 'a'], widths, 400, 80)
	const after = shownTabs(
		tabs,
		'a',
		usedNow(['e', 'c', 'a'], 'a'),
		widths,
		400,
		80
	)

	assert.deepEqual(new Set(after), new Set(before))
})

test('recent use moves an id to the front and keeps the list short', () => {
	assert.deepEqual(usedNow(['a', 'b', 'c'], 'c', 2), ['c', 'a'])
})
