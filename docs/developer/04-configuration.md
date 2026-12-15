# Configuration

## Environment variables

The package's variables (`_docker/.env.schema.yaml`; local defaults in `_docker/.env.example`):

| Variable | What |
|---|---|
| `DOMAIN` | the API is served at `gaeco.api.${DOMAIN}`, also the issuer of the plugin file tokens |
| `PLUGINHOST_CLIENT_HOSTNAME` | public host of the shell |
| `KEYCLOAK_SERVER_HOSTNAME`, `KEYCLOAK_REALM` | Keycloak as the browser reaches it |
| `PLUGINHOST_SERVER_CLIENT_ID`, `PLUGINHOST_SERVER_CLIENT_SECRET` | the server's confidential client (`core-plugin-host-server`), used for the token exchange |
| `PLUGINHOST_CLIENT_CLIENT_ID` | the shell's public client (`core-plugin-host-client`) |
| `PLATFORMCONFIG_SERVER_CLIENT_ID` | the client whose service account may send the plugin snapshot (`core-platform-config`) |
| `PLUGINHOST_SERVER_GETPLUGIN_SECRET` | signing key of the plugin file tokens |
| `PLUGINHOST_POSTGRES_PASSWORD` | database password |
| `IMAGE_BASE_PATH` | registry of the images |

`docker-compose.yml` maps them to the server's settings `Keycloak__Host`, `Keycloak__Realm`,
`Keycloak__ClientId`, `Keycloak__ClientSecret`, `PluginJwt__Secret`, `PluginJwt__Issuer`,
`Postgres__*` and `PlatformConfig__ClientId`. The SignalR event and operation names are in
`appsettings.json` (`SignalRMessaging`); the client uses the same names.

The client's variables (`VITE_HOST_API_URL`, `VITE_KEYCLOAK_*`) are set at container start, see
[The client in development](05-development.md#the-client-in-development).

## Labels

The PluginHost reads the labels of the app containers, passed on by the PlatformConfig Server:
`app.client`, `app.client.audiences`, `app.mfe.route`, `app.mfe.exposedModule` and
`app.mfe.viewer.*`; see [Plugins](01-architecture.md#plugins).
