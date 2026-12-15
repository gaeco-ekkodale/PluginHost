# Build context: repository root (needs Directory.Packages.props / global.json).
#   docker build -f Server/Api/Dockerfile .
# Ignore rules: Server/Api/Dockerfile.dockerignore

# Basis-Image für die Laufzeit
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:80
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 80

# Build-Stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Zentrale Paketversionen und SDK-Version
COPY global.json Directory.Build.props Directory.Packages.props ./

# Kopiere alle Projektdateien für bessere Layer-Caching
COPY Server/Api/Api.csproj Server/Api/
COPY Server/Infrastructure/Infrastructure.csproj Server/Infrastructure/
COPY Server/Domain/Domain.csproj Server/Domain/

# Restore Abhängigkeiten für alle Projekte
RUN dotnet restore Server/Api/Api.csproj

# Kopiere den restlichen Source Code
COPY Server/Api/ Server/Api/
COPY Server/Infrastructure/ Server/Infrastructure/
COPY Server/Domain/ Server/Domain/

# Build das API-Projekt
WORKDIR /src/Server/Api
RUN dotnet build Api.csproj -c Release -o /app/build

# Publish-Stage
FROM build AS publish
RUN dotnet publish Api.csproj -c Release -o /app/publish /p:UseAppHost=false

# Final-Stage für das Produktions-Image
FROM base AS final
WORKDIR /app

# Kopiere den publish-Ordner aus der vorherigen Stage
COPY --from=publish /app/publish .

# Startet die Anwendung
ENTRYPOINT ["dotnet", "Gaeco.PluginHost.Api.dll"]
