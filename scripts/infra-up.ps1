$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$composeFile = Join-Path $repoRoot 'docker-compose.yml'

docker compose -f $composeFile up -d

$deadline = (Get-Date).AddSeconds(60)
while ($true) {
    try {
        docker compose -f $composeFile exec -T db pg_isready -U remodul -d remodul 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            break
        }
    }
    catch {
        # ignore and retry
    }

    if ((Get-Date) -gt $deadline) {
        throw "Postgres is not ready after 60 seconds."
    }

    Start-Sleep -Seconds 1
}
