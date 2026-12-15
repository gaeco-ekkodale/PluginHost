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
import { ProgressBoard, type ProgressActivity } from './progressBoard.ts'

/** A board on a clock the test moves by hand. */
const board = () => {
	let now = 0
	let timer: { at: number; run: () => void } | undefined
	const progress = new ProgressBoard({
		showAfterMs: 1000,
		closeAfterMs: 4000,
		now: () => now,
		setTimer: (run, ms) => (timer = { at: now + ms, run }),
		clearTimer: () => (timer = undefined),
	})
	const advance = (ms: number) => {
		now += ms
		while (timer && timer.at <= now) {
			const due = timer
			timer = undefined
			due.run()
		}
	}
	const lines = () => progress.getSnapshot().lines.map(line => `${line.id}:${line.state}`)
	return { progress, advance, lines }
}

const reading: ProgressActivity = { id: 'guidelines', kind: 'consume', title: 'Reading guidelines', done: 1, total: 10 }

test('a short activity shows nothing', () => {
	const { progress, advance, lines } = board()
	progress.update([reading])
	advance(500)
	progress.update([])
	advance(5000)
	assert.deepEqual(lines(), [])
})

test('a longer activity shows after a second and closes a few seconds after it is through', () => {
	const { progress, advance, lines } = board()
	progress.update([reading])
	assert.deepEqual(lines(), [])
	advance(1000)
	assert.deepEqual(lines(), ['guidelines:active'])
	progress.update([])
	assert.deepEqual(lines(), ['guidelines:done'])
	advance(3999)
	assert.deepEqual(lines(), ['guidelines:done'])
	advance(1)
	assert.deepEqual(lines(), [])
})

test('an error shows at once and stays until dismissed', () => {
	const { progress, advance, lines } = board()
	progress.update([{ ...reading, error: true }])
	assert.deepEqual(lines(), ['guidelines:error'])
	progress.update([])
	advance(60_000)
	assert.deepEqual(lines(), ['guidelines:error'])
	progress.dismiss('guidelines')
	assert.deepEqual(lines(), [])
})

test('a dismissed error the service still reports goes on as a running line', () => {
	const { progress, lines } = board()
	progress.update([{ ...reading, error: true }])
	progress.dismiss('guidelines')
	progress.update([{ ...reading, error: true }])
	assert.deepEqual(lines(), ['guidelines:active'])
	// Recovered, then failing anew: shown as an error again.
	progress.update([reading])
	progress.update([{ ...reading, error: true }])
	assert.deepEqual(lines(), ['guidelines:error'])
})

test('errors come first, then what runs, then what is through', () => {
	const { progress, advance, lines } = board()
	progress.update([reading, { id: 'imports', kind: 'send', title: 'Sending' }])
	advance(1000)
	progress.update([{ id: 'imports', kind: 'send', title: 'Sending' }, { id: 'useCases', kind: 'consume', title: 'x', error: true }])
	assert.deepEqual(lines(), ['useCases:error', 'imports:active', 'guidelines:done'])
	assert.equal(progress.getSnapshot().active, 1)
	assert.equal(progress.getSnapshot().errors, 1)
})

test('an unchanged update keeps the snapshot', () => {
	const { progress, advance } = board()
	progress.update([reading])
	advance(1000)
	const before = progress.getSnapshot()
	progress.update([{ ...reading }])
	assert.equal(progress.getSnapshot(), before)
})

const shown = (progress: ProgressBoard) =>
	progress.getSnapshot().lines.map(({ done, total, share }) => ({ done, total, share }))

test('a reader counts from where its catch-up began, and its bar does not go back', () => {
	const { progress, advance } = board()
	const reader = (position: number, left: number): ProgressActivity => ({ ...reading, done: undefined, total: undefined, position, left })
	progress.update([reader(1000, 100)])
	advance(1000)
	assert.deepEqual(shown(progress), [{ done: 0, total: 100, share: 0 }])
	progress.update([reader(1050, 50)])
	assert.deepEqual(shown(progress), [{ done: 50, total: 100, share: 0.5 }])
	// New events arrive faster than it reads: the total grows, the bar holds.
	progress.update([reader(1060, 90)])
	assert.deepEqual(shown(progress), [{ done: 60, total: 150, share: 0.5 }])
	progress.update([reader(1150, 0)])
	assert.deepEqual(shown(progress), [{ done: 150, total: 150, share: 1 }])
})

test('a reader that starts further back begins a new run', () => {
	const { progress, advance } = board()
	const reader = (position: number, left: number): ProgressActivity => ({ ...reading, done: undefined, total: undefined, position, left })
	progress.update([reader(1000, 100)])
	advance(1000)
	progress.update([reader(1080, 20)])
	progress.update([reader(0, 1200)])
	assert.deepEqual(shown(progress), [{ done: 0, total: 1200, share: 0 }])
})

test('a reader without a position counts what is left going down', () => {
	const { progress, advance } = board()
	const reader = (left: number): ProgressActivity => ({ ...reading, done: undefined, total: undefined, left })
	progress.update([reader(100)])
	advance(1000)
	progress.update([reader(80)])
	assert.deepEqual(shown(progress), [{ done: 20, total: 100, share: 0.2 }])
	progress.update([reader(120)])
	assert.deepEqual(shown(progress), [{ done: 20, total: 140, share: 0.2 }])
	progress.update([reader(70)])
	assert.deepEqual(shown(progress), [{ done: 70, total: 140, share: 0.5 }])
	// The timer refreshes with the last update; that counts nothing twice.
	advance(10_000)
	assert.deepEqual(shown(progress), [{ done: 70, total: 140, share: 0.5 }])
})

test('a run reported again after it was through starts from nothing', () => {
	const { progress, advance } = board()
	progress.update([{ ...reading, done: 9, total: 10 }])
	advance(1000)
	progress.update([])
	progress.update([{ ...reading, done: 1, total: 10 }])
	assert.deepEqual(shown(progress), [{ done: 1, total: 10, share: 0.1 }])
})

test('without numbers the bar has no share', () => {
	const { progress, advance } = board()
	progress.update([{ ...reading, done: undefined, total: undefined }, { id: 'kept', kind: 'consume', title: 'Kept', position: 5, left: 0 }])
	advance(1000)
	assert.deepEqual(shown(progress), [
		{ done: undefined, total: undefined, share: undefined },
		{ done: 0, total: 0, share: undefined },
	])
})

const notices = (progress: ProgressBoard) => progress.getSnapshot().notices.map(notice => `${notice.id}:${notice.severity}`)

test('success and info close after a few seconds, a warning later, an error stays', () => {
	const { progress, advance } = board()
	progress.notify({ id: 'saved', severity: 'success', title: 'Saved' })
	progress.notify({ id: 'copied', severity: 'info', title: 'Copied' })
	progress.notify({ id: 'stale', severity: 'warning', title: 'Showing the last state' })
	progress.notify({ id: 'failed', severity: 'error', title: 'Saving failed' })
	assert.deepEqual(notices(progress), ['failed:error', 'stale:warning', 'copied:info', 'saved:success'])
	advance(4000)
	assert.deepEqual(notices(progress), ['failed:error', 'stale:warning'])
	advance(4000)
	assert.deepEqual(notices(progress), ['failed:error'])
	advance(60_000)
	assert.equal(progress.getSnapshot().errors, 1)
	progress.dismiss('failed')
	assert.deepEqual(notices(progress), [])
})

test('a notice with the same id replaces the old one and starts its time anew', () => {
	const { progress, advance } = board()
	progress.notify({ id: 'stale', severity: 'warning', title: 'First' })
	advance(6000)
	progress.notify({ id: 'stale', severity: 'warning', title: 'Second' })
	assert.deepEqual(progress.getSnapshot().notices.map(notice => notice.title), ['Second'])
	advance(6000)
	assert.deepEqual(notices(progress), ['stale:warning'])
	advance(2000)
	assert.deepEqual(notices(progress), [])
})

test('a notice without an id gets one and can be closed by it', () => {
	const { progress } = board()
	const first = progress.notify({ severity: 'info', title: 'One' })
	const second = progress.notify({ severity: 'info', title: 'Two' })
	assert.notEqual(first, second)
	progress.dismiss(first)
	assert.deepEqual(progress.getSnapshot().notices.map(notice => notice.title), ['Two'])
})

test('too many notices push out the oldest that is not an error', () => {
	const { progress } = board()
	progress.notify({ id: 'error', severity: 'error', title: 'Failed' })
	for (let i = 1; i <= 5; i++) progress.notify({ id: `info${i}`, severity: 'info', title: `${i}` })
	assert.deepEqual(notices(progress), ['error:error', 'info5:info', 'info4:info', 'info3:info', 'info2:info'])
})

test('the activities of several sources show together; a source that ends is through', () => {
	const { progress, advance, lines } = board()
	progress.update([reading], 'a')
	progress.update([{ id: 'imports', kind: 'send', title: 'Sending' }], 'b')
	advance(1000)
	assert.deepEqual(lines(), ['guidelines:active', 'imports:active'])
	progress.update([], 'b')
	assert.deepEqual(lines(), ['guidelines:active', 'imports:done'])
})
