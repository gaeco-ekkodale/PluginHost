// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

// The same file in every gaeco client with a progress snackbar; keep the copies alike.

/** What an activity does with events: reads them, sends them, or works on them. */
export type ProgressKind = 'consume' | 'send' | 'process'

/** One line of the snackbar, as the service reports it now. */
export type ProgressActivity = {
	/** Stable over the updates of the same activity, e.g. the stream or the batch. */
	id: string
	kind: ProgressKind
	/** What is happening, e.g. "Reading guidelines". */
	title: string
	/** How far it is; with `total` the line shows "done / total" and a bar. */
	done?: number
	total?: number
	/**
	 * For a reader, in place of `done` and `total`: what is left to read, and its read position if it
	 * reports one. The board counts done of total from where this catch-up began, so the bar fills from 0.
	 */
	left?: number
	position?: number
	/** A short addition, e.g. "Batch open: 812 events". */
	detail?: string
	/** An error stays until it is dismissed, also after the activity is gone. */
	error?: boolean
	/** Shown once it is through, e.g. "Guidelines read"; the title otherwise. */
	doneTitle?: string
}

/** A line as the snackbar shows it. */
export type ProgressLine = ProgressActivity & {
	state: 'active' | 'done' | 'error'
	/** How full the bar is, 0 to 1; never less than before within one run. Undefined without numbers. */
	share?: number
}

export type NoticeSeverity = 'success' | 'info' | 'warning' | 'error'

/** A message for the user in the snackbar, e.g. that an export is done or a request failed. */
export type Notice = {
	/** A notice with the same id replaces it; with it, `dismissNotice` closes the notice. */
	id?: string
	severity: NoticeSeverity
	title: string
	/** A second, smaller line. */
	detail?: string
	/**
	 * How long it stays; `Infinity` keeps it until it is closed. By default success and info close
	 * after `closeAfterMs` of the board, a warning after twice that, and an error stays.
	 */
	closeAfterMs?: number
	/** A button in the notice, e.g. "Undo"; clicking it closes the notice. */
	action?: { label: string; onClick: () => void }
}

/** A notice as the snackbar shows it. */
export type NoticeLine = Notice & { id: string }

export type ProgressBoardSnapshot = {
	lines: ProgressLine[]
	/** Errors first, then the newest first. */
	notices: NoticeLine[]
	/** Lines still running. */
	active: number
	/** Lines and notices in error. */
	errors: number
}

type Entry = {
	activity: ProgressActivity
	/** When it began, for `showAfterMs`. */
	since: number
	/** Once true it stays in the snackbar until it is through. */
	shown: boolean
	/** When it was last reported active; set once it is through. */
	doneAt?: number
	/** An error the activity reported and nobody dismissed yet. */
	failed: boolean
	/** Dismissed while it still fails: shown as a running line until it fails anew. */
	dismissed: boolean
	/** The numbers of the current run, as the line shows them. */
	run: Run
}

/** One run of an activity, from when it is reported until it is through. */
type Run = {
	/** Where the read position stood when the catch-up began. */
	start?: number
	/** For a reader without a position: what it read so far, by how far `left` went down. */
	read?: number
	left?: number
	done?: number
	total?: number
	share?: number
}

export type ProgressBoardOptions = {
	/** An activity shorter than this shows nothing, so that a single change does not flash a line. */
	showAfterMs?: number
	/** How long a finished line, a success and an info stay; a warning twice as long. */
	closeAfterMs?: number
	/** For tests. */
	now?: () => number
	setTimer?: (callback: () => void, ms: number) => unknown
	clearTimer?: (timer: unknown) => void
}

const EMPTY: ProgressBoardSnapshot = { lines: [], notices: [], active: 0, errors: 0 }

/** More notices than this push out the oldest one that is not an error. */
const MAX_NOTICES = 5

type NoticeEntry = {
	notice: NoticeLine
	/** When it closes; Infinity for one that stays until it is closed. */
	until: number
	/** For the order, newest first. */
	seq: number
}

/**
 * Turns the activities a service reports into the lines of the snackbar: shows an activity once it
 * ran for `showAfterMs`, keeps it as done for `closeAfterMs` once it is no longer reported, and keeps
 * an error until it is dismissed. Next to them it holds the notices of the client. A store for
 * `useSyncExternalStore`.
 */
export class ProgressBoard {
	private readonly entries = new Map<string, Entry>()
	private readonly notices = new Map<string, NoticeEntry>()
	private readonly listeners = new Set<() => void>()
	private snapshot = EMPTY
	/** The activities per source, e.g. per mounted snackbar. */
	private readonly sources = new Map<string, ProgressActivity[]>()
	private current: ProgressActivity[] = []
	private sequence = 0
	private timer: unknown
	private readonly showAfterMs: number
	private readonly closeAfterMs: number
	private readonly now: () => number
	private readonly setTimer: (callback: () => void, ms: number) => unknown
	private readonly clearTimer: (timer: unknown) => void

	constructor(options: ProgressBoardOptions = {}) {
		this.showAfterMs = options.showAfterMs ?? 1000
		this.closeAfterMs = options.closeAfterMs ?? 4000
		this.now = options.now ?? (() => Date.now())
		this.setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms))
		this.clearTimer = options.clearTimer ?? (timer => clearTimeout(timer as ReturnType<typeof setTimeout>))
	}

	subscribe = (listener: () => void) => {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	getSnapshot = () => this.snapshot

	/** Everything that runs now in the source; what is missing is through. */
	update(activities: ProgressActivity[], source = '') {
		if (activities.length > 0) this.sources.set(source, activities)
		else this.sources.delete(source)
		this.current = [...this.sources.values()].flat()
		this.refresh()
	}

	/** Shows a notice, or replaces the one with its id; returns the id. */
	notify(notice: Notice): string {
		const seq = ++this.sequence
		const id = notice.id ?? `notice-${seq}`
		const closeAfterMs =
			notice.closeAfterMs ??
			(notice.severity === 'error' ? Infinity : notice.severity === 'warning' ? 2 * this.closeAfterMs : this.closeAfterMs)
		this.notices.delete(id)
		this.notices.set(id, { notice: { ...notice, id }, until: this.now() + closeAfterMs, seq })
		if (this.notices.size > MAX_NOTICES) {
			const all = [...this.notices.values()]
			const oldest = all.find(entry => entry.notice.severity !== 'error') ?? all[0]
			this.notices.delete(oldest.notice.id)
		}
		this.refresh()
		return id
	}

	/** Closes a notice, or hides an error; one the service still reports goes on as a running line. */
	dismiss(id: string) {
		if (this.notices.delete(id)) {
			this.refresh()
			return
		}
		const entry = this.entries.get(id)
		if (!entry) return
		entry.failed = false
		entry.dismissed = true
		if (!this.current.some(activity => activity.id === id)) this.entries.delete(id)
		this.refresh()
	}

	/** Stops the timer; the board can be used again with the next update. */
	dispose() {
		if (this.timer !== undefined) this.clearTimer(this.timer)
		this.timer = undefined
	}

	private refresh() {
		const now = this.now()
		const reported = new Set<string>()
		for (const activity of this.current) {
			reported.add(activity.id)
			const entry = this.entries.get(activity.id)
			if (!entry) {
				this.entries.set(activity.id, {
					activity,
					since: now,
					shown: Boolean(activity.error) || this.showAfterMs <= 0,
					failed: Boolean(activity.error),
					dismissed: false,
					run: measure({}, activity),
				})
				continue
			}
			entry.activity = activity
			// Reported again after it was through: a new run.
			entry.run = measure(entry.doneAt === undefined ? entry.run : {}, activity)
			entry.doneAt = undefined
			if (!activity.error) {
				entry.failed = false
				entry.dismissed = false
			} else if (!entry.dismissed) {
				entry.failed = true
				entry.shown = true
			}
		}

		let next = Infinity
		for (const [id, entry] of this.notices) {
			if (entry.until <= now) this.notices.delete(id)
			else next = Math.min(next, entry.until)
		}
		for (const [id, entry] of this.entries) {
			if (!reported.has(id)) {
				// Through. An error stays until dismissed; a line never shown goes at once.
				if (entry.failed) continue
				if (!entry.shown) {
					this.entries.delete(id)
					continue
				}
				entry.doneAt ??= now
				const expires = entry.doneAt + this.closeAfterMs
				if (expires <= now) {
					this.entries.delete(id)
					continue
				}
				next = Math.min(next, expires)
				continue
			}
			if (!entry.shown) {
				const reveal = entry.since + this.showAfterMs
				if (reveal <= now) entry.shown = true
				else next = Math.min(next, reveal)
			}
		}

		this.schedule(next, now)
		this.publish()
	}

	private schedule(at: number, now: number) {
		if (this.timer !== undefined) this.clearTimer(this.timer)
		this.timer = undefined
		if (at === Infinity) return
		this.timer = this.setTimer(() => {
			this.timer = undefined
			this.refresh()
		}, Math.max(0, at - now))
	}

	private publish() {
		const lines: ProgressLine[] = []
		for (const entry of this.entries.values()) {
			if (!entry.shown) continue
			const state = entry.failed ? 'error' : entry.doneAt !== undefined ? 'done' : 'active'
			const { done, total, share } = entry.run
			lines.push({ ...entry.activity, done, total, share, error: entry.failed, state })
		}
		// Errors first, then what runs, then what is through.
		const order = { error: 0, active: 1, done: 2 }
		lines.sort((a, b) => order[a.state] - order[b.state])
		const notices = [...this.notices.values()]
			.sort((a, b) => Number(b.notice.severity === 'error') - Number(a.notice.severity === 'error') || b.seq - a.seq)
			.map(entry => entry.notice)
		const active = lines.filter(line => line.state === 'active').length
		const errors =
			lines.filter(line => line.state === 'error').length + notices.filter(notice => notice.severity === 'error').length
		const previous = this.snapshot
		if (
			lines.length === previous.lines.length &&
			lines.every((line, i) => sameLine(line, previous.lines[i])) &&
			notices.length === previous.notices.length &&
			notices.every((notice, i) => notice === previous.notices[i])
		)
			return
		this.snapshot = lines.length === 0 && notices.length === 0 ? EMPTY : { lines, notices, active, errors }
		for (const listener of this.listeners) listener()
	}
}

/**
 * The numbers of a run after an update: `done` and `total` as reported, or for a reader counted from
 * the start of its catch-up; the share of the bar never goes back within the run. The same values
 * give the same run, as the timer refreshes with the last update.
 */
const measure = (run: Run, activity: ProgressActivity): Run => {
	let { done, total } = activity
	const next: Run = {}
	if (done === undefined && activity.left !== undefined) {
		const left = Math.max(0, activity.left)
		if (activity.position !== undefined) {
			// A position before the start: the reader reads from further back, e.g. its topic anew.
			if (run.start === undefined || activity.position < run.start) run = { start: activity.position }
			next.start = run.start ?? activity.position
			done = activity.position - next.start
		} else {
			next.read = (run.read ?? 0) + Math.max(0, (run.left ?? left) - left)
			done = next.read
		}
		next.left = left
		total = done + left
	}
	next.done = done
	next.total = total
	if (done !== undefined && total !== undefined && total > 0)
		next.share = Math.max(run.share ?? 0, Math.min(1, Math.max(0, done / total)))
	return next
}

const sameLine = (a: ProgressLine, b: ProgressLine) =>
	a.id === b.id &&
	a.state === b.state &&
	a.title === b.title &&
	a.done === b.done &&
	a.total === b.total &&
	a.share === b.share &&
	a.detail === b.detail &&
	a.kind === b.kind &&
	a.doneTitle === b.doneTitle

/**
 * The board of this client, which its snackbar shows. A plugin bundles its own copy of this file, so
 * the host and every plugin have their own.
 */
export const clientBoard = new ProgressBoard()

/** Shows a notice in the snackbar of this client, or replaces the one with its id; returns the id. */
export const notify = (notice: Notice) => clientBoard.notify(notice)

/** Closes the notice with this id, if it is still there. */
export const dismissNotice = (id: string) => clientBoard.dismiss(id)

/** "1,234" in the given locale. */
export const formatCount = (value: number, locale?: string) => value.toLocaleString(locale)

/** The words of the snackbar itself; the lines bring their own. */
export type ProgressTexts = {
	/** The name of the region for screen readers. */
	label: string
	running: (count: number) => string
	errors: (count: number) => string
	allDone: string
	/** The head while it holds only notices. */
	notices: (count: number) => string
	collapse: string
	expand: string
	dismiss: string
}

export const ENGLISH_PROGRESS_TEXTS: ProgressTexts = {
	label: 'Progress',
	running: count => `${count} in progress`,
	errors: count => (count === 1 ? '1 error' : `${count} errors`),
	allDone: 'All caught up',
	notices: count => (count === 1 ? '1 message' : `${count} messages`),
	collapse: 'Collapse',
	expand: 'Expand',
	dismiss: 'Dismiss',
}

export const GERMAN_PROGRESS_TEXTS: ProgressTexts = {
	label: 'Fortschritt',
	running: count => (count === 1 ? '1 Vorgang läuft' : `${count} Vorgänge laufen`),
	errors: count => `${count} Fehler`,
	allDone: 'Alles aufgeholt',
	notices: count => (count === 1 ? '1 Meldung' : `${count} Meldungen`),
	collapse: 'Einklappen',
	expand: 'Ausklappen',
	dismiss: 'Ausblenden',
}
