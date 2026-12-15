# PluginHost: developer documentation

The PluginHost (`core-plugin-host`) is the shell for the platform's micro-frontends: it signs the
user in with Keycloak, draws the top bar with the app menu, and loads every app and viewer at runtime
with Module Federation. A server keeps the plugin list and the menu in PostgreSQL, proxies the
plugins' files and exchanges the user's token for one per app.

- [Architecture](01-architecture.md): parts, plugins, selection and viewers, the app menu, the client
- [Interfaces](02-interfaces.md): REST API, the SignalR hub, the props every app and viewer gets
- [Data model](03-data-model.md): the PostgreSQL tables
- [Configuration](04-configuration.md): environment variables, labels
- [Development](05-development.md): run locally, the server from the IDE, the client, tests, troubleshooting

How an app is written for the PluginHost: [modules guide](https://github.com/gaeco-ekkodale/gaeco/tree/main/docs/developer/modules).
