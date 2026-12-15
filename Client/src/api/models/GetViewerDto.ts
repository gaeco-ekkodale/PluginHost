// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

/** The labels `app.mfe.viewer.*` of a viewer. */
export type GetViewerDto = {
    /** Classification IRIs; a trailing `*` matches a prefix. */
    classifications: Array<string>;
    /** File formats in lower case, e.g. `pdf`. */
    formats: Array<string>;
    /** `incoming:<relation IRI>` or `outgoing:<relation IRI>`. */
    indicator?: string | null;
    keepMounted: boolean;
};
