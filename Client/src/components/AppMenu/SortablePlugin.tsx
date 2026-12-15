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
import { Box } from '@mui/material'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { DraftPlugin } from './types'
import { AppTileBody, AppTip } from './appTiles'
import { MUTED, tileSx } from './appTileStyles'

interface Props {
	sortId: string
	plugin: DraftPlugin
	active: boolean
	/** The app cannot be opened right now; it is arranged all the same. */
	unavailable: boolean
}

/**
 * An app while the menu is arranged: the same tile as in the menu, with the same tooltip, dragged
 * as a whole; the grip shows on hover. Where it was taken from, a dashed place stays.
 */
const SortablePlugin: React.FC<Props> = ({
	sortId,
	plugin,
	active,
	unavailable,
}) => {
	const {
		active: dragged,
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({
		id: sortId,
	})

	return (
		<AppTip plugin={plugin} unavailable={unavailable} hidden={!!dragged}>
			<Box
				ref={setNodeRef}
				{...attributes}
				{...listeners}
				aria-label={`Move ${plugin.name}`}
				style={{
					transform: CSS.Translate.toString(transform),
					transition,
				}}
				sx={theme => ({
					...tileSx(theme, { active }),
					cursor: 'grab',
					userSelect: 'none',
					touchAction: 'none',
					'& .grip': { opacity: 0 },
					'&:hover .grip, &:focus-visible .grip': { opacity: 1 },
					...(isDragging && {
						bgcolor: 'transparent',
						boxShadow: 'none',
						outline: '1.5px dashed #9AA3B2',
						'& > *': { visibility: 'hidden' },
					}),
				})}
			>
				<AppTileBody
					plugin={plugin}
					active={active}
					unavailable={unavailable}
				/>
				<DragIndicatorIcon
					className='grip'
					sx={{
						fontSize: 18,
						color: MUTED,
						transition: 'opacity 0.1s',
					}}
				/>
			</Box>
		</AppTip>
	)
}

export default SortablePlugin
