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

$stdoutLog = "apps/api/runtime-school-workflows.log"
$stderrLog = "apps/api/runtime-school-workflows.err.log"
$resultFile = "runtime/smoke-school-workflows.json"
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
  $signupBody = @{
    schoolName = "Smoke School $suffix"
    city = "Yaounde"
    country = "Cameroun"
    firstName = "Smoke"
    lastName = "Admin$suffix"
    email = "smoke.$suffix@school.local"
    phone = "690$($suffix.Substring($suffix.Length - 6))"
    password = "Admin123!"
    acceptedTerms = $true
  } | ConvertTo-Json

  $signup = Invoke-RestMethod -Method Post -Uri "$ApiBaseUrl/auth/signup" -ContentType "application/json" -Body $signupBody
  if (-not $signup.verificationUrl) {
    throw "Signup did not return a verification URL"
  }

  $token = ([System.Uri]$signup.verificationUrl).Query.Replace("?token=", "")
  $verified = Invoke-RestMethod -Method Get -Uri "$ApiBaseUrl/auth/verify-email?token=$token"
  $headers = @{ Authorization = "Bearer $($verified.access_token)" }

  $school = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school"
  $configBefore = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/configuration"

  $schoolProfile = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/schools/my-school" -ContentType "application/json" -Body (@{
    address = "Quartier Bastos, Avenue Kennedy"
    phone = "+237677123456"
    contactEmail = "contact.$suffix@school.local"
    website = "https://smoke-school.example"
    city = "Yaounde"
    country = "Cameroun"
  } | ConvertTo-Json)

  $languages = @(
    @{ id = "ALLEMAND"; name = "Allemand"; levels = @("A1","A2","B1","B2","C1","C2"); active = $true },
    @{ id = "ANGLAIS"; name = "Anglais"; levels = @("A1","A2","B1","B2"); active = $true },
    @{ id = "ESPAGNOL"; name = "Espagnol"; levels = @("A1","A2","B1","B2"); active = $true }
  )

  $configAfter = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/configuration" -ContentType "application/json" -Body (@{
    onboardingCompleted = $true
    languages = $languages
    documents = @{
      signatoryName = "Smoke Director"
      signatoryTitle = "Directrice"
      issuePlace = "Yaounde"
    }
  } | ConvertTo-Json -Depth 6)

  $onboarding = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/my-school/onboarding"

  $loginBody = @{
    email = "smoke.$suffix@school.local"
    password = "Admin123!"
    rememberMe = $true
  } | ConvertTo-Json
  $login = Invoke-RestMethod -Method Post -Uri "$ApiBaseUrl/auth/login" -ContentType "application/json" -Body $loginBody
  $headers = @{ Authorization = "Bearer $($login.access_token)" }

  $student = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/students" -ContentType "application/json" -Body (@{
    name = "Archive Test $suffix"
    firstName = "Archive"
    lastName = "Test$suffix"
    email = "archive.$suffix@test.local"
    phone = "691$($suffix.Substring($suffix.Length - 6))"
  } | ConvertTo-Json)

  $archived = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/students/$($student.id)/archive"
  $restored = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/students/$($student.id)/restore"

  $student2 = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/students" -ContentType "application/json" -Body (@{
    name = "Workflow Test $suffix"
    firstName = "Workflow"
    lastName = "Test$suffix"
    email = "workflow.$suffix@test.local"
    phone = "692$($suffix.Substring($suffix.Length - 6))"
  } | ConvertTo-Json)

  $enrollment = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/enrollments" -ContentType "application/json" -Body (@{
    studentId = $student2.id
    language = "Anglais"
    level = "A2"
    price = 10000
    totalPaid = 10000
    status = "EN_COURS"
    startDate = (Get-Date).ToString("o")
    endDate = (Get-Date).AddMonths(1).ToString("o")
  } | ConvertTo-Json)

  $suspended = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/enrollments/$($enrollment.id)/suspend" -ContentType "application/json" -Body (@{
    reason = "smoke runtime check"
  } | ConvertTo-Json)
  $reactivated = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/enrollments/$($enrollment.id)/reactivate"
  $completed = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/enrollments/$($enrollment.id)/complete"

  $batch = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/schools/$($school.id)/generated-documents/batch" -ContentType "application/json" -Body (@{
    type = "CERTIFICATE"
    enrollmentIds = @($enrollment.id)
    issueDate = (Get-Date).ToString("yyyy-MM-dd")
    comment = "smoke batch"
  } | ConvertTo-Json -Depth 5)

  $docId = $batch.generated[0].id
  $doc = Invoke-RestMethod -Headers $headers -Uri "$ApiBaseUrl/schools/$($school.id)/generated-documents/$docId"
  $docUpdated = Invoke-RestMethod -Method Patch -Headers $headers -Uri "$ApiBaseUrl/schools/$($school.id)/generated-documents/$docId/metadata" -ContentType "application/json" -Body (@{
    issueDate = (Get-Date).ToString("yyyy-MM-dd")
    issuePlace = "Yaounde Centre"
    signatoryName = "Smoke Director"
    signatoryTitle = "Directrice"
    comment = "smoke metadata update"
  } | ConvertTo-Json)
  $docSent = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/schools/$($school.id)/generated-documents/$docId/send" -ContentType "application/json" -Body (@{
    recipients = @("delivery.$suffix@test.local")
    subject = "Smoke document dispatch"
    message = "Verification du workflow d'envoi"
  } | ConvertTo-Json -Depth 4)
  $docRegenerated = Invoke-RestMethod -Method Post -Headers $headers -Uri "$ApiBaseUrl/schools/$($school.id)/generated-documents/$docId/regenerate"

  $result = [pscustomobject]@{
    apiPid = if ($proc) { $proc.Id } else { $null }
    schoolId = $school.id
    signupEmail = "smoke.$suffix@school.local"
    verificationWorked = [bool]$verified.access_token
    onboardingCompleted = $configAfter.onboardingCompleted
    languagesConfigured = $configAfter.languages.Count
    archiveStatus = $archived.status
    restoreStatus = $restored.status
    enrollmentSuspendStatus = $suspended.status
    enrollmentReactivateStatus = $reactivated.status
    enrollmentCompleteStatus = $completed.status
    batchGenerated = $batch.summary.generated
    documentNumber = $doc.number
    documentVerifyUrl = $doc.verifyUrl
    documentIssuePlace = $docUpdated.issuePlace
    documentSignatory = $docUpdated.signatoryName
    documentSentStatus = $docSent.status
    documentSentCount = $docSent.sentCount
    documentLastSentAt = $docSent.lastSentAt
    documentRegeneratedAt = $docRegenerated.lastRegeneratedAt
    onboardingProgress = "$($onboarding.progress.completed)/$($onboarding.progress.total)"
    onboardingWizardCompleted = $onboarding.wizardCompleted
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
