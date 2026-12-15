# Data model

PostgreSQL database `pluginhostdb` (`PluginHostDbContext` in `Server/Infrastructure`; the migrations
run at startup):

| Table | What |
|---|---|
| `Plugins` | `Id` (`<client id>/<module>`), `Kind` (`App`/`Viewer`), `DisplayName`, `Description`, `IconPath`, `EntrypointPath`, `ExposedModule`, `ContainerUrl`, `Route` (unique, apps only), `ViewerClassifications`, `ViewerFormats`, `ViewerIndicator`, `ViewerKeepMounted`, `GroupId`, `Order` |
| `PluginGroups` | `GroupId`, `Name`, `Order` of the default menu |
| `UserMenuLayouts` | `UserId` (`sub`), `Groups` (jsonb: groups with name and plugin ids), `UpdatedAt` |
| `ClientAudiences` | `ClientId`, `Audiences` (jsonb): the app servers the plugin tokens of a client name |

The plugin's files are not stored: the server proxies them from the plugin's container.
