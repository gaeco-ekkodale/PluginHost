// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { PluginLayoutGroupEntry } from './PluginLayoutGroupEntry';
/**
 * A user's own arrangement of the app menu.
 */
export type MyPluginLayoutDto = {
    /**
     * The user's groups in their order, each with its apps in their order.
     */
    groups?: Array<PluginLayoutGroupEntry>;
    /**
     * When the user last saved it.
     */
    updatedAt?: string;
};

