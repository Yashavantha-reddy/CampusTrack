# Starts PostgreSQL in Docker Desktop using persistent volume 'campustrack_pgdata'
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "Starting CampusTrack PostgreSQL container..." -ForegroundColor Cyan
docker compose up -d db
if ($LASTEXITCODE -ne 0) {
    Write-Host "Failed to start PostgreSQL container. Check port availability in .env (POSTGRES_PORT)." -ForegroundColor Red
    exit 1
}

Write-Host "Waiting for PostgreSQL health check..." -ForegroundColor Yellow
$maxAttempts = 25
for ($i = 1; $i -le $maxAttempts; $i++) {
    $health = docker inspect --format "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}" campustrack_postgres 2>$null
    if ($health -eq "healthy") {
        Write-Host "PostgreSQL is healthy and ready!" -ForegroundColor Green
        exit 0
    }
    Start-Sleep -Seconds 2
}

Write-Host "PostgreSQL container started, but health check did not report 'healthy' yet. Run 'docker compose ps' to inspect." -ForegroundColor Red
exit 1
