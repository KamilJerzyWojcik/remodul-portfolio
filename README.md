# Remodul

Remodul helps clients and contractors negotiate service contracts, assign work orders and coordinate crews in the field. A React web app handles planning and approvals. Crew leaders use a progressive web app (PWA) on site.

**Stack** · C# · ASP.NET Core 9 · Entity Framework Core · PostgreSQL · SignalR · React · TypeScript · Playwright

## From contract to job site

A client and a contractor agree on the terms of a dismantling job. While the contract is under negotiation, the client cannot create an order through the web app. Once the agreement is active, a coordinator can assign a crew to a work order.

On site, the crew leader submits photos of the area before work begins. The task screen displays **Awaiting approval**. When the coordinator approves the start of work, the same screen offers **Continue** without a page reload.

## How approvals reach the crew

```mermaid
flowchart TD
    Web["Coordinator · React web app"] -->|Approves work| API["ASP.NET Core API"]
    API -->|Stores order events| DB[("PostgreSQL")]
    DB -->|New events| Worker["Background worker"]
    Worker -->|SignalR notification| PWA["Crew leader · PWA"]
    PWA -->|Requests current task state| API
```

The backend is a modular monolith. It applies domain-driven design (DDD) to separate business rules from HTTP requests and database access. A single ASP.NET Core host exposes the modules through one API.

The coordinator and crew leader may connect to different server instances. A background worker reads order events from PostgreSQL so each instance can notify its connected users through SignalR. The PWA then requests the latest task state. The event history lets clients catch up after a connection gap.

## What the tests cover

Playwright scenarios exercise contract acceptance, renegotiation and closure. Tests for the PWA check that a new assignment appears on an open task list and that approval unlocks the next step. A separate scenario verifies manual refresh when live updates are unavailable.

## Explore the implementation

- [Order aggregate and policies](backend/src/Remodul.Orders.Domain/Orders/) define which transitions are valid.
- [SignalR dispatch](backend/src/Remodul.Orders.Api/Realtime/) connects stored events to live clients.
- [PWA acceptance tests](pwa/e2e/orders-realtime.spec.ts) show the crew leader’s experience.

## Run locally

The PowerShell launcher uses Windows, .NET 9 SDK, Node.js 22.12+ with npm, PowerShell 7.1+ and Docker Compose. From the repository root, install the web workspaces and start a disposable PostgreSQL instance.

```powershell
npm ci
$env:POSTGRES_PASSWORD = Read-Host "Local database password" -MaskInput
$env:Seed__AdminPassword = Read-Host "Initial admin password" -MaskInput
$env:ConnectionStrings__Default = "Host=127.0.0.1;Port=5432;Database=remodul;Username=remodul;Password=$env:POSTGRES_PASSWORD"
./scripts/infra-up.ps1
```

Use a fresh local volume and alphanumeric passwords for this example. For your own instance, set `ConnectionStrings__Default` to a PostgreSQL connection string before starting the API and running migrations. Set `Seed__AdminLogin` and `Seed__AdminPassword` for the first development admin through your local secret store. Changing the seed value does not rotate existing credentials.

```powershell
./scripts/db-migrate.ps1
./scripts/dev.ps1 -NoDb
```

On macOS or Linux, after installing dependencies and exporting the three variables below, use `docker compose up -d`, then `dotnet run --project backend/src/Remodul.Api --launch-profile http`. The API applies migrations on startup. In a separate terminal, run `npm run frontend:dev`.

Open [the planning app](http://localhost:5173). The API listens on port 5130. For the crew app, run `npm run pwa:dev` in another terminal. Run `dotnet test backend/tests/Remodul.Orders.Domain.UnitTests` to exercise order rules without a cloud project.

## Configuration and scope

This source snapshot contains the application, local development scripts and test scenarios. It omits production infrastructure, private deployment history, customer branding and operational records. Cloud credentials are unnecessary for local use.

For a new local database, set the three variables below in your shell before starting the stack. Use a strong random database password and a different admin password. Store both in your password manager. The database container reads its password only on first initialization.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Password for the local Compose database user |
| `ConnectionStrings__Default` | PostgreSQL connection string for the API, using that same database password |
| `Seed__AdminPassword` | Separate initial password for the development admin |

For PDF generation, install the Playwright browser with [the setup script](scripts/backend-playwright-install.ps1). For unit tests, use `npm run frontend:test` and `npm run pwa:test`. The browser acceptance scenarios illustrate expected behavior and need their own test environment.

For Vitest on Node.js 26, set `NODE_OPTIONS=--no-experimental-webstorage` in the test shell so jsdom provides the browser storage APIs. In PowerShell use `$env:NODE_OPTIONS = "--no-experimental-webstorage"`.

## License

Original code is available under the [MIT License](LICENSE). Bundled [Lato fonts](backend/src/Remodul.Orders.Infrastructure/Pdf/Assets/Fonts/lato/LICENSE) and other third-party components keep their own licenses.
