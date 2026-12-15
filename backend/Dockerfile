FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY . ./
RUN dotnet restore ./src/Remodul.Api/Remodul.Api.csproj
RUN dotnet publish ./src/Remodul.Api/Remodul.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://0.0.0.0:8080
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
EXPOSE 8080

COPY --from=build /app/publish ./
COPY --from=build /root/.nuget/packages/microsoft.playwright /root/.nuget/packages/microsoft.playwright
RUN set -eux; \
    PLAYWRIGHT_ROOT="$(find /root/.nuget/packages/microsoft.playwright -mindepth 1 -maxdepth 1 -type d | sort | tail -n 1)"; \
    chmod +x "$PLAYWRIGHT_ROOT/.playwright/node/linux-x64/node"; \
    PLAYWRIGHT_BROWSERS_PATH="$PLAYWRIGHT_BROWSERS_PATH" \
    "$PLAYWRIGHT_ROOT/.playwright/node/linux-x64/node" "$PLAYWRIGHT_ROOT/.playwright/package/cli.js" install --with-deps chromium; \
    rm -rf /root/.nuget/packages /var/lib/apt/lists/*
ENTRYPOINT ["dotnet", "Remodul.Api.dll"]
