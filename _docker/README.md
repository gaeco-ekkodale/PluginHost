# PluginHost

The shell of gaeco: sign-in with Keycloak, the top bar with the app menu, and every app and viewer of
the platform, loaded at runtime with Module Federation.

- **plugin-host-client**: the shell, at `PLUGINHOST_CLIENT_HOSTNAME`.
- **plugin-host-server**: the API at `gaeco.api.${DOMAIN}`: the plugin list, the file proxy for the
  apps' files, the token exchange per app, the app menu.
- **plugin-host-postgres**: PostgreSQL for the plugins, the menu groups and the users' own menus.

The apps arrive from the PlatformConfig Server, which passes on the containers the AppOrchestrator
deploys; the client `PLATFORMCONFIG_SERVER_CLIENT_ID` is the one allowed to send them.
