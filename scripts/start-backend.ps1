# Sets up (if needed), migrates, seeds demo users, and starts the Django backend server
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $ProjectRoot "backend"
$EnvFile = Join-Path $ProjectRoot ".env"

$BackendPort = "8002"
if (Test-Path $EnvFile) {
    $portLine = Get-Content $EnvFile | Where-Object { $_ -match "^BACKEND_PORT=" } | Select-Object -First 1
    if ($portLine) {
        $BackendPort = ($portLine -split "=", 2)[1].Trim()
    }
}

Set-Location $BackendDir

if (-not (Test-Path "venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Cyan
    python -m venv venv
}

Write-Host "Installing/verifying backend Python packages..." -ForegroundColor Cyan
& "venv\Scripts\pip.exe" install -r requirements.txt

Write-Host "Running Django database migrations..." -ForegroundColor Cyan
& "venv\Scripts\python.exe" manage.py migrate

Write-Host "Seeding default Admin, Faculty, and Student accounts (if missing)..." -ForegroundColor Cyan
& "venv\Scripts\python.exe" manage.py seed_demo_users

Write-Host "Starting Django API server at http://127.0.0.1:$BackendPort ..." -ForegroundColor Green
& "venv\Scripts\python.exe" manage.py runserver "127.0.0.1:$BackendPort"
