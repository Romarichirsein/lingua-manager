Param(
  [int]$Port = 55432,
  [string]$Database = "linguamanager",
  [string]$Username = "postgres"
)

$ErrorActionPreference = "Stop"

function Test-PortOpen($HostName, $TargetPort) {
  try {
    $socket = New-Object System.Net.Sockets.TcpClient
    $iar = $socket.BeginConnect($HostName, $TargetPort, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(1500, $false)
    if (-not $ok) {
      $socket.Close()
      return $false
    }
    $socket.EndConnect($iar)
    $socket.Close()
    return $true
  } catch {
    return $false
  }
}

$pgRoot = "C:\Program Files\PostgreSQL\18\bin"
$initdb = Join-Path $pgRoot "initdb.exe"
$pgCtl = Join-Path $pgRoot "pg_ctl.exe"
$createdb = Join-Path $pgRoot "createdb.exe"
$psql = Join-Path $pgRoot "psql.exe"

foreach ($required in @($initdb, $pgCtl, $createdb, $psql)) {
  if (!(Test-Path $required)) {
    throw "Binaire PostgreSQL introuvable: $required"
  }
}

$runtimeRoot = Join-Path $PSScriptRoot "..\runtime"
$dataDir = Join-Path $runtimeRoot "postgres-local"
$logFile = Join-Path $dataDir "postgres.log"
$configFile = Join-Path $dataDir "postgresql.conf"
$hbaFile = Join-Path $dataDir "pg_hba.conf"

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null

if (!(Test-Path (Join-Path $dataDir "PG_VERSION"))) {
  Write-Host "Initialisation de la base locale PostgreSQL dans $dataDir ..."
  & $initdb `
    "--pgdata=$dataDir" `
    "--username=$Username" `
    "--auth-local=trust" `
    "--auth-host=trust" `
    "--encoding=UTF8" `
    "--locale=C"

  if ($LASTEXITCODE -ne 0) {
    throw "initdb a echoue."
  }

  Add-Content -Path $configFile -Value ""
  Add-Content -Path $configFile -Value "# LinguaManager local development cluster"
  Add-Content -Path $configFile -Value "listen_addresses = '127.0.0.1'"
  Add-Content -Path $configFile -Value "port = $Port"
  Add-Content -Path $configFile -Value "max_connections = 100"

  Add-Content -Path $hbaFile -Value ""
  Add-Content -Path $hbaFile -Value "# LinguaManager local development overrides"
  Add-Content -Path $hbaFile -Value "host    all             all             127.0.0.1/32            trust"
  Add-Content -Path $hbaFile -Value "host    all             all             ::1/128                 trust"
}

if (-not (Test-PortOpen "127.0.0.1" $Port)) {
  Write-Host "Demarrage de PostgreSQL local sur le port $Port ..."
  & $pgCtl `
    "--pgdata=$dataDir" `
    "-l" $logFile `
    "-o" "-p $Port -h 127.0.0.1" `
    start

  if ($LASTEXITCODE -ne 0) {
    throw "pg_ctl start a echoue."
  }

  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $deadline) {
    if (Test-PortOpen "127.0.0.1" $Port) {
      break
    }
    Start-Sleep -Milliseconds 500
  }
}

if (-not (Test-PortOpen "127.0.0.1" $Port)) {
  throw "La base locale PostgreSQL n'ecoute pas sur 127.0.0.1:$Port."
}

$databaseExists = & $psql `
  "-h" "127.0.0.1" `
  "-p" "$Port" `
  "-U" $Username `
  "-d" "postgres" `
  "-tAc" "SELECT 1 FROM pg_database WHERE datname = '$Database';"

if ($LASTEXITCODE -ne 0) {
  throw "Impossible d'interroger la base locale PostgreSQL."
}

$databaseExistsValue = (($databaseExists | Out-String).Trim())

if ($databaseExistsValue -ne "1") {
  Write-Host "Creation de la base $Database ..."
  & $createdb "-h" "127.0.0.1" "-p" "$Port" "-U" $Username $Database
  if ($LASTEXITCODE -ne 0) {
    throw "createdb a echoue pour $Database."
  }
}

Write-Host "Base locale prete."
Write-Host "DATABASE_URL=postgresql://${Username}@127.0.0.1:${Port}/${Database}?schema=public"
