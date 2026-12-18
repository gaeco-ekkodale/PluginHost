// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type { GetPluginDto } from '../../api'
import type { FileRef, Selection, ViewerInfo } from '../../context/PluginProps'

/** A plugin of kind viewer. */
export type ViewerPlugin = GetPluginDto & {
	kind: 'viewer'
	viewer: NonNullable<GetPluginDto['viewer']>
}

export const isViewer = (plugin: GetPluginDto): plugin is ViewerPlugin =>
	plugin.kind === 'viewer' && !!plugin.viewer

/** Whether a classification matches one of the patterns; a trailing `*` matches a prefix. */
export const matchesClassification = (
	patterns: string[],
	classification: string | null | undefined
) =>
	!!classification &&
	patterns.some(pattern =>
		pattern.endsWith('*')
			? classification.startsWith(pattern.slice(0, -1))
			: pattern === classification
	)

/** The viewers of the platform's core services (client `core-*`) before those of the apps. */
const coreFirst = (a: ViewerPlugin, b: ViewerPlugin) =>
	Number(!a.clientId.startsWith('core-')) -
	Number(!b.clientId.startsWith('core-'))

/**
 * The viewers shown for a selection: those of its classification, the core viewers first. Without
 * a classification only the viewer the URL names, so a link to a viewer works on its own.
 */
export const viewersFor = (
	viewers: ViewerPlugin[],
	selection: Selection | null,
	requested: string | null
): ViewerPlugin[] => {
	if (!selection) return []
	if (!selection.classification)
		return viewers.filter(viewer => viewer.id === requested)
	return viewers
		.filter(viewer =>
			matchesClassification(
				viewer.viewer.classifications,
				selection.classification
			)
		)
		.sort(coreFirst)
}

/** The tab to show: the preferred one if it is there, else the first without an indicator. */
export const pickViewer = (
	tabs: ViewerPlugin[],
	preferred: string | null
): ViewerPlugin | undefined =>
	tabs.find(tab => tab.id === preferred) ??
	tabs.find(tab => !tab.viewer.indicator) ??
	tabs[0]

/**
 * The bar after the selection changed by itself, without a viewer asked for: null for closed,
 * otherwise the viewer to show. A closed bar opens only for a viewer without an indicator, as
 * the host cannot tell whether one with an indicator has something to show; an open bar stays
 * open while any viewer fits. The viewer shown last stays when it fits.
 */
export const viewerAfterSelect = (
	viewers: ViewerPlugin[],
	selection: Selection | null,
	open: boolean,
	last: string | null
): string | null => {
	const tabs = viewersFor(viewers, selection, null)
	const opens = open
		? tabs.length > 0
		: tabs.some(tab => !tab.viewer.indicator)
	return opens ? (pickViewer(tabs, last)?.id ?? null) : null
}

const FORMAT_BY_MIME_TYPE: Record<string, string> = {
	'application/pdf': 'pdf',
	'application/x-step': 'ifc',
	'application/ifc': 'ifc',
	'model/ifc': 'ifc',
	'application/asset-administration-shell-package': 'aasx',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/svg+xml': 'svg',
	'text/plain': 'txt',
}

const extensionOf = (name: string | undefined) => {
	if (!name || name.startsWith('blob:')) return undefined
	const path = name.split(/[?#]/)[0]
	const dot = path.lastIndexOf('.')
	return dot > path.lastIndexOf('/') && dot >= 0
		? path.slice(dot + 1).toLowerCase()
		: undefined
}

/** The format of a file: given, from its MIME type, or from the extension of its title or URL. */
export const formatOf = (file: FileRef): string | undefined =>
	file.format?.trim().replace(/^\./, '').toLowerCase() ||
	(file.mimeType &&
		FORMAT_BY_MIME_TYPE[
			file.mimeType.split(';')[0].trim().toLowerCase()
		]) ||
	extensionOf(file.title) ||
	extensionOf(file.url)

/** The first viewer for the format of a file. */
export const viewerForFile = (viewers: ViewerPlugin[], file: FileRef) => {
	const format = formatOf(file)
	return format
		? viewers.find(viewer => viewer.viewer.formats.includes(format))
		: undefined
}

const parseIndicator = (
	indicator: string | null | undefined
): ViewerInfo['indicator'] => {
	const match = indicator?.match(/^(incoming|outgoing):(.+)$/)
	return match
		? { direction: match[1] as 'incoming' | 'outgoing', relation: match[2] }
		: undefined
}

export const toViewerInfo = (viewer: ViewerPlugin): ViewerInfo => ({
	id: viewer.id,
	title: viewer.name,
	classifications: viewer.viewer.classifications,
	formats: viewer.viewer.formats,
	indicator: parseIndicator(viewer.viewer.indicator),
})
