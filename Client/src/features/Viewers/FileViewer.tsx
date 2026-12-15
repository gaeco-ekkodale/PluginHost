// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { useContext, useMemo } from 'react'
import { Button } from '@mui/material'
import DownloadIcon from '@mui/icons-material/Download'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import DynComponent from '../../components/DynComponent'
import { FileRef, ViewerProps } from '../../context/PluginProps'
import { formatOf, viewerForFile } from './viewerMatching'
import { ViewerHostContext } from './viewerHostContext'

/** Without a viewer for its format the file opens in a new tab or is downloaded. */
const FileFallback = ({ file }: { file: FileRef }) => {
	const format = formatOf(file)
	return (
		<div className='flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center'>
			<InsertDriveFileOutlinedIcon
				sx={{ fontSize: 40, color: 'text.secondary' }}
			/>
			<div>
				<div className='font-semibold text-gray-800'>
					{file.title ?? 'File'}
				</div>
				<div className='text-sm text-gray-600'>
					{format
						? `There is no viewer for ${format.toUpperCase()} files.`
						: 'The format of this file is unknown.'}
				</div>
			</div>
			<div className='flex gap-2'>
				<Button
					variant='outlined'
					startIcon={<OpenInNewIcon />}
					href={file.url}
					target='_blank'
					rel='noopener noreferrer'
				>
					Open in new tab
				</Button>
				<Button
					variant='contained'
					startIcon={<DownloadIcon />}
					href={file.url}
					download={file.title ?? true}
				>
					Download
				</Button>
			</div>
		</div>
	)
}

/**
 * Shows a file in the viewer for its format (`format`, else the MIME type or the extension of
 * its title or URL). Passed to every plugin as the prop `FileViewer`.
 */
export const FileViewer = ({ file }: { file: FileRef }) => {
	const host = useContext(ViewerHostContext)
	const viewer = host ? viewerForFile(host.viewers, file) : undefined
	const pluginProps = useMemo<ViewerProps | null>(
		() => (host ? { ...host.pluginProps, file } : null),
		[host, file]
	)

	if (!viewer || !pluginProps) return <FileFallback file={file} />
	return (
		<DynComponent
			key={viewer.id}
			plugin={viewer}
			pluginProps={pluginProps}
			compact
		/>
	)
}
