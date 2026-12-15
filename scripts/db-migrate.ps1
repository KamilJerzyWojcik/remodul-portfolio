param(
    [switch] $SkipToolRestore
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$backendDir = Join-Path $repoRoot 'backend'
$apiProject = Join-Path $repoRoot 'backend/src/Remodul.Api/Remodul.Api.csproj'

Push-Location $backendDir
try {
    if (-not $SkipToolRestore.IsPresent) {
        dotnet tool restore
    }
    dotnet tool run dotnet-ef database update --project $apiProject --startup-project $apiProject
}
finally {
    Pop-Location
}
