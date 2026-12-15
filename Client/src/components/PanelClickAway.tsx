// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type { ReactElement } from 'react'
import { ClickAwayListener } from '@mui/material'

interface Props {
	/** The button that opens the panel; its own click closes it again. */
	anchor: HTMLElement | null
	onClose: () => void
	children: ReactElement
}

/**
 * Closes a panel of the bar at any pointer down outside it - in the bar, on another of its buttons
 * or on the page - and leaves that pointer down to do what it does there. Only a pointer down
 * counts, so a drag that starts in the panel and ends outside it keeps the panel open; what is
 * rendered elsewhere from inside the panel, such as its tooltips, counts as inside.
 */
const PanelClickAway = ({ anchor, onClose, children }: Props) => (
	<ClickAwayListener
		mouseEvent='onPointerDown'
		touchEvent={false}
		onClickAway={event => {
			if (event.target instanceof Node && anchor?.contains(event.target)) return
			onClose()
		}}
	>
		{children}
	</ClickAwayListener>
)

export default PanelClickAway
