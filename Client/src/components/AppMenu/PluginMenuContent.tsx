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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
	Box,
	Button,
	CircularProgress,
	Tooltip,
	Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import {
	CollisionDetection,
	DndContext,
	DragEndEvent,
	DragOverEvent,
	DragOverlay,
	PointerSensor,
	closestCenter,
	pointerWithin,
	useSensor,
	useSensors,
} from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import { ApiError, PluginMenuGroupDto, PluginMenuService } from '../../api'
import { notify } from '../../features/progress/progressBoard'
import { DraftGroup, toVisibleDraft } from './types'
import SortableGroup from './SortableGroup'
import { applyDraftDrag } from './dndUtils'
import AppList from './AppList'
import { AppTileBody } from './appTiles'
import { useUnavailableApps } from './appAvailability'
import {
	MUTED,
	footerSx,
	groupGridSx,
	groupLabelSx,
	headerSx,
	tileSx,
} from './appTileStyles'

interface Props {
	menuGroups: PluginMenuGroupDto[]
	hasLoaded: boolean
	/** The menu could not be fetched - shown instead of an empty app list. */
	loadFailed: boolean
	isOpen: boolean
	/** Administrators also save the arrangement as the default for everyone. */
	isAdmin: boolean
	onClose: () => void
	onLayoutSaved: () => void
	onReload: () => void
	isSelected: (route: string) => boolean
}

const MENU_QUERY_KEY = ['pluginhost-plugin-menu']
const MY_LAYOUT_QUERY_KEY = ['pluginhost-plugin-menu', 'mine']

/** The caller's own arrangement, or null while they use the default. */
const getMyLayout = async () => {
	try {
		return await PluginMenuService.getMyPluginLayout()
	} catch (error) {
		if (error instanceof ApiError && error.status === 404) return null
		throw error
	}
}

/** The group a sort id belongs to: g:<group> or p:<group>:<app>. */
const groupOfSortId = (sortId: string) => sortId.split(':')[1] ?? null

/**
 * A group is dropped among the groups, closest wins. An app is dropped on the app under the pointer,
 * else on the group under it, else on what is closest.
 */
const collision: CollisionDetection = args => {
	if (String(args.active.id).startsWith('g:'))
		return closestCenter({
			...args,
			droppableContainers: args.droppableContainers.filter(c =>
				String(c.id).startsWith('g:')
			),
		})
	const within = pointerWithin(args)
	const apps = within.filter(c => String(c.id).startsWith('p:'))
	if (apps.length > 0) return apps
	return within.length > 0 ? within : closestCenter(args)
}

/**
 * Deep-clones visible draft groups to keep edit state isolated.
 */
const cloneDraftGroups = (groups: DraftGroup[]): DraftGroup[] =>
	groups.map(g => ({
		...g,
		plugins: [...g.plugins],
	}))

/**
 * Renders the app menu and lets everyone arrange it for themselves: the arrangement is saved for
 * the user and overrides the default until they reset it. Administrators can also save it as the
 * default for everyone.
 */
const PluginMenuContent: React.FC<Props> = ({
	menuGroups,
	hasLoaded,
	loadFailed,
	isOpen,
	isAdmin,
	onClose,
	onLayoutSaved,
	onReload,
	isSelected,
}) => {
	const [editMode, setEditMode] = useState(false)
	const [displayGroups, setDisplayGroups] = useState<DraftGroup[]>(() =>
		toVisibleDraft(menuGroups)
	)
	const [draftGroups, setDraftGroups] = useState<DraftGroup[]>([])
	const [deletedGroupIds, setDeletedGroupIds] = useState<string[]>([])
	const [activeId, setActiveId] = useState<string | null>(null)
	const [overGroupId, setOverGroupId] = useState<string | null>(null)
	const queryClient = useQueryClient()

	// Adjusted while rendering rather than in effects, so the menu never paints
	// a frame with state that belongs to the previous props. Edit mode can only
	// be entered in the open menu, so closing it is all that ends one.
	if (!isOpen && editMode) setEditMode(false)

	const [shownMenuGroups, setShownMenuGroups] = useState(menuGroups)
	if (shownMenuGroups !== menuGroups) {
		setShownMenuGroups(menuGroups)
		setDisplayGroups(toVisibleDraft(menuGroups))
	}

	const enterEditMode = () => {
		setDraftGroups(cloneDraftGroups(displayGroups))
		setDeletedGroupIds([])
		setEditMode(true)
	}

	const cancelEdit = () => {
		setEditMode(false)
		setDraftGroups([])
		setDeletedGroupIds([])
	}

	const renameGroup = (groupId: string, newName: string) =>
		setDraftGroups(prev =>
			prev.map(g => (g.groupId === groupId ? { ...g, name: newName } : g))
		)

	const deleteGroup = (groupId: string) => {
		if (!draftGroups.find(g => g.groupId === groupId)?.isNew)
			setDeletedGroupIds(prev => [...prev, groupId])
		setDraftGroups(prev => prev.filter(g => g.groupId !== groupId))
	}

	const addGroup = () =>
		setDraftGroups(prev => [
			...prev,
			{
				groupId: crypto.randomUUID(),
				name: 'New group',
				plugins: [],
				isNew: true,
			},
		])

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
	)

	const onDragStart = ({ active }: { active: { id: string | number } }) =>
		setActiveId(String(active.id))

	// Where an app would land, marked while it is dragged.
	const onDragOver = ({ active, over }: DragOverEvent) =>
		setOverGroupId(
			String(active.id).startsWith('p:') && over
				? groupOfSortId(String(over.id))
				: null
		)

	const onDragEnd = ({ active, over }: DragEndEvent) => {
		setActiveId(null)
		setOverGroupId(null)
		if (!over || active.id === over.id) return
		const aId = String(active.id)
		const oId = String(over.id)

		setDraftGroups(prev => applyDraftDrag(prev, aId, oId))
	}

	const unavailable = useUnavailableApps(
		displayGroups.flatMap(g => g.plugins),
		isOpen
	)

	const { data: myLayout } = useQuery({
		queryKey: MY_LAYOUT_QUERY_KEY,
		queryFn: getMyLayout,
		enabled: isOpen,
	})
	const hasOwnLayout = !!myLayout

	const draftLayout = () =>
		draftGroups.map(g => ({
			groupId: g.groupId,
			name: g.name,
			plugins: g.plugins.map(p => p.id),
		}))

	const saveMine = useMutation({
		mutationFn: () =>
			PluginMenuService.saveMyPluginLayout({ groups: draftLayout() }),
	})
	// The default is what the administrator arranged; their own arrangement goes, so that they see it.
	const saveDefault = useMutation({
		mutationFn: async () => {
			await PluginMenuService.updatePluginLayout({
				groups: draftLayout(),
				deletedGroupIds,
			})
			await PluginMenuService.deleteMyPluginLayout()
		},
	})
	const resetMine = useMutation({
		mutationFn: () => PluginMenuService.deleteMyPluginLayout(),
	})
	const busy =
		saveMine.isPending || saveDefault.isPending || resetMine.isPending

	const finish = async (message: string) => {
		await queryClient.invalidateQueries({ queryKey: MENU_QUERY_KEY })
		onLayoutSaved()
		setEditMode(false)
		notify({ severity: 'success', title: message })
	}

	const handleSave = async () => {
		try {
			await saveMine.mutateAsync()
			await finish('Your arrangement of the apps is saved.')
		} catch {
			notify({
				severity: 'error',
				title: 'Could not save your arrangement.',
			})
		}
	}

	const handleSaveDefault = async () => {
		try {
			await saveDefault.mutateAsync()
			await finish('Saved as the default arrangement for everyone.')
		} catch {
			notify({
				severity: 'error',
				title: 'Could not save the default arrangement.',
			})
		}
	}

	const handleReset = async () => {
		try {
			await resetMine.mutateAsync()
			await finish('The apps are back in the default arrangement.')
		} catch {
			notify({
				severity: 'error',
				title: 'Could not reset the arrangement.',
			})
		}
	}

	const activePlugin = activeId?.startsWith('p:')
		? draftGroups
				.flatMap(g =>
					g.plugins.map(p => ({
						...p,
						sortId: `p:${g.groupId}:${p.id}`,
					}))
				)
				.find(p => p.sortId === activeId)
		: null
	const activeGroupName = activeId?.startsWith('g:')
		? draftGroups.find(g => `g:${g.groupId}` === activeId)?.name
		: null

	return (
		<div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
			{/* Header, except over the list itself, which starts with its search */}
			{!editMode &&
				!(hasLoaded && !loadFailed && displayGroups.length > 0) && (
					<div className='relative flex w-full items-center justify-center px-10 py-2'>
						<span className='mx-4 text-center text-lg font-semibold text-gray-700'>
							Apps
						</span>
					</div>
				)}

			{/* Body */}
			{!hasLoaded ? (
				<div className='m-4 flex flex-col items-center gap-2'>
					<CircularProgress />
					<div>Loading…</div>
				</div>
			) : loadFailed && !editMode ? (
				<div className='m-4 mx-auto flex max-w-[320px] flex-col items-center gap-2 px-4 text-center'>
					<span className='font-medium text-gray-700'>
						Apps could not be loaded
					</span>
					<span className='text-sm text-gray-500'>
						The app list is currently unavailable. Please try again
						in a moment.
					</span>
					<Button size='small' onClick={onReload}>
						Try again
					</Button>
				</div>
			) : displayGroups.length === 0 && !editMode ? (
				<div className='m-4 mx-auto flex max-w-[320px] flex-col items-center gap-1 px-4 text-center'>
					<span className='font-medium text-gray-700'>
						No apps available
					</span>
					<span className='text-sm text-gray-500'>
						There are either no apps installed, or none have been
						released for your account. Please contact your
						administrator if you expect to see apps here.
					</span>
				</div>
			) : editMode ? (
				<DndContext
					sensors={sensors}
					collisionDetection={collision}
					onDragStart={onDragStart}
					onDragOver={onDragOver}
					onDragEnd={onDragEnd}
					onDragCancel={() => {
						setActiveId(null)
						setOverGroupId(null)
					}}
				>
					{/* Where the menu has its search: what arranging does, and a new group. */}
					<Box
						sx={{
							...headerSx,
							display: 'flex',
							alignItems: 'center',
							gap: 1.5,
						}}
					>
						<Box
							sx={{
								minWidth: 0,
								flex: 1,
								minHeight: 40,
								display: 'flex',
								flexDirection: 'column',
								justifyContent: 'center',
							}}
						>
							<Typography sx={{ fontSize: 14, fontWeight: 600 }}>
								Arrange apps
							</Typography>
							<Typography sx={{ fontSize: 12, color: MUTED }}>
								Drag apps and groups to where they belong; click
								the name of a group to rename it.
							</Typography>
						</Box>
						<Button
							size='small'
							variant='outlined'
							startIcon={<AddIcon fontSize='small' />}
							onClick={addGroup}
						>
							Add group
						</Button>
					</Box>
					<SortableContext
						items={draftGroups.map(g => `g:${g.groupId}`)}
						strategy={rectSortingStrategy}
					>
						<Box sx={groupGridSx}>
							{draftGroups.map(group => (
								<SortableGroup
									key={group.groupId}
									sortId={`g:${group.groupId}`}
									group={group}
									highlighted={overGroupId === group.groupId}
									isSelected={isSelected}
									unavailable={unavailable}
									onRename={renameGroup}
									onDelete={deleteGroup}
								/>
							))}
						</Box>
					</SortableContext>
					<DragOverlay>
						{activePlugin && (
							<Box
								sx={theme => ({
									...tileSx(theme, { active: false }),
									bgcolor: '#FFFFFF',
									boxShadow:
										'0 10px 28px rgba(14,27,51,0.22)',
									cursor: 'grabbing',
									'&:hover': { bgcolor: '#FFFFFF' },
								})}
							>
								<AppTileBody
									plugin={activePlugin}
									active={isSelected(activePlugin.route)}
									unavailable={unavailable.has(
										activePlugin.id
									)}
								/>
							</Box>
						)}
						{activeGroupName && (
							<Box
								sx={{
									...groupLabelSx,
									display: 'inline-block',
									bgcolor: '#FFFFFF',
									borderRadius: '6px',
									px: 1.5,
									py: 0.75,
									boxShadow:
										'0 10px 28px rgba(14,27,51,0.22)',
								}}
							>
								{activeGroupName}
							</Box>
						)}
					</DragOverlay>
				</DndContext>
			) : (
				<AppList
					groups={displayGroups}
					isSelected={isSelected}
					unavailable={unavailable}
					onOpen={onClose}
					onArrange={enterEditMode}
				/>
			)}

			{/* Footer, where the menu has its key hints */}
			{editMode && (
				<Box sx={footerSx}>
					{hasOwnLayout ? (
						<Tooltip title='Drop your arrangement and see the default again'>
							<Button
								size='small'
								onClick={handleReset}
								disabled={busy}
								startIcon={<RestartAltIcon fontSize='small' />}
							>
								Reset to default
							</Button>
						</Tooltip>
					) : (
						<span>Only you see your arrangement.</span>
					)}
					<Box sx={{ flex: 1 }} />
					<Button
						size='small'
						onClick={cancelEdit}
						disabled={busy}
						startIcon={<CloseIcon fontSize='small' />}
					>
						Cancel
					</Button>
					{isAdmin && (
						<Tooltip title='Everyone without an arrangement of their own sees this'>
							<Button
								size='small'
								variant='outlined'
								onClick={handleSaveDefault}
								disabled={busy}
								startIcon={
									saveDefault.isPending ? (
										<CircularProgress size={14} />
									) : (
										<PublicOutlinedIcon fontSize='small' />
									)
								}
							>
								Save as default for everyone
							</Button>
						</Tooltip>
					)}
					<Button
						size='small'
						variant='contained'
						onClick={handleSave}
						disabled={busy}
						startIcon={
							saveMine.isPending ? (
								<CircularProgress size={14} />
							) : (
								<SaveOutlinedIcon fontSize='small' />
							)
						}
					>
						Save
					</Button>
				</Box>
			)}
		</div>
	)
}

export default PluginMenuContent
