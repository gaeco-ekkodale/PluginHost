# Architecture

The PluginHost is a shell for micro-frontends. Every functional UI of the platform is a plugin that
is built, deployed and versioned with its own module; the shell loads it at runtime. How an app is
written for it: [modules guide](https://github.com/gaeco-ekkodale/gaeco/tree/main/docs/developer/modules).

## Parts

| Part | What |
|---|---|
| `Server/Api` (`Gaeco.PluginHost.Api`) | FastEndpoints endpoints under `/api` (`Endpoints/Plugins`, `PluginGroups`, `PluginMenu`), services, the SignalR hub `/hub`, the token exchange (`Services/Keycloak`) |
| `Server/Domain` | models and repository interfaces |
| `Server/Infrastructure` | `PluginHostDbContext`, migrations and repositories (PostgreSQL) |
| `Client` | the shell: React, Module Federation host `plugin-host` (`@module-federation/vite`), login with `react-oidc-context` |

The endpoints and the hub are listed in [Interfaces](02-interfaces.md), the tables in
[Data model](03-data-model.md).

## Plugins

A container provides one frontend through its labels: an **app** (`app.mfe.route`), shown at its route
and in the menu, or a **viewer** (`app.mfe.viewer.*`), shown next to an app. The plugin id is
`<client id>/<module>`, from `app.client` and `app.mfe.exposedModule`, e.g. `core-use-case/Module`.
Several frontends of one client are several containers, also from one image.

The AppOrchestrator reports the containers to the
[PlatformConfig](https://github.com/gaeco-ekkodale/PlatformConfig) Server, which registers the clients
and sends the PluginHost the snapshot of all MFE containers (`PUT /api/plugins`), with the app servers
the plugin tokens of each client name. That call needs a token of the PlatformConfig Server's service
account (`azp` = `PlatformConfig:ClientId`, default `core-platform-config`). Admins can add and
delete single plugins (`POST`, `DELETE /api/plugins`). Every change is announced on the hub `/hub`
(`PluginChange`); the shell then reloads the list and shows *App catalog updated*.

**Loading**: the shell loads a plugin's remote entry through the file proxy
`GET /api/plugins/{token}/{file}` from the plugin's container. The token in the URL is signed with
`PluginJwt:Secret`, the same for a plugin all UTC day and valid for 48 h from the day's start, so the
browser can cache under it. Files with a build hash in their name are `immutable`, everything else
(remote entry, icons) is `no-cache` and revalidated with the container's `ETag`.

**Token exchange**: before mounting a plugin the shell calls `POST /api/plugins/{clientId}/token`,
which exchanges the user's token for one of the plugin's client with Keycloak (the server's client
`Keycloak:ClientId`). Its audience is the plugin's client and the app servers it declares in
`app.client.audiences`; each server accepts only tokens that name its own client.

**Start page**: the plugin whose id contains `homepage` is rendered at `/` in place of the built-in
start page ([Homepage](https://github.com/gaeco-ekkodale/Homepage)).

**Availability**: while the app menu is open, the client fetches every app's remote entry with a 4 s
timeout and keeps each result for a minute; an app that does not answer is greyed out.

## Selection and viewers

The shell holds the **selection** that apps and viewers share and mirrors it in the URL:
`?node=<id>&classification=<IRI>&useCase=<id>&viewer=<plugin id>`. The app's own query parameters
stay; back and forward change the selection (`useSelection`). Every app and viewer gets the same
props, see [Plugin props](02-interfaces.md#plugin-props).

- **Viewer bar**: open while `viewer` is in the URL. Its tabs are the viewers whose `classifications`
  match the selection's classification (a trailing `*` matches a prefix). A viewer is mounted anew for
  every node; one with `keepMounted` stays mounted. The width is kept in the browser.
- **FileViewer**: takes the viewer whose `formats` contain the file's format (`format`, else the MIME
  type, else the extension). Without one it offers opening and downloading the file. The app fetches
  its file with its own token and passes a `blob:` URL, which it revokes only after replacing or
  removing it.
- **Indicator**: `app.mfe.viewer.indicator` (`incoming:<IRI>` or `outgoing:<IRI>`) is passed on in
  `viewers`; an app may mark the nodes that have something for a viewer.

## App menu

`GET /api/plugin-menu` lists the apps of the clients the user is licensed for (the `aud` claims of
the token); `GET /api/plugins/my-plugins` lists apps and viewers.

- **Default arrangement**: plugin groups with their order, and group and order of every app. Admins
  (Keycloak group `/Admin`, policy `AdminOnly`) set it with `PUT /api/plugin-menu` and
  `POST`/`DELETE /api/plugin-groups`. Saving it notifies every client on `/hub` (`PluginChange`, operation `MenuLayoutChanged`).
- **A user's own arrangement** (`UserMenuLayout`, per `sub`) overrides it for that user:
  `GET`, `PUT`, `DELETE /api/plugin-menu/mine`. `MenuArrangement.Apply` lays it over the default; an
  app the user has not placed stays in its default group, so an arrangement never hides an app.

## Client

`Client/src/components` holds the top bar (`Navbar`), the app menu (`AppMenu/`), the account menu and
`DynComponent`, which loads and mounts a plugin. `features/Viewers` is the viewer bar and the
`FileViewer`, `features/progress` the snackbar shared by the gaeco clients, `pages/hooks/usePlugins.ts`
the plugin list and the hub connection.
