Param(
  [string]$ApiBaseUrl = "http://localhost:3100",
  [string]$WebBaseUrl = "http://localhost:3000",
  [string]$Email = "admin@lingua.com",
  [string]$Password = "Admin123!",
  [switch]$SkipSmoke,
  [int]$LocalDbPort = 55432
)

$ErrorActionPreference = "Stop"

function Test-Url($url) {
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 10
    return @{
      Ok = $true
      StatusCode = [int]$response.StatusCode
      Body = $response.Content
    }
  } catch {
    return @{
      Ok = $false
      StatusCode = 0
      Body = $_.Exception.Message
    }
  }
}

if (!(Test-Path ".env")) {
  powershell -ExecutionPolicy Bypass -File ".\scripts\setup-local-env.ps1"
}

$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:$LocalDbPort/linguamanager?schema=public"

Write-Host "Checking API on $ApiBaseUrl ..."
$apiCheck = Test-Url "$ApiBaseUrl/"
if (-not $apiCheck.Ok) {
  throw "API indisponible sur $ApiBaseUrl : $($apiCheck.Body). Lance d'abord 'npm run start:local' ou l'API manuellement."
}

Write-Host "Checking Web on $WebBaseUrl/login ..."
$webCheck = Test-Url "$WebBaseUrl/login"
if (-not $webCheck.Ok) {
  throw "Web indisponible sur $WebBaseUrl/login : $($webCheck.Body). Lance d'abord 'npm run start:local' ou le Web manuellement."
}

if (-not $SkipSmoke) {
  $env:API_BASE_URL = $ApiBaseUrl
  $env:SUPERADMIN_EMAIL = $Email
  $env:SUPERADMIN_PASSWORD = $Password
  $env:SMOKE_TRIGGER_BACKUP = "false"
  npm.cmd run smoke:superadmin
}

Write-Host "API OK:" $ApiBaseUrl
Write-Host "WEB OK:" "$WebBaseUrl/login"
Write-Host "Verification locale terminee."
