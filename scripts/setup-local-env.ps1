Param(
  [int]$LocalDbPort = 55432,
  [string]$LocalDbName = "linguamanager",
  [string]$LocalDbUser = "postgres"
)

$ErrorActionPreference = "Stop"

$rootEnv = ".env"
$apiEnv = "apps/api/.env"
$webEnv = "apps/web/.env.local"

$values = @{}

function Read-EnvFile($path) {
  if (!(Test-Path $path)) { return @{} }
  $map = @{}
  Get-Content $path | ForEach-Object {
    $line = $_.Trim()
    if ($line -eq "" -or $line.StartsWith("#")) { return }
    $parts = $line -split "=", 2
    if ($parts.Length -eq 2) {
      $key = $parts[0].Trim()
      $value = $parts[1].Trim().Trim('"')
      $map[$key] = $value
    }
  }
  return $map
}

$example = Read-EnvFile ".env.example"
$api = Read-EnvFile $apiEnv
$web = Read-EnvFile $webEnv

foreach ($source in @($example, $api, $web)) {
  foreach ($entry in $source.GetEnumerator()) {
    $values[$entry.Key] = $entry.Value
  }
}

if (-not $values.ContainsKey("FRONTEND_URL")) {
  $values["FRONTEND_URL"] = "http://localhost:3000"
}

if (-not $values.ContainsKey("NEXT_PUBLIC_API_URL")) {
  $values["NEXT_PUBLIC_API_URL"] = "http://localhost:3100/api"
}

$defaultLocalDatabaseUrl = "postgresql://${LocalDbUser}@127.0.0.1:${LocalDbPort}/${LocalDbName}?schema=public"
$existingDatabaseUrl = $values["DATABASE_URL"]
if (
  -not $existingDatabaseUrl `
  -or $existingDatabaseUrl -match "user:password@host:5432" `
  -or $existingDatabaseUrl -match "neon\.tech"
) {
  $values["DATABASE_URL"] = $defaultLocalDatabaseUrl
}

if (-not $values.ContainsKey("REDIS_HOST")) {
  $values["REDIS_HOST"] = "127.0.0.1"
}

if (-not $values.ContainsKey("REDIS_PORT")) {
  $values["REDIS_PORT"] = "6379"
}

if (-not $values.ContainsKey("STORAGE_PATH")) {
  $values["STORAGE_PATH"] = "./backups"
}

if (
  -not $values.ContainsKey("DISABLE_BULLMQ") `
  -or $values["DISABLE_BULLMQ"] -eq "false"
) {
  $values["DISABLE_BULLMQ"] = "true"
}

$orderedKeys = @(
  "DATABASE_URL",
  "JWT_SECRET",
  "JWT_EXPIRATION",
  "PORT",
  "FRONTEND_URL",
  "REDIS_HOST",
  "REDIS_PORT",
  "REDIS_PASSWORD",
  "DISABLE_BULLMQ",
  "PAYMENT_WEBHOOK_SECRET",
  "BILLING_WEBHOOK_SECRET_MTN",
  "BILLING_WEBHOOK_SECRET_ORANGE",
  "STORAGE_PATH",
  "STORAGE_PROVIDER",
  "STORAGE_BUCKET",
  "STORAGE_ENDPOINT",
  "STORAGE_REGION",
  "STORAGE_ACCESS_KEY_ID",
  "STORAGE_SECRET_ACCESS_KEY",
  "NEXT_PUBLIC_API_URL",
  "NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY"
)

$lines = foreach ($key in $orderedKeys) {
  if ($values.ContainsKey($key)) {
    "$key=""$($values[$key])"""
  }
}

Set-Content -Path $rootEnv -Value $lines -Encoding UTF8
Write-Host "Local root .env generated."
Write-Host "DATABASE_URL set to: $($values['DATABASE_URL'])"
