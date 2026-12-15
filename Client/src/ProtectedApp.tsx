// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Container,
	Paper,
	Stack,
	Typography,
} from '@mui/material'
import { type ReactNode, useEffect, useState } from 'react'
import { hasAuthParams, useAuth } from 'react-oidc-context'
import {
	describeAuthError,
	ensureSignedIn,
	handleAuthFailure,
	isUnrecoverableAuthError,
	restartSignIn,
	useAuthSessionState,
} from './auth/authSession'
interface ProtectedAppProps {
	children: ReactNode
}

/**
 * Full-screen states while the shell is not usable. Everything here is a dead end
 * unless the user gets an action, so each state offers a way back to a sign-in.
 */
const AuthScreen: React.FC<{
	title: string
	severity: 'error' | 'warning' | 'info'
	message: string
	hint?: string
	actions?: ReactNode
}> = ({ title, severity, message, hint, actions }) => (
	<Container maxWidth='sm' sx={{ mt: 5 }}>
		<Paper elevation={3} sx={{ p: 4, borderRadius: 2 }}>
			<Typography
				variant='h4'
				component='h1'
				gutterBottom
				color={severity === 'info' ? 'text.primary' : 'error'}
			>
				{title}
			</Typography>
			<Alert severity={severity} variant='filled' sx={{ mt: 2 }}>
				{message}
			</Alert>
			{hint && (
				<Typography
					variant='body2'
					sx={{ mt: 3, color: 'text.secondary' }}
				>
					{hint}
				</Typography>
			)}
			{actions && (
				<Stack
					direction='row'
					spacing={2}
					sx={{ mt: 3, justifyContent: 'center' }}
				>
					{actions}
				</Stack>
			)}
		</Paper>
	</Container>
)

/** The way back from every dead end in here. */
const SignInButton: React.FC<{ label: string }> = ({ label }) => (
	<Button variant='contained' onClick={() => void restartSignIn()}>
		{label}
	</Button>
)

const FullScreenSpinner: React.FC<{ label: string }> = ({ label }) => (
	<Box
		sx={{
			display: 'flex',
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			height: '100vh',
		}}
	>
		<CircularProgress size={60} thickness={4} />
		<Typography variant='h5' sx={{ mt: 3 }}>
			{label}
		</Typography>
	</Box>
)

export const ProtectedApp: React.FC<ProtectedAppProps> = ({ children }) => {
	const auth = useAuth()
	const session = useAuthSessionState()

	const [hasAuthenticatedSession, setHasAuthenticatedSession] =
		useState(false)

	// Set while rendering, not in an effect: the silent-refresh check below reads
	// it in the same render that first sees the session.
	if (
		!hasAuthenticatedSession &&
		auth.isAuthenticated &&
		auth.user?.access_token
	) {
		setHasAuthenticatedSession(true)
	}

	const isSilentRefreshInProgress =
		hasAuthenticatedSession &&
		!auth.error &&
		session.status === 'active' &&
		(auth.isLoading || auth.activeNavigator === 'signinSilent')

	/**
	 * A sign-in error that names a dead session must end the session instead of
	 * parking the user on an error screen with a token that can never work again.
	 */
	useEffect(() => {
		if (!auth.error || session.status !== 'active') return
		if (!isUnrecoverableAuthError(auth.error)) return

		void handleAuthFailure('Sign-in failed.', auth.error)
	}, [auth.error, session.status])

	/**
	 * A stored user that is already expired keeps the shell unauthenticated
	 * without any error - renew it or sign out.
	 */
	useEffect(() => {
		if (session.status !== 'active') return
		if (auth.error || auth.isLoading || auth.activeNavigator) return
		if (!auth.user || auth.isAuthenticated) return

		void handleAuthFailure('The stored session is expired.')
	}, [
		auth.user,
		auth.isAuthenticated,
		auth.isLoading,
		auth.activeNavigator,
		auth.error,
		session.status,
	])

	/**
	 * No session at all, e.g. a first visit. Routed through authSession rather
	 * than auth.signinRedirect() so it takes the same path as a recovery: the
	 * loop guard applies, the status moves off 'active' before this effect can
	 * run again, and the other windows are told to wait instead of racing us to
	 * Keycloak.
	 */
	useEffect(() => {
		if (session.status !== 'active') return
		if (
			hasAuthParams() ||
			auth.isAuthenticated ||
			auth.activeNavigator ||
			auth.isLoading ||
			auth.error ||
			auth.user
		) {
			return
		}

		void ensureSignedIn()
	}, [
		auth.isAuthenticated,
		auth.activeNavigator,
		auth.isLoading,
		auth.user,
		auth.error,
		session.status,
	])

	if (session.status === 'signing-out') {
		return <FullScreenSpinner label='Signing out…' />
	}

	if (session.status === 'signing-in') {
		return <FullScreenSpinner label='Signing in…' />
	}

	// Another window is re-authenticating. Sitting this out is the point: the
	// session is shared, so its sign-in restores this window too, while a second
	// redirect would only race it.
	if (session.status === 'waiting') {
		return (
			<AuthScreen
				title='Signing in'
				severity='info'
				message='Another window is signing you in.'
				hint='This window continues on its own as soon as that is done.'
				actions={<SignInButton label='Sign in here instead' />}
			/>
		)
	}

	// The session ended somewhere else, or nobody finished the sign-in that was
	// under way. Either way this window has no session and no reason to redirect
	// on its own - the user decides when to come back.
	if (session.status === 'signed-out') {
		return (
			<AuthScreen
				title='Signed out'
				severity='info'
				message='Your session has ended.'
				hint='Sign in again - here or in any other window - and this one continues on its own.'
				actions={<SignInButton label='Sign in' />}
			/>
		)
	}

	// The session died repeatedly right after signing in - stop redirecting and
	// let the user decide, otherwise the shell bounces to Keycloak forever.
	if (session.status === 'failed') {
		return (
			<AuthScreen
				title='Session ended'
				severity='error'
				message='Your session is no longer valid.'
				hint={`Signing in again did not restore a working session. Please try once more or contact your administrator.${session.reason ? ` Technical detail: ${session.reason}` : ''}`}
				actions={<SignInButton label='Sign in again' />}
			/>
		)
	}

	if (isSilentRefreshInProgress) {
		return <>{children}</>
	}

	// Error state
	if (auth.error) {
		return (
			<AuthScreen
				title='Sign-in failed'
				severity='error'
				message={describeAuthError(auth.error) || auth.error.message}
				hint='Please try again in a moment, or contact your administrator.'
				// No sign-out button here on purpose: on this screen the session
				// is already suspect, and a logout redirect with a stale
				// id_token_hint is exactly what makes Keycloak ask the user to
				// confirm. Signing in again clears the local state and goes
				// straight to the login form.
				actions={<SignInButton label='Sign in again' />}
			/>
		)
	}

	// Loading state before first successful authentication
	if (auth.isLoading && !auth.isAuthenticated) {
		return <FullScreenSpinner label='Loading…' />
	}

	// Authenticated state
	if (auth.isAuthenticated && auth.user?.access_token) {
		return <>{children}</>
	}

	// Default error state (unable to sign in)
	return (
		<AuthScreen
			title='Not signed in'
			severity='warning'
			message='Sign-in was not possible.'
			hint='If the problem persists, please contact your administrator.'
			actions={<SignInButton label='Sign in' />}
		/>
	)
}
