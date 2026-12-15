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
import { clientRolesOf } from './clientRoles.ts'

test('every client with roles is read from the token, sorted', () => {
	const payload = {
		resource_access: {
			'app-bcfmaint': { roles: ['user', 'bcf-operator'] },
			'core-access': { roles: ['admin'] },
			'app-map': { roles: [] },
		},
	}
	const token = `header.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.signature`

	assert.deepEqual(clientRolesOf(token), [
		{ clientId: 'app-bcfmaint', roles: ['bcf-operator', 'user'] },
		{ clientId: 'core-access', roles: ['admin'] },
	])
	assert.deepEqual(clientRolesOf(undefined), [])
})
