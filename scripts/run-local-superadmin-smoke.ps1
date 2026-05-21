Param(
  [string]$ApiBaseUrl = "",
  [int]$ApiPort = 3110,
  [string]$Email = "admin@lingua.com",
  [string]$Password = "Admin123!",
  [int]$LocalDbPort = 55432
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($ApiBaseUrl)) {
  $ApiBaseUrl = "http://localhost:$ApiPort"
}

function Wait-HttpReady($Url, $TimeoutSeconds = 45) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
    }
  }

  return $false
}

if (!(Test-Path ".env")) {
  & ".\scripts\setup-local-env.ps1" -LocalDbPort $LocalDbPort
}

& ".\scripts\start-local-db.ps1" -Port $LocalDbPort

$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:$LocalDbPort/linguamanager?schema=public"
$env:DISABLE_BULLMQ = "true"

Push-Location "apps/api"
try {
  cmd /c "..\..\node_modules\.bin\prisma.cmd migrate deploy 2>&1"
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Prisma migrate deploy a echoue. Fallback vers db push."
    cmd /c "..\..\node_modules\.bin\prisma.cmd db push --accept-data-loss --skip-generate 2>&1"
    if ($LASTEXITCODE -ne 0) {
      throw "Prisma db push a echoue."
    }
  }

  cmd /c "..\..\node_modules\.bin\prisma.cmd db seed 2>&1"
  if ($LASTEXITCODE -ne 0) {
    throw "Prisma seed a echoue."
  }
}
finally {
  Pop-Location
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$apiOut = "apps/api/local-smoke-api-$timestamp.out.log"
$apiErr = "apps/api/local-smoke-api-$timestamp.err.log"

$apiCommand = "Set-Location '$PWD'; `$env:DATABASE_URL='postgresql://postgres@127.0.0.1:$LocalDbPort/linguamanager?schema=public'; `$env:DISABLE_BULLMQ='true'; `$env:PORT='$ApiPort'; npm.cmd run start --workspace=api"
$apiProcess = Start-Process powershell -ArgumentList "-NoProfile", "-Command", $apiCommand -RedirectStandardOutput $apiOut -RedirectStandardError $apiErr -PassThru
Write-Host "API logs: $apiOut / $apiErr"

try {
  if (-not (Wait-HttpReady "$ApiBaseUrl/")) {
    $outContent = if (Test-Path $apiOut) { Get-Content $apiOut -Raw } else { "" }
    $errContent = if (Test-Path $apiErr) { Get-Content $apiErr -Raw } else { "" }
    throw "API non prete sur $ApiBaseUrl.`nSTDOUT:`n$outContent`nSTDERR:`n$errContent"
  }

  $env:API_BASE_URL = $ApiBaseUrl
  $env:SUPERADMIN_EMAIL = $Email
  $env:SUPERADMIN_PASSWORD = $Password
  $env:SMOKE_TRIGGER_BACKUP = "false"

  npm.cmd run smoke:superadmin
  if ($LASTEXITCODE -ne 0) {
    throw "La smoke suite super admin a echoue."
  }
}
finally {
  if ($apiProcess -and -not $apiProcess.HasExited) {
    Stop-Process -Id $apiProcess.Id -Force
  }
}

Write-Host "Smoke locale super admin terminee avec succes."
