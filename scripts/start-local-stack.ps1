Param(
  [switch]$NoWeb,
  [switch]$NoApi,
  [switch]$SkipSeed,
  [int]$LocalDbPort = 55432,
  [int]$WebPort = 30020
)

$ErrorActionPreference = "Stop"

if (!(Test-Path ".env")) {
  & ".\scripts\setup-local-env.ps1"
}

& ".\scripts\start-local-db.ps1" -Port $LocalDbPort

$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:$LocalDbPort/linguamanager?schema=public"

Push-Location "apps/api"
try {
  Write-Host "Applying Prisma migrations on local database..."
  cmd /c "..\..\node_modules\.bin\prisma.cmd migrate deploy 2>&1"
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Prisma migrate deploy a echoue. Fallback vers db push pour compatibilite locale."
    cmd /c "..\..\node_modules\.bin\prisma.cmd db push --accept-data-loss --skip-generate 2>&1"
    if ($LASTEXITCODE -ne 0) {
      throw "Prisma schema synchronisation a echoue."
    }
  }

  if (-not $SkipSeed) {
    Write-Host "Seeding local database..."
    cmd /c "..\..\node_modules\.bin\prisma.cmd db seed 2>&1"
    if ($LASTEXITCODE -ne 0) {
      throw "Prisma seed a echoue."
    }
  }
}
finally {
  Pop-Location
}

if (-not $NoApi) {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PWD'; `$env:DATABASE_URL='postgresql://postgres@127.0.0.1:$LocalDbPort/linguamanager?schema=public'; `$env:DISABLE_BULLMQ='true'; `$env:FRONTEND_URL='http://localhost:$WebPort'; npm.cmd run start:dev --workspace=api"
}

if (-not $NoWeb) {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PWD'; `$env:PORT=$WebPort; npm.cmd run dev --workspace=web"
}

Write-Host "Local stack launch requested."
Write-Host "Open the web app on: http://localhost:$WebPort/login"
Write-Host "API base URL: http://localhost:3100/api"
Write-Host "Local PostgreSQL URL: $env:DATABASE_URL"
