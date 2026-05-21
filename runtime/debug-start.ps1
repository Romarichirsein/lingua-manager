$stdoutLog = 'apps/api/runtime-debug-doc.log'
$stderrLog = 'apps/api/runtime-debug-doc.err.log'
if (Test-Path $stdoutLog) { Remove-Item $stdoutLog -Force }
if (Test-Path $stderrLog) { Remove-Item $stderrLog -Force }
$command = "Set-Location '$PWD'; `$env:DISABLE_BULLMQ='true'; `$env:PORT='3110'; npm.cmd run start --workspace=api"
$proc = Start-Process powershell -ArgumentList '-NoProfile', '-Command', $command -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru
Write-Output $proc.Id
