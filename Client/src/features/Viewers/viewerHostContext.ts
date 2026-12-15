// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { createContext } from 'react'
import { PluginProps } from '../../context/PluginProps'
import { ViewerPlugin } from './viewerMatching'

type ViewerHost = {
	viewers: ViewerPlugin[]
	pluginProps: PluginProps
}

/** The viewers and the props of the host, for the FileViewer an app renders. */
export const ViewerHostContext = createContext<ViewerHost | null>(null)
