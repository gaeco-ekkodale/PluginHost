// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import React, { useState } from 'react'
import { Box, IconButton, InputBase, Tooltip, Typography } from '@mui/material'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import {
	SortableContext,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { DraftGroup } from './types'
import SortablePlugin from './SortablePlugin'
import { MUTED, groupColumnSx, groupLabelSx } from './appTileStyles'

interface Props {
	sortId: string
	group: DraftGroup
	/** An app is dragged over this group: it is where it would land. */
	highlighted: boolean
	isSelected: (route: string) => boolean
	/** The apps that cannot be opened right now, by id. */
	unavailable: ReadonlySet<string>
	onRename: (groupId: string, newName: string) => void
	onDelete: (groupId: string) => void
}

/**
 * A group while the menu is arranged, laid out as in the menu: its label, renamed by a click on
 * it, then its apps. The grip beside the label moves the whole group; an empty group can be
 * deleted.
 */
const SortableGroup: React.FC<Props> = ({
	sortId,
	group,
	highlighted,
	isSelected,
	unavailable,
	onRename,
	onDelete,
}) => {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: sortId })
	const pluginSortIds = group.plugins.map(p => `p:${group.groupId}:${p.id}`)
	const [editing, setEditing] = useState(false)
	const [nameValue, setNameValue] = useState(group.name)

	// Follow outside renames - adjusted during render instead of in an effect.
	const [prevGroupName, setPrevGroupName] = useState(group.name)
	if (group.name !== prevGroupName) {
		setPrevGroupName(group.name)
		setNameValue(group.name)
	}

	/** Commits a renamed group title if it contains a meaningful change. */
	const commitRename = () => {
		setEditing(false)
		const trimmed = nameValue.trim()
		if (trimmed && trimmed !== group.name) onRename(group.groupId, trimmed)
		else setNameValue(group.name)
	}

	const empty = group.plugins.length === 0

	return (
		<Box
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			sx={{
				...groupColumnSx,
				borderRadius: '12px',
				outline: highlighted
					? '1.5px dashed #9AA3B2'
					: '1.5px dashed transparent',
				outlineOffset: 2,
				opacity: isDragging ? 0.4 : 1,
				'& .group-tools': { opacity: 0 },
				'&:hover .group-tools, &:focus-within .group-tools': {
					opacity: 1,
				},
			}}
		>
			<Box
				sx={{
					display: 'flex',
					alignItems: 'center',
					minHeight: 26,
					pr: 0.5,
				}}
			>
				{editing ? (
					<InputBase
						autoFocus
						value={nameValue}
						onChange={e => setNameValue(e.target.value)}
						onBlur={commitRename}
						onKeyDown={e => {
							if (e.key === 'Enter') commitRename()
							if (e.key === 'Escape') {
								e.stopPropagation()
								setNameValue(group.name)
								setEditing(false)
							}
						}}
						inputProps={{ 'aria-label': 'Group name' }}
						sx={{
							...groupLabelSx,
							flex: 1,
							mx: 0.5,
							px: 0.5,
							py: 0,
							border: '1px solid #D5DAE3',
							borderRadius: '6px',
							'& input': { p: '2px 0' },
						}}
					/>
				) : (
					<Tooltip title='Rename' enterDelay={500} describeChild>
						<Typography
							component='button'
							onClick={() => setEditing(true)}
							sx={{
								...groupLabelSx,
								flex: 1,
								textAlign: 'left',
								border: 0,
								bgcolor: 'transparent',
								cursor: 'text',
								fontFamily: 'inherit',
								borderRadius: '6px',
								'&:hover': { bgcolor: '#F5F7FA' },
							}}
						>
							{group.name || 'Group'}
						</Typography>
					</Tooltip>
				)}
				<Box
					className='group-tools'
					sx={{
						display: 'flex',
						alignItems: 'center',
						transition: 'opacity 0.1s',
					}}
				>
					{empty && (
						<Tooltip title='Delete group'>
							<IconButton
								size='small'
								aria-label='Delete group'
								onClick={() => onDelete(group.groupId)}
							>
								<DeleteOutlinedIcon sx={{ fontSize: 18 }} />
							</IconButton>
						</Tooltip>
					)}
					<Tooltip title='Move group'>
						<Box
							component='span'
							{...attributes}
							{...listeners}
							aria-label={`Move group ${group.name}`}
							sx={{
								display: 'grid',
								placeItems: 'center',
								p: 0.5,
								cursor: 'grab',
								color: MUTED,
								touchAction: 'none',
							}}
						>
							<DragIndicatorIcon sx={{ fontSize: 18 }} />
						</Box>
					</Tooltip>
				</Box>
			</Box>
			<SortableContext
				items={pluginSortIds}
				strategy={verticalListSortingStrategy}
			>
				{empty ? (
					<Box
						sx={{
							height: 52,
							display: 'grid',
							placeItems: 'center',
							borderRadius: '10px',
							border: '1.5px dashed #D5DAE3',
							fontSize: 12,
							color: MUTED,
						}}
					>
						Drop apps here
					</Box>
				) : (
					group.plugins.map(plugin => (
						<SortablePlugin
							key={plugin.id}
							sortId={`p:${group.groupId}:${plugin.id}`}
							plugin={plugin}
							active={isSelected(plugin.route)}
							unavailable={unavailable.has(plugin.id)}
						/>
					))
				)}
			</SortableContext>
		</Box>
	)
}

export default SortableGroup
