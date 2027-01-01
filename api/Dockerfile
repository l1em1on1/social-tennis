# Base images are pinned by tag and digest (#25): the tag says what it is, the
# digest makes the build reproducible and un-spoofable. Dependabot's docker
# updates move both together; the bump procedure is in docs/architecture.md
# ("Pins").
FROM mcr.microsoft.com/dotnet/sdk:10.0@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS build
WORKDIR /src
# The packages first, from the files that name them, so a change to the code
# alone reuses the restored layer (as web/Dockerfile does with `npm ci`).
# Locked: a restore that would change packages.lock.json fails instead
# (docs/architecture.md, "Pins").
COPY Directory.Build.props ./
COPY src/SocialTennis.Api/SocialTennis.Api.csproj src/SocialTennis.Api/packages.lock.json src/SocialTennis.Api/
RUN dotnet restore src/SocialTennis.Api --locked-mode
COPY . .
RUN dotnet publish src/SocialTennis.Api -c Release -o /app --no-restore

# Ubuntu chiseled: no shell, no package manager, and a non-root user (`app`,
# UID 1654) by default. The -extra variant adds ICU and tzdata, so strings
# compare and time zones resolve as on a full image (ADR-0016's Club zones).
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra@sha256:d423e62cc92855b5bfcd0ddde7d03d11731d5e689ec82f7e93a1756302a400a8
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
# The image's default already; stated so the runtime user is visible here.
USER $APP_UID
# No shell for a probe script, so the app probes itself (HealthProbe.cs).
HEALTHCHECK --interval=10s --timeout=5s --retries=3 --start-period=180s \
  CMD ["dotnet", "SocialTennis.Api.dll", "healthcheck"]
ENTRYPOINT ["dotnet", "SocialTennis.Api.dll"]
