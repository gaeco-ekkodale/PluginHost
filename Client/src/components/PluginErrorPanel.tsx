// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type {
	PluginFailureKind,
	PluginLoadFailure,
	PluginLoadStage,
} from './pluginLoading'

interface Props {
	pluginName?: string
	failure: PluginLoadFailure
	/** Loads the plugin again without reloading the shell. */
	onRetry?: () => void
	/** Without the page-sized frame, for a viewer next to an app. */
	compact?: boolean
}

const SUMMARY: Record<PluginFailureKind, string> = {
	forbidden: 'You do not hold a licence for this app.',
	unavailable: 'The app is currently unreachable.',
	'not-found': 'The app URL was not found (404).',
	broken: 'The app failed while loading.',
}

const HINTS: Record<PluginFailureKind, string[]> = {
	forbidden: [
		'Ask your administrator to assign the app to you.',
		'If it was assigned just now, try again.',
	],
	unavailable: [
		'The app’s service may be starting or restarting.',
		'This page keeps trying again on its own.',
	],
	'not-found': [
		'The app may be in the middle of an update - try again in a moment.',
		'Otherwise check the app’s registered URL.',
	],
	broken: [
		'Check the app’s build and deploy, and the browser console.',
		'Try again, or reload the page.',
	],
}

const STAGE: Record<PluginLoadStage, string> = {
	token: 'while signing in to the app',
	module: 'while fetching the app',
	render: 'while displaying the app',
}

/**
 * The one screen for a plugin that could not be shown. It says what went wrong
 * in the user's terms and always offers a way forward that keeps the rest of
 * the shell where it is.
 */
const PluginErrorPanel = ({ pluginName, failure, onRetry, compact }: Props) => {
	const name = pluginName || 'The app'

	return (
		<div
			className={
				compact
					? 'flex items-start justify-center p-3'
					: 'flex min-h-[60vh] items-center justify-center p-6'
			}
		>
			<div
				role='alert'
				className={`w-full max-w-2xl rounded-2xl border border-red-200 bg-linear-to-b from-white to-red-50 ring-1 ring-red-100 ${compact ? 'p-4' : 'p-6 shadow-xl'}`}
			>
				<div className='mb-4 flex items-start gap-3'>
					<div className='mt-0.5 rounded-full bg-red-100 p-2 text-red-700'>
						<span className='text-lg font-bold'>!</span>
					</div>
					<div>
						<h2 className='text-xl font-semibold text-red-900'>
							{name} could not be loaded
						</h2>
						<p className='mt-1 text-sm text-red-800/90'>
							{SUMMARY[failure.kind]}
						</p>
					</div>
				</div>

				<div className='rounded-xl border border-red-100 bg-white/80 p-4'>
					<p className='mb-2 text-sm font-medium text-slate-700'>
						What you can do:
					</p>
					<ul className='list-disc space-y-1 pl-5 text-sm text-slate-700'>
						{HINTS[failure.kind].map(hint => (
							<li key={hint}>{hint}</li>
						))}
					</ul>
				</div>

				{failure.detail && (
					<div className='mt-4 rounded-xl bg-slate-900 p-3 text-xs text-slate-100'>
						Technical detail ({STAGE[failure.stage]}):{' '}
						{failure.detail}
					</div>
				)}

				<div className='mt-5 flex justify-end gap-3'>
					<button
						type='button'
						onClick={() => window.location.reload()}
						className='rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-800 transition hover:bg-red-50'
					>
						Reload page
					</button>
					{onRetry && (
						<button
							type='button'
							onClick={onRetry}
							className='rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-800'
						>
							Try again
						</button>
					)}
				</div>
			</div>
		</div>
	)
}

export default PluginErrorPanel
