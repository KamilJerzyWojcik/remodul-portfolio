param(
    [string] $Project = "backend/src/Remodul.Api/Remodul.Api.csproj",
    [string] $Configuration = "Debug",
    [switch] $SkipBuild,
    [switch] $VerifyOnly
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true

$projectPath = (Resolve-Path $Project).Path
$projectDirectory = Split-Path -Parent $projectPath
$playwrightScript = Join-Path $projectDirectory "bin\$Configuration\net9.0\playwright.ps1"

if (-not $SkipBuild) {
    dotnet build $projectPath -c $Configuration --nologo | Out-Host
}

if (-not (Test-Path $playwrightScript)) {
    throw "Playwright bootstrap script not found: $playwrightScript"
}

if (-not $VerifyOnly) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $playwrightScript install chromium
}

$browsersPath = if (-not [string]::IsNullOrWhiteSpace($env:PLAYWRIGHT_BROWSERS_PATH) -and $env:PLAYWRIGHT_BROWSERS_PATH -ne "0") {
    $env:PLAYWRIGHT_BROWSERS_PATH
}
else {
    Join-Path $env:USERPROFILE "AppData\Local\ms-playwright"
}

$chromiumInstall = Get-ChildItem $browsersPath -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -like "chromium-*" } |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1

if ($null -eq $chromiumInstall) {
    throw "Chromium browser install for backend Playwright was not found in $browsersPath"
}

Write-Host "Backend Playwright Chromium ready:"
Write-Host " project=$projectPath"
Write-Host " script=$playwrightScript"
Write-Host " browser=$($chromiumInstall.FullName)"
