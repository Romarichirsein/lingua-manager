Param(
  [switch]$Force
)

$ErrorActionPreference = "Stop"

$pgCtl = "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe"
$dataDir = Join-Path $PSScriptRoot "..\runtime\postgres-local"

if (!(Test-Path $pgCtl)) {
  throw "pg_ctl.exe introuvable."
}

if (!(Test-Path (Join-Path $dataDir "PG_VERSION"))) {
  Write-Host "Aucune base locale LinguaManager a arreter."
  exit 0
}

$mode = if ($Force) { "immediate" } else { "fast" }
& $pgCtl "--pgdata=$dataDir" "-m" $mode stop

if ($LASTEXITCODE -ne 0) {
  throw "Echec de l'arret de la base locale."
}

Write-Host "Base locale arretee."
