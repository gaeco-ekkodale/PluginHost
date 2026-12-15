# Interfaces

The PluginHost reads and writes no Kafka topics and provides no Contracts or Projection package.

## REST API

The server's FastEndpoints endpoints under `/api` (Swagger at `/swagger`). How they work together is
described in [Architecture](01-architecture.md#plugins).

| Endpoint | Caller | What |
|---|---|---|
| `PUT /api/plugins` | the PlatformConfig Server's service account (`azp` = `PlatformConfig:ClientId`) | the snapshot of all MFE containers, with the app servers the plugin tokens of each client name |
| `POST`, `DELETE /api/plugins` | admins | add or delete a single plugin |
| `GET /api/plugins/my-plugins` | the shell | apps and viewers of the user |
| `GET /api/plugins/{token}/{file}` | the browser | file proxy to the plugin's container |
| `POST /api/plugins/{clientId}/token` | the shell | token exchange for the plugin's client |
| `GET /api/plugin-menu` | the shell | the apps of the clients the user is licensed for |
| `PUT /api/plugin-menu`, `POST`/`DELETE /api/plugin-groups` | admins (`AdminOnly`) | the default arrangement |
| `GET`, `PUT`, `DELETE /api/plugin-menu/mine` | the shell | the user's own arrangement |

The API returns a plugin as `GetPluginDto`: `Id`, `ClientId`, `Kind`, `Name`, `Description`, `Module`,
`Route`, the signed `Url` and `IconUrl`, and `Viewer` (`Classifications`, `Formats`, `Indicator`,
`KeepMounted`).

## SignalR hub

`/hub` sends `PluginChange` on every change of the plugins (the shell then reloads the list and shows
*App catalog updated*) and, with the operation `MenuLayoutChanged`, when the default arrangement is
saved. The event and operation names are in `appsettings.json` (`SignalRMessaging`); the client uses
the same names.

## Plugin props

Every app and viewer gets the same props (`PluginProps` in `Client/src/context/PluginProps.tsx`):

| Prop | |
|---|---|
| `selection` | `{ nodeId, classification?, useCaseId? }` or `null` |
| `select(selection, { showViewers?, viewer? })` | changes the selection; `showViewers` opens the viewer bar, `viewer` opens it on that viewer |
| `FileViewer` | `<FileViewer file={{ url, format?, mimeType?, title? }} />` |
| `showFile(file \| null)` | opens the viewer bar on a tab with the file; the next file replaces it, `null` removes it |
| `showSnackbar(message, severity?, { actionLabel?, onAction?, autoHideDuration?, persist? })` | a notice in the shell's snackbar; success and info close after 4 s, a warning after 8 s, an error stays |
| `viewers` | the viewers the user may open: `id`, `title`, `classifications`, `formats`, `indicator` |

A format viewer rendered by `FileViewer` also gets `file`.
