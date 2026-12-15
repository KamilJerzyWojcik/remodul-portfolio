param(
    [switch] $NoDb
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$logDir = Join-Path $repoRoot 'logs'

if (-not $NoDb) {
    & (Join-Path $PSScriptRoot 'infra-up.ps1')
}

$apiProject = Join-Path $repoRoot 'backend/src/Remodul.Api/Remodul.Api.csproj'
$frontendDir = Join-Path $repoRoot 'frontend'
$rootPackageLock = Join-Path $repoRoot 'package-lock.json'
$frontendVitePackage = Join-Path $repoRoot 'node_modules/vite/package.json'

if (-not (Test-Path $rootPackageLock) -or -not (Test-Path $frontendVitePackage)) {
    Write-Host "Frontend dependencies not installed."
    Write-Host "Run: npm ci"
    exit 1
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$backendOutLog = Join-Path $logDir 'backend-dev.out.log'
$backendErrLog = Join-Path $logDir 'backend-dev.err.log'
$workspaceOutLog = Join-Path $logDir 'web-workspaces-dev.out.log'
$workspaceErrLog = Join-Path $logDir 'web-workspaces-dev.err.log'
$frontendOutLog = Join-Path $logDir 'frontend-dev.out.log'
$frontendErrLog = Join-Path $logDir 'frontend-dev.err.log'

function Stop-TrackedProcess {
    param(
        $Process
    )

    if (-not $Process) {
        return
    }

    $Process.Refresh()
    if ($Process.HasExited) {
        return
    }

    Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue
}

foreach ($logFile in @($backendOutLog, $backendErrLog, $workspaceOutLog, $workspaceErrLog, $frontendOutLog, $frontendErrLog)) {
    Set-Content -Path $logFile -Value ''
}

Write-Host "Preparing shared web packages..."
& npm.cmd run ensure:web-workspaces

Write-Host "Starting backend (dotnet watch)..."
$apiProc = Start-Process -FilePath dotnet -ArgumentList @(
        'watch', 'run',
        '--project', $apiProject,
        '--launch-profile', 'http'
    ) -WorkingDirectory $repoRoot -RedirectStandardOutput $backendOutLog -RedirectStandardError $backendErrLog -PassThru

Write-Host "Starting shared web workspace watcher..."
$workspaceProc = Start-Process -FilePath npm.cmd -ArgumentList @('run', 'watch:web-workspaces') -WorkingDirectory $repoRoot -RedirectStandardOutput $workspaceOutLog -RedirectStandardError $workspaceErrLog -PassThru

Write-Host "Starting frontend (Vite)..."
$frontendCommand = 'npm.cmd run dev:raw --workspace frontend -- --strictPort'
$feProc = Start-Process -FilePath cmd.exe -ArgumentList @('/c', $frontendCommand) -WorkingDirectory $repoRoot -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrLog -PassThru

Write-Host "Dev servers running."
Write-Host "Frontend: http://localhost:5173"
Write-Host "Logs:"
Write-Host "  $backendOutLog"
Write-Host "  $backendErrLog"
Write-Host "  $workspaceOutLog"
Write-Host "  $workspaceErrLog"
Write-Host "  $frontendOutLog"
Write-Host "  $frontendErrLog"

$tailJobs = @(
    (Start-Job -Name 'dev-tail-backend-out' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[backend][out] $_" }
    } -ArgumentList $backendOutLog)
    (Start-Job -Name 'dev-tail-backend-err' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[backend][err] $_" }
    } -ArgumentList $backendErrLog)
    (Start-Job -Name 'dev-tail-workspaces-out' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[workspaces][out] $_" }
    } -ArgumentList $workspaceOutLog)
    (Start-Job -Name 'dev-tail-workspaces-err' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[workspaces][err] $_" }
    } -ArgumentList $workspaceErrLog)
    (Start-Job -Name 'dev-tail-frontend-out' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[frontend][out] $_" }
    } -ArgumentList $frontendOutLog)
    (Start-Job -Name 'dev-tail-frontend-err' -ScriptBlock {
        param($Path)
        Get-Content -Path $Path -Tail 0 -Wait | ForEach-Object { "[frontend][err] $_" }
    } -ArgumentList $frontendErrLog)
)

try {
    while ($true) {
        foreach ($job in $tailJobs) {
            Receive-Job -Job $job -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
        }

        $apiProc.Refresh()
        $workspaceProc.Refresh()
        $feProc.Refresh()

        if ($apiProc.HasExited -or $workspaceProc.HasExited -or $feProc.HasExited) {
            break
        }

        Start-Sleep -Milliseconds 250
    }
}
finally {
    foreach ($job in $tailJobs) {
        Stop-Job -Job $job -ErrorAction SilentlyContinue
        Receive-Job -Job $job -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
        Remove-Job -Job $job -Force -ErrorAction SilentlyContinue
    }

    Stop-TrackedProcess -Process $feProc
    Stop-TrackedProcess -Process $workspaceProc
    Stop-TrackedProcess -Process $apiProc
}

if ($apiProc.HasExited) {
    Write-Host "Backend process exited with code $($apiProc.ExitCode)."
}

if ($workspaceProc.HasExited) {
    Write-Host "Workspace watcher exited with code $($workspaceProc.ExitCode)."
}

if ($feProc.HasExited) {
    Write-Host "Frontend process exited with code $($feProc.ExitCode)."
}
