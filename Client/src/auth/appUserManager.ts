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
	InMemoryWebStorage,
	UserManager,
	WebStorageStateStore,
} from 'oidc-client-ts'

const authority = `${import.meta.env.VITE_KEYCLOAK_URL}/realms/${import.meta.env.VITE_KEYCLOAK_REALM}`
const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID

/**
 * Prefix oidc-client-ts gives every stored user. The cross-window handling in
 * authSession matches `storage` events against it, because those events carry
 * only the raw key.
 */
export const OIDC_USER_KEY_PREFIX = 'oidc.user:'

/**
 * A store of its own for every mounted plugin, held in memory only. All plugin
 * tokens are issued for the same Keycloak client ("plugin"), so a shared store
 * gives them one single key and two plugins on screen overwrite each other's
 * token.
 *
 * Memory rather than sessionStorage because nothing is lost: every mount
 * exchanges a fresh token before the plugin renders. What is gained is that a
 * token ends with the plugin that used it - on unmount, on reload, on sign-out
 * in another window - instead of outliving it in storage, and that it is no
 * longer one `sessionStorage.getItem` away for every other script on the page.
 *
 * That is hygiene, not isolation: plugins are module federation remotes and run
 * in the same window as the shell, so one of them can still intercept another
 * one's requests. The boundary that holds is the licence check on the exchange
 * endpoint.
 */
export const pluginUserStore = () =>
	new WebStorageStateStore({ store: new InMemoryWebStorage() })

export const appUserManager = new UserManager({
	authority,
	client_id: clientId,
	scope: 'openid',
	redirect_uri: `${window.location.origin}${window.location.pathname}`,
	post_logout_redirect_uri: window.location.origin,

	// Without this, signinSilent and querySessionStatus throw outright
	// ("No silent_redirect_uri configured") instead of falling back to the
	// iframe when there is no usable refresh token.
	silent_redirect_uri: `${window.location.origin}/silent-renew.html`,

	// localStorage, not sessionStorage: sessionStorage is per tab, so every
	// window kept its own token and its own refresh chain. Signing in again in
	// one window left all the others stranded with a session that could never
	// come back. One store means one sign-in for the whole browser.
	userStore: new WebStorageStateStore({ store: window.localStorage }),

	// The built-in renew timer runs in every window on the same expiry, so N
	// open windows sent N refreshes at the same moment - harmless only as long
	// as Keycloak does not rotate refresh tokens. authSession renews on the
	// expiring event instead, under a browser-wide lock, so one refresh serves
	// every window.
	automaticSilentRenew: false,

	// Keycloak's check-session iframe needs a third-party cookie that browsers
	// no longer hand out, and oidc-client-ts answers every failed check with an
	// unconditional sign-out. Cross-window sign-in and sign-out are propagated
	// in authSession instead, which works without cookies.
	monitorSession: false,
})
