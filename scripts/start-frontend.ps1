# Installs dependencies (if needed) and starts the React + Vite frontend
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $ProjectRoot "frontend"
Set-Location $FrontendDir

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing frontend npm packages..." -ForegroundColor Cyan
    npm install
}

Write-Host "Starting CampusTrack Frontend at http://127.0.0.1:5174 ..." -ForegroundColor Green
npm run dev
