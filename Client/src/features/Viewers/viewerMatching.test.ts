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
import {
	pickViewer,
	viewerAfterSelect,
	viewersFor,
	type ViewerPlugin,
} from './viewerMatching.ts'

const viewer = (
	id: string,
	classification: string,
	indicator?: string,
	clientId = `app-${id}`
) =>
	({
		id,
		clientId,
		kind: 'viewer',
		viewer: {
			classifications: [classification],
			formats: [],
			indicator,
		},
	}) as unknown as ViewerPlugin

const model = viewer('model', 'urn:ifc:*')
const sheet = viewer('sheet', 'urn:ifc:IfcWall')
const documents = viewer('documents', 'urn:ifc:*', 'incoming:documents')
const viewers = [documents, model, sheet]

const wall = { nodeId: 'w', classification: 'urn:ifc:IfcWall' }
const slab = { nodeId: 's', classification: 'urn:ifc:IfcSlab' }
const room = { nodeId: 'r', classification: 'urn:room' }

test('a closed bar opens for the first fitting viewer without an indicator', () => {
	assert.equal(viewerAfterSelect(viewers, wall, false, null), 'model')
})

test('the viewer shown last stays when it fits', () => {
	assert.equal(viewerAfterSelect(viewers, wall, false, 'sheet'), 'sheet')
	assert.equal(viewerAfterSelect(viewers, slab, true, 'sheet'), 'model')
	assert.equal(
		viewerAfterSelect(viewers, slab, true, 'documents'),
		'documents'
	)
})

test('a viewer with an indicator alone does not open the bar but keeps it open', () => {
	const onlyDocuments = [documents]
	assert.equal(viewerAfterSelect(onlyDocuments, slab, false, null), null)
	assert.equal(
		viewerAfterSelect(onlyDocuments, slab, true, null),
		'documents'
	)
})

test('the bar closes when nothing fits or nothing is selected', () => {
	assert.equal(viewerAfterSelect(viewers, room, true, 'model'), null)
	assert.equal(viewerAfterSelect(viewers, null, true, 'model'), null)
	assert.equal(
		viewerAfterSelect(viewers, { nodeId: 'x' }, true, 'model'),
		null
	)
})

test('the tab shown is the preferred one, else the first without an indicator', () => {
	assert.equal(pickViewer(viewers, 'sheet')?.id, 'sheet')
	assert.equal(pickViewer(viewers, '')?.id, 'model')
	assert.equal(pickViewer([documents], null)?.id, 'documents')
	assert.equal(pickViewer([], null), undefined)
})

test('the viewers of the core services come first and open the bar', () => {
	const properties = viewer('properties', '*', undefined, 'core-instance')
	const all = [documents, model, properties]
	assert.deepEqual(
		viewersFor(all, wall, null).map(tab => tab.id),
		['properties', 'documents', 'model']
	)
	assert.equal(viewerAfterSelect(all, wall, false, null), 'properties')
})
