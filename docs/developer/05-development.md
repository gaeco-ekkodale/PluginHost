# Development

## Run locally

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

## Running the server from the IDE

`Server/Api/appsettings.Development.json` points at PostgreSQL on 6434 and Keycloak on
`localhost:9345` with the dev secret of `core-plugin-host-server`. Start the database with
`docker compose up -d plugin-host-postgres` in `_docker`, then `dotnet run` in `Server/Api`
(profile `http`, port 5240). The migrations run at startup.

## The client in development

`npm run dev` serves the shell on port 5000. Vite reads `Client/.env.development` (git-ignored):

```bash
VITE_HOST_API_URL=http://localhost:5240
VITE_KEYCLOAK_URL=http://localhost:9345
VITE_KEYCLOAK_REALM=gaeco
VITE_KEYCLOAK_CLIENT_ID=core-plugin-host-client
```

In the image the same variables are set at container start (`Client/_docker/docker-entrypoint.sh`
replaces the `VITE_*_PLACEHOLDER` strings of the production build). `npm run fetch-api` regenerates
`src/api/` from the running server's Swagger document.

## Tests

```bash
dotnet test Gaeco.PluginHost.sln     # unit tests, EF Core in-memory; no Docker needed
cd Client && npm test                # node --test over src/**/*.test.ts
```

## Troubleshooting

- **The app menu is empty**: no plugin snapshot has arrived yet. The PlatformConfig Server sends it
  when the AppOrchestrator reports the containers; its client must match `PlatformConfig__ClientId`.
- **An app shows a token error**: the user is not licensed for the app's client, or Keycloak does not
  allow the token exchange for it.
