param(
  [string]$WebBaseUrl = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"

$stdoutLog = "apps/web/runtime-school-web.log"
$stderrLog = "apps/web/runtime-school-web.err.log"
$resultFile = "runtime/smoke-school-web.json"

if (Test-Path $stdoutLog) { Remove-Item $stdoutLog -Force }
if (Test-Path $stderrLog) { Remove-Item $stderrLog -Force }
if (Test-Path $resultFile) { Remove-Item $resultFile -Force }

$command = "Set-Location '$PWD/apps/web/.next/standalone/apps/web'; `$env:PORT='3000'; node server.js"
$proc = Start-Process powershell -ArgumentList "-NoProfile", "-Command", $command -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru

try {
  $deadline = (Get-Date).AddSeconds(60)
  do {
    Start-Sleep -Seconds 2
    try {
      $res = Invoke-WebRequest -UseBasicParsing "$WebBaseUrl/login" -TimeoutSec 10
      if ($res.StatusCode -eq 200) { break }
    } catch {
    }
  } while ((Get-Date) -lt $deadline)

  if ((Get-Date) -ge $deadline) {
    throw "Web did not start in time"
  }

  $routes = @(
    "/login",
    "/signup",
    "/verify-email",
    "/onboarding",
    "/dashboard/documents",
    "/dashboard/school-settings",
    "/dashboard/reports/financial",
    "/dashboard/enrollments/calendar",
    "/dashboard/teachers",
    "/dashboard/support"
  )

  $results = foreach ($route in $routes) {
    $res = Invoke-WebRequest -UseBasicParsing "$WebBaseUrl$route" -TimeoutSec 10
    [pscustomobject]@{
      route = $route
      status = $res.StatusCode
    }
  }

  $json = $results | ConvertTo-Json -Depth 4
  New-Item -ItemType Directory -Path (Split-Path $resultFile) -Force | Out-Null
  Set-Content -Path $resultFile -Value $json -Encoding UTF8
  Write-Output $json
}
finally {
  if ($proc -and !$proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
  }
}
