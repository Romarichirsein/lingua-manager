param(
  [Parameter(Mandatory = $true)]
  [string]$ApiBaseUrl,

  [Parameter(Mandatory = $true)]
  [string]$Email,

  [Parameter(Mandatory = $true)]
  [string]$Password,

  [switch]$TriggerBackup
)

$env:API_BASE_URL = $ApiBaseUrl
$env:SUPERADMIN_EMAIL = $Email
$env:SUPERADMIN_PASSWORD = $Password
$env:SMOKE_TRIGGER_BACKUP = if ($TriggerBackup) { "true" } else { "false" }

npm run smoke:superadmin

