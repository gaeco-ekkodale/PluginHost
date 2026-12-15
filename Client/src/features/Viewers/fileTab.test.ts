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
import { fileTabAfter, isFileShown } from './fileTab.ts'

const first = { url: 'blob:first', format: 'pdf', title: 'First.pdf' }
const second = { url: 'blob:second', format: 'pdf', title: 'Second.pdf' }

test('a file an app shows becomes the active tab', () => {
	assert.deepEqual(fileTabAfter(null, { type: 'open', file: first }), {
		file: first,
		active: true,
	})
})

test('the next file replaces the one before, also when its tab was hidden', () => {
	const hidden = { file: first, active: false }

	assert.deepEqual(fileTabAfter(hidden, { type: 'open', file: second }), {
		file: second,
		active: true,
	})
})

test('the app removes its file with null', () => {
	assert.equal(
		fileTabAfter(
			{ file: first, active: true },
			{ type: 'open', file: null }
		),
		null
	)
})

test('a viewer of the selection hides the file tab, picking it shows it again', () => {
	const hidden = fileTabAfter({ file: first, active: true }, { type: 'hide' })

	assert.deepEqual(hidden, { file: first, active: false })
	assert.deepEqual(fileTabAfter(hidden, { type: 'show' }), {
		file: first,
		active: true,
	})
})

test('closing removes the tab; without one nothing changes', () => {
	assert.equal(
		fileTabAfter({ file: first, active: true }, { type: 'close' }),
		null
	)
	assert.equal(fileTabAfter(null, { type: 'show' }), null)
	assert.equal(fileTabAfter(null, { type: 'hide' }), null)
})

test('a hidden file is shown when the bar is open for nothing else', () => {
	const hidden = { file: first, active: false }

	assert.equal(isFileShown(hidden, true), false)
	assert.equal(isFileShown(hidden, false), true)
	assert.equal(isFileShown(null, false), false)
})
