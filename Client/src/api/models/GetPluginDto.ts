// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import type { GetViewerDto } from './GetViewerDto';

export type GetPluginDto = {
    /** `<client id>/<module>`. */
    id: string;
    /** The client the plugin's token is exchanged for, the value of `app.client`. */
    clientId: string;
    kind: 'app' | 'viewer';
    /** The name in the menu, for a viewer its title. */
    name: string;
    description?: string | null;
    module: string;
    /** The route of an app; null for a viewer. */
    route?: string | null;
    url: string;
    iconUrl: string;
    /** What a viewer shows; null for an app. */
    viewer?: GetViewerDto | null;
};
