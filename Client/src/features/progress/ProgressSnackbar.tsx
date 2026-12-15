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

import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
	clientBoard,
	ENGLISH_PROGRESS_TEXTS,
	formatCount,
	type NoticeLine,
	type ProgressActivity,
	type ProgressLine,
	type ProgressTexts,
} from './progressBoard'
import './progressSnackbar.css'

/** Whether the user folded the snackbar, kept per browser. A convenience only. */
const COLLAPSED_KEY = 'gaeco.progressSnackbar.collapsed'

/**
 * The container the snackbars of the host and of all plugins share, so that they stack instead of
 * lying on top of each other. Whichever comes first creates it.
 */
const STACK_ID = 'gaeco-snackbar-stack'

const stackElement = () => {
	let stack = document.getElementById(STACK_ID)
	if (!stack) {
		stack = document.createElement('div')
		stack.id = STACK_ID
		document.body.appendChild(stack)
	}
	return stack
}

/** The snackbars mounted in this client, in order; the first one shows the box for all of them. */
let mounted: string[] = []
const mountListeners = new Set<() => void>()
const subscribeMounted = (listener: () => void) => {
	mountListeners.add(listener)
	return () => {
		mountListeners.delete(listener)
	}
}
const firstMounted = () => mounted[0]
const setMounted = (next: string[]) => {
	mounted = next
	for (const listener of mountListeners) listener()
}

const readCollapsed = () => {
	try {
		return localStorage.getItem(COLLAPSED_KEY) === '1'
	} catch {
		return false
	}
}

const storeCollapsed = (collapsed: boolean) => {
	try {
		localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0')
	} catch {
		// Without storage the choice holds until the page is reloaded.
	}
}

const ERROR_PATH = 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM7.25 4.5h1.5v4.5h-1.5Zm0 6h1.5V12h-1.5Z'
const CHECK_PATH = 'M6.4 11.6 2.8 8l1.1-1.1 2.5 2.5 5.7-5.7 1.1 1.1Z'

/** One row of the box: an activity of the service or a notice of the client. */
type Item = { line: ProgressLine; notice?: undefined } | { notice: NoticeLine; line?: undefined }

const itemTitle = ({ line, notice }: Item) =>
	notice ? notice.title : line.state === 'done' ? (line.doneTitle ?? line.title) : line.title

const Icon = ({ item: { line, notice } }: { item: Item }) => {
	const [path, tone] = notice
		? notice.severity === 'error'
			? [ERROR_PATH, 'bad']
			: notice.severity === 'warning'
				? ['M8 1.2 15.2 14.3H.8ZM7.25 6h1.5v4.25h-1.5Zm0 5.25h1.5v1.5h-1.5Z', 'warn']
				: notice.severity === 'success'
					? [CHECK_PATH, 'ok']
					: ['M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM7.25 7h1.5v4.5h-1.5Zm0-3h1.5v1.5h-1.5Z', 'accent']
		: line.state === 'error'
			? [ERROR_PATH, 'bad']
			: line.state === 'done'
				? [CHECK_PATH, 'ok']
				: line.kind === 'send'
					? ['M8 2 3.5 6.5l1.1 1.1 2.65-2.65V12h1.5V4.95l2.65 2.65 1.1-1.1ZM3 13h10v1.5H3Z', 'accent']
					: line.kind === 'consume'
						? ['M8 12 3.5 7.5l1.1-1.1 2.65 2.65V2h1.5v7.05l2.65-2.65 1.1 1.1ZM3 13h10v1.5H3Z', 'accent']
						: [
								'M8 2.5a5.5 5.5 0 0 1 5.2 3.7l1.3-.8.5 3.6-3.3-1.4 1.2-.7A4 4 0 0 0 4.2 6.5L2.8 6A5.5 5.5 0 0 1 8 2.5Zm-5 5.9 3.3 1.4-1.2.7a4 4 0 0 0 6.7.8l1.4.5A5.5 5.5 0 0 1 2.8 9.8l-1.3.8Z',
								'accent',
							]
	return (
		<svg className={`gps-icon gps-tone-${tone}`} viewBox='0 0 16 16' width='16' height='16' aria-hidden='true' focusable='false'>
			<path d={path} fill='currentColor' fillRule='evenodd' />
		</svg>
	)
}

/** Fills by the line's share; moves without one, as long as there are no numbers. */
const Bar = ({ line }: { line: ProgressLine }) => {
	const percent = line.share === undefined ? undefined : Math.round(line.share * 1000) / 10
	return (
		<div
			className='gps-bar'
			role='progressbar'
			aria-label={line.title}
			aria-valuemin={percent === undefined ? undefined : 0}
			aria-valuemax={percent === undefined ? undefined : 100}
			aria-valuenow={percent}
		>
			{percent !== undefined ? (
				<span className='gps-bar-fill' style={{ width: `${percent}%` }} />
			) : (
				<span className='gps-bar-fill gps-bar-indeterminate' />
			)}
		</div>
	)
}

const Count = ({ line, locale }: { line?: ProgressLine; locale?: string }) => {
	if (line?.done === undefined) return null
	return (
		<span className='gps-count'>
			{line.total !== undefined && line.state !== 'done'
				? `${formatCount(line.done, locale)} / ${formatCount(line.total, locale)}`
				: formatCount(line.done, locale)}
		</span>
	)
}

const DismissButton = ({ title, texts, onClick }: { title: string; texts: ProgressTexts; onClick: () => void }) => (
	<button type='button' className='gps-button' aria-label={`${texts.dismiss}: ${title}`} title={texts.dismiss} onClick={onClick}>
		<svg viewBox='0 0 16 16' width='14' height='14' aria-hidden='true' focusable='false'>
			<path d='m4.1 3 3.9 3.9L11.9 3 13 4.1 9.1 8l3.9 3.9-1.1 1.1L8 9.1 4.1 13 3 11.9 6.9 8 3 4.1Z' fill='currentColor' />
		</svg>
	</button>
)

const ActivityLine = ({ line, texts, locale }: { line: ProgressLine; texts: ProgressTexts; locale?: string }) => (
	<li className={`gps-line gps-line--${line.state}`}>
		<Icon item={{ line }} />
		<div className='gps-body'>
			<div className='gps-row'>
				<span className='gps-title'>{itemTitle({ line })}</span>
				<Count line={line} locale={locale} />
			</div>
			{line.detail && line.state !== 'done' && <div className='gps-detail'>{line.detail}</div>}
			{/* An error without numbers has nothing to show in a bar, and a moving one would say it works. */}
			{(line.state === 'active' || (line.state === 'error' && line.total !== undefined)) && <Bar line={line} />}
		</div>
		{line.state === 'error' && <DismissButton title={line.title} texts={texts} onClick={() => clientBoard.dismiss(line.id)} />}
	</li>
)

const NoticeItem = ({ notice, texts }: { notice: NoticeLine; texts: ProgressTexts }) => (
	<li className={`gps-line gps-line--notice gps-line--${notice.severity}`}>
		<Icon item={{ notice }} />
		<div className='gps-body'>
			<div className='gps-title'>{notice.title}</div>
			{notice.detail && <div className='gps-detail'>{notice.detail}</div>}
		</div>
		{notice.action && (
			<button
				type='button'
				className='gps-action'
				onClick={() => {
					notice.action?.onClick()
					clientBoard.dismiss(notice.id)
				}}
			>
				{notice.action.label}
			</button>
		)}
		<DismissButton title={notice.title} texts={texts} onClick={() => clientBoard.dismiss(notice.id)} />
	</li>
)

/** For a snackbar that only shows notices. */
const NO_ACTIVITIES: ProgressActivity[] = []

type ProgressSnackbarProps = {
	/** Everything the service works on now; what is missing is through. */
	activities?: ProgressActivity[]
	texts?: ProgressTexts
	/** For the numbers, e.g. `de-DE`. */
	locale?: string
}

/**
 * The snackbar of the client at the bottom of the page: one compact line per activity of the service
 * and per notice (`notify` in progressBoard), opened while there is anything to show. Finished lines,
 * success and info close after a few seconds, errors stay until dismissed; the user can fold it to one
 * line. However many a client mounts, it shows one box with the activities of all of them, rendered
 * by the first; the boxes of the host and the plugins stack in one container. Colours come from the
 * host (`--app-color-*`).
 */
const ProgressSnackbar = ({ activities = NO_ACTIVITIES, texts = ENGLISH_PROGRESS_TEXTS, locale }: ProgressSnackbarProps) => {
	const key = useId()
	const [collapsed, setCollapsed] = useState(readCollapsed)
	const shows = useSyncExternalStore(subscribeMounted, firstMounted) === key
	const { lines, notices, active, errors } = useSyncExternalStore(clientBoard.subscribe, clientBoard.getSnapshot)

	useEffect(() => {
		setMounted([...mounted, key])
		return () => {
			setMounted(mounted.filter(other => other !== key))
			clientBoard.update(NO_ACTIVITIES, key)
		}
	}, [key])

	useEffect(() => {
		clientBoard.update(activities, key)
	}, [activities, key])

	if (!shows) return null

	const toggle = () => {
		storeCollapsed(!collapsed)
		setCollapsed(!collapsed)
	}

	// Errors first, then the notices, then what runs, then what is through.
	const items: Item[] = [
		...lines.filter(line => line.state === 'error').map(line => ({ line })),
		...notices.map(notice => ({ notice })),
		...lines.filter(line => line.state !== 'error').map(line => ({ line })),
	]
	// A single notice needs no head to fold it.
	const hasHead = lines.length > 0 || items.length > 1
	const folded = collapsed && hasHead
	const first = items[0]

	const summary =
		[errors > 0 && texts.errors(errors), active > 0 && texts.running(active)].filter(Boolean).join(' · ') ||
		(lines.length > 0 ? texts.allDone : texts.notices(notices.length))

	// The region stays in the page, so that screen readers announce what appears in it.
	return createPortal(
		<div className='gps-region' role='status' aria-live='polite' aria-label={texts.label}>
			{first && (
				<section className={`gps${folded ? ' gps--collapsed' : ''}${hasHead ? '' : ' gps--bare'}${errors > 0 ? ' gps--error' : ''}`}>
					{hasHead && (
						<div className='gps-head'>
							{folded && <Icon item={first} />}
							<span className='gps-summary'>
								{summary}
								{folded && <span className='gps-first'>{` · ${itemTitle(first)}`}</span>}
							</span>
							{folded && <Count line={first.line} locale={locale} />}
							<button
								type='button'
								className='gps-button'
								aria-expanded={!folded}
								aria-label={folded ? texts.expand : texts.collapse}
								title={folded ? texts.expand : texts.collapse}
								onClick={toggle}
							>
								<svg
									className={`gps-chevron${folded ? ' gps-chevron--up' : ''}`}
									viewBox='0 0 16 16'
									width='14'
									height='14'
									aria-hidden='true'
									focusable='false'
								>
									<path d='M3.5 6 8 10.5 12.5 6l-1.1-1.1L8 8.3 4.6 4.9Z' fill='currentColor' />
								</svg>
							</button>
						</div>
					)}
					{!folded && (
						<ul className='gps-lines'>
							{items.map(item =>
								item.notice ? (
									<NoticeItem key={`notice:${item.notice.id}`} notice={item.notice} texts={texts} />
								) : (
									<ActivityLine key={item.line.id} line={item.line} texts={texts} locale={locale} />
								),
							)}
						</ul>
					)}
				</section>
			)}
		</div>,
		stackElement(),
	)
}

export default ProgressSnackbar
