param(
  [string]$ApiBaseUrl = "http://localhost:3100"
)

$ErrorActionPreference = "Stop"

function Test-ApiReady {
  param(
    [Parameter(Mandatory = $true)]
    [string]$BaseUrl
  )

  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/" -TimeoutSec 5
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  }
  catch {
    return $false
  }
}

$stdoutLog = "apps/api/runtime-school-team-import.log"
$stderrLog = "apps/api/runtime-school-team-import.err.log"
$resultFile = "runtime/smoke-school-team-import.json"
$apiUri = [System.Uri]$ApiBaseUrl
$apiPort = if ($apiUri.IsDefaultPort) { 80 } else { $apiUri.Port }
$proc = $null

if (Test-Path $stdoutLog) { Remove-Item $stdoutLog -Force }
if (Test-Path $stderrLog) { Remove-Item $stderrLog -Force }
if (Test-Path $resultFile) { Remove-Item $resultFile -Force }

if (-not (Test-ApiReady -BaseUrl $ApiBaseUrl)) {
  $command = "Set-Location '$PWD'; `$env:DISABLE_BULLMQ='true'; `$env:PORT='$apiPort'; npm.cmd run start --workspace=api"
  $proc = Start-Process powershell -ArgumentList "-NoProfile", "-Command", $command -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru
}

try {
  $deadline = (Get-Date).AddSeconds(180)
  do {
    Start-Sleep -Seconds 2
    if (Test-ApiReady -BaseUrl $ApiBaseUrl) {
      break
    }
  } while ((Get-Date) -lt $deadline)

  if (-not (Test-ApiReady -BaseUrl $ApiBaseUrl)) {
    throw "API did not start in time"
  }

  $suffix = Get-Date -Format "yyyyMMddHHmmss"
  $signupEmail = "teamimport.$suffix@school.local"
  $inviteEmail = "manager.$suffix@school.local"

  $signup = Invoke-RestMethod -Method Post -Uri "$ApiBaseUrl/auth/signup" -ContentType "application/json" -Body (@{
    schoolName = "Team Import Smoke $suffix"
    city = "Douala"
    country = "Cameroun"
    firstName = "Owner"
    lastName = "Smoke$suffix"
    email = $signupEmail
    phone = "693$($suffix.Substring($suffix.Length - 6))"
    password = "Admin123!"
    acceptedTerms = $true
  } | ConvertTo-Json)

  $token = ([System.Uri]$signup.verificationUrl).Query.Replace("?token=", "")
  $verified = Invoke-RestMethod -Method Get -Uri "$ApiBaseUrl/auth/verify-email?token=$token"
  $headers = @{ Authorization = "Bearer $($verified.access_token)" }

  $teamBefore = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/team"
  $initialOwner = $teamBefore.users | Where-Object { $_.isOwner -eq $true } | Select-Object -First 1

  $invited = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/users/invite" -ContentType "application/json" -Body (@{
    email = $inviteEmail
    role = "MANAGER"
    firstName = "Manager"
    lastName = "Smoke$suffix"
    permissions = @(
      "dashboard.view",
      "students.view",
      "students.create",
      "students.update",
      "enrollments.view",
      "enrollments.create",
      "enrollments.update",
      "payments.view",
      "payments.create"
    )
  } | ConvertTo-Json -Depth 4)

  $teamAfterInvite = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/team"
  $invitedFromTeam = $teamAfterInvite.users | Where-Object { $_.email -eq $inviteEmail } | Select-Object -First 1

  $promoted = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/users/$($invited.id)" -ContentType "application/json" -Body (@{
    role = "SCHOOL_ADMIN"
    makeOwner = $true
    isActive = $true
    permissions = @(
      "dashboard.view",
      "students.view",
      "students.create",
      "students.update",
      "students.delete",
      "enrollments.view",
      "enrollments.create",
      "enrollments.update",
      "enrollments.delete",
      "payments.view",
      "payments.create",
      "payments.update",
      "payments.delete",
      "teachers.view",
      "teachers.create",
      "teachers.update",
      "teachers.delete",
      "documents.view",
      "documents.generate",
      "documents.send",
      "reports.view",
      "reports.export",
      "settings.view",
      "settings.manage_users"
    )
  } | ConvertTo-Json -Depth 4)

  $teamAfterTransfer = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/team"
  $newOwner = $teamAfterTransfer.users | Where-Object { $_.id -eq $invited.id } | Select-Object -First 1
  $oldOwner = $teamAfterTransfer.users | Where-Object { $_.id -eq $initialOwner.id } | Select-Object -First 1

  $skipImport = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/students/bulk" -ContentType "application/json" -Body (@{
    students = @(
      @{
        firstName = "Import"
        lastName = "Alpha$suffix"
        name = "Import Alpha$suffix"
        email = "import.alpha.$suffix@test.local"
        phone = "694$($suffix.Substring($suffix.Length - 6))"
        status = "ACTIVE"
      },
      @{
        firstName = "Import"
        lastName = "AlphaDuplicate$suffix"
        name = "Import Alpha Duplicate$suffix"
        email = "import.alpha.$suffix@test.local"
        phone = "695$($suffix.Substring($suffix.Length - 6))"
        status = "ACTIVE"
      }
    )
    options = @{
      duplicateMode = "skip"
    }
  } | ConvertTo-Json -Depth 6)

  $updateImport = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/students/bulk" -ContentType "application/json" -Body (@{
    students = @(
      @{
        firstName = "Import"
        lastName = "Beta$suffix"
        name = "Import Beta$suffix"
        email = "import.alpha.$suffix@test.local"
        phone = "696$($suffix.Substring($suffix.Length - 6))"
        status = "INACTIVE"
      }
    )
    options = @{
      duplicateMode = "update"
    }
  } | ConvertTo-Json -Depth 6)

  $importedStudents = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/students?search=import.alpha.$suffix@test.local"
  $updatedStudent = $importedStudents | Select-Object -First 1

  $result = [pscustomobject]@{
    apiPid = if ($proc) { $proc.Id } else { $null }
    schoolEmail = $signupEmail
    initialOwnerUserId = $teamBefore.ownerUserId
    initialOwnerRoleLabel = $initialOwner.roleLabel
    invitedRoleLabel = $invited.roleLabel
    invitedFromTeamRoleLabel = $invitedFromTeam.roleLabel
    transferredOwnerUserId = $teamAfterTransfer.ownerUserId
    transferredOwnerRoleLabel = $newOwner.roleLabel
    previousOwnerIsOwner = $oldOwner.isOwner
    previousOwnerRoleLabel = $oldOwner.roleLabel
    skipImportCreated = $skipImport.importedCount
    skipImportSkipped = $skipImport.skippedCount
    updateImportUpdated = $updateImport.updatedCount
    updatedStudentName = $updatedStudent.name
    updatedStudentStatus = $updatedStudent.status
    updatedStudentPhone = $updatedStudent.phone
  } | ConvertTo-Json -Depth 6

  New-Item -ItemType Directory -Path (Split-Path $resultFile) -Force | Out-Null
  Set-Content -Path $resultFile -Value $result -Encoding UTF8
  Write-Output $result
}
finally {
  if ($proc -and !$proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
  }
}
