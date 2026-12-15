// Copyright (c) 2025 Ekkodale GmbH. All rights reserved.
//
// This file is part of the gaeco platform system.
//
// Use of this file is governed by the terms of the license
// in LICENSE.md at the root of this repository.
// Unauthorized copying, modification, distribution, or use of this file,
// via any medium, is strictly prohibited except as expressly permitted
// under that license.

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { federation } from "@module-federation/vite";
import { ENV_KEYS } from "./env.d";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const define: Record<string, string> = {};

  if (mode === "production") {
    // In production: use placeholders that will be replaced at Docker runtime
    ENV_KEYS.forEach((key) => {
      const placeholder = `${key}_PLACEHOLDER`;
      define[`import.meta.env.${key}`] = JSON.stringify(placeholder);
    });
  }
  // In development: Vite automatically loads from .env.development

  return {
    resolve: {
      alias: {
        "@": "/src",
        "@api": "/src/api",
        "@utils": "/src/utils",
        "@shared": "/src/features/shared",
      },
    },
    define,
	plugins: [
		react(),
		federation({
			name: 'plugin-host',
			filename: 'assets/remoteEntry.js',
			// Modules to expose
			exposes: {
				'./useSnackbar': './src/context/snackbar.ts',
			},
			// Plugins are registered at runtime (DynComponent), not here.
			remotes: {},
			// One instance per page: plugins render inside the host's React
			// tree and read the host's router and auth context.
			shared: {
				react: { singleton: true },
				'react-dom': { singleton: true },
				'react-router-dom': { singleton: true },
				'react-oidc-context': { singleton: true },
			},
			dts: false,
		}),
	],
	build: {
		target: 'esnext',
		rolldownOptions: {
			// Minified without the compress pass: docker-entrypoint.sh replaces the VITE_*_PLACEHOLDER
			// strings at container start, and compression rewrites them
			// (obj?.["X_PLACEHOLDER"] becomes obj?.X_PLACEHOLDER).
			output: { minify: { compress: false, mangle: true, codegen: true } },
		},
	},
	preview: {
		host: true,
		port: 5000,
		strictPort: true,
	},
	server: {
		host: true,
		port: 5000,
		strictPort: true,
		headers: {
			'Access-Control-Allow-Origin': '*',
		},
	},
  };
});
