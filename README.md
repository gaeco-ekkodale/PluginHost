<div align="center">
  <img src="https://raw.githubusercontent.com/gaeco-ekkodale/.github/main/assets/gaeco_logo_horizontal_color.png" width="200" alt="gaeco logo">

  # PluginHost

  <em>The gaeco shell application that discovers, loads and hosts the platform's micro-frontends.</em>

  [![License](https://img.shields.io/badge/license-fair--code-blue.svg)](LICENSE.md)
  [![Version](https://img.shields.io/github/v/release/gaeco-ekkodale/PluginHost)](../../releases)

  [gaeco-ekkodale Organization](https://github.com/gaeco-ekkodale) · [All Repos](https://github.com/orgs/gaeco-ekkodale/repositories)
</div>

---

gaeco (Graphs for Architecture, Engineering, Construction, Operations) is an event-driven microservice platform for BIM data management. It translates external building-industry standards (IFC, IBPDI, Brick Schema, ASHRAE 223 and others) into a shared, versioned classification and relationship model (Guideline + Ontology) and exposes consistent, graph-based building data (Instance) across use cases and departments — without forcing every consumer onto one rigid schema. Built for organizations managing building/portfolio data across disconnected departmental systems (construction, facilities management, leasing, accounting) that need automatic, reliable data propagation instead of manual, error-prone hand-offs.

> This project is licensed under the [Source Available](LICENSE.md). Source code is viewable and usable; commercial use is restricted.

# PluginHost

The PluginHost (`core-plugin-host`) is the shell users see: it signs the user in with Keycloak, draws
the top bar with the app menu and the account menu, and loads every app and viewer of the platform at
runtime with Module Federation. Each app gets a token of its own client by token exchange. The apps
come from their containers' `app.mfe.*` labels, which the PlatformConfig Server passes on; the
PluginHost proxies their files, so a new app appears without rebuilding the shell.

## Running it

The PluginHost is part of the gaeco platform and runs as the package `core-plugin-host`, installed by
the AppOrchestrator. To run the platform, follow the
[quick start](https://github.com/gaeco-ekkodale/gaeco).

## Develop locally

Requirements: Docker, the .NET 10 SDK, Node.js and Keycloak of the running platform.

```bash
cd _docker
cp .env.example .env
docker compose up -d --build     # docker-compose.yml + docker-compose.override.yml
```

| Service | Host port (`127.0.0.1`) |
|---|---|
| `plugin-host-client` (the shell) | 5000 |
| `plugin-host-server` (API, Swagger at `/swagger`) | 5240 |
| `plugin-host-postgres` | 6434 |

Building the server image needs `../../_docker/docker-compose-files/nuget.config` (compose secret
`nugetconfig`).

Server and client alone:

```bash
cd Server/Api && dotnet run          # appsettings.Development.json
dotnet test Gaeco.PluginHost.sln
cd Client && npm ci && npm run dev   # http://localhost:5000, settings in Client/.env.development
cd Client && npm run build && npm run lint && npm test
```

## Documentation

- [docs/user/](docs/user/README.md): signing in, the app menu, viewers, the account menu
- [docs/developer/](docs/developer/README.md): architecture, the API and the plugin props, data model,
  configuration, development
- Platform: [user guide](https://github.com/gaeco-ekkodale/gaeco/tree/main/docs/user),
  [writing an app](https://github.com/gaeco-ekkodale/gaeco/tree/main/docs/developer/modules)

## License

[Source Available](LICENSE.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).
