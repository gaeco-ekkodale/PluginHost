// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import React from 'react'
import PluginErrorPanel from './PluginErrorPanel'
import { PluginLoadFailure, toPluginLoadFailure } from './pluginLoading'

interface Props {
	children: React.ReactNode
	pluginName?: string
	/** Called from the error screen; the owner loads the plugin again. */
	onRetry?: () => void
	/** A new value clears a caught error, so a retry renders the plugin again. */
	resetKey?: unknown
	compact?: boolean
}

interface State {
	failure: PluginLoadFailure | null
}

/**
 * Catches what a plugin throws while rendering. Load failures never get here -
 * DynComponent shows those itself - so everything caught is the plugin's own.
 */
class ErrorBoundary extends React.Component<Props, State> {
	constructor(props: Props) {
		super(props)
		this.state = { failure: null }
	}

	static getDerivedStateFromError(error: unknown): State {
		return { failure: toPluginLoadFailure(error, 'render') }
	}

	componentDidCatch(error: Error) {
		console.error('Plugin error:', error)
	}

	componentDidUpdate(prevProps: Props) {
		if (this.state.failure && prevProps.resetKey !== this.props.resetKey) {
			this.setState({ failure: null })
		}
	}

	render() {
		if (this.state.failure) {
			return (
				<PluginErrorPanel
					pluginName={this.props.pluginName}
					failure={this.state.failure}
					onRetry={this.props.onRetry}
					compact={this.props.compact}
				/>
			)
		}
		return this.props.children
	}
}

export default ErrorBoundary
