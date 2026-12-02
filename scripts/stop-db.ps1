# Safely stops CampusTrack PostgreSQL container WITHOUT deleting the database volume or records
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "Stopping CampusTrack PostgreSQL container (preserving campustrack_pgdata volume)..." -ForegroundColor Cyan
docker compose stop db
Write-Host "PostgreSQL stopped safely. Existing database records remain preserved." -ForegroundColor Green
