$stdoutLog = 'apps/api/runtime-school-workflows.log'
$stderrLog = 'apps/api/runtime-school-workflows.err.log'
if (Test-Path $stdoutLog) {
  Remove-Item $stdoutLog -Force
}
if (Test-Path $stderrLog) {
  Remove-Item $stderrLog -Force
}

$proc = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','start:prod','--workspace=api' -WorkingDirectory '.' -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru
$deadline = (Get-Date).AddSeconds(90)

do {
  Start-Sleep -Seconds 2
  try {
    $ping = Invoke-WebRequest -UseBasicParsing 'http://localhost:3100/' -TimeoutSec 5
    if ($ping.StatusCode -eq 200) {
      break
    }
  } catch {
  }
} while ((Get-Date) -lt $deadline)

if ((Get-Date) -ge $deadline) {
  throw 'API did not start in time'
}

$loginBody = @{ email = 'admin@adsinstitut.cm'; password = 'Admin123!' } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri 'http://localhost:3100/auth/login' -ContentType 'application/json' -Body $loginBody
$headers = @{ Authorization = "Bearer $($login.access_token)" }
$school = Invoke-RestMethod -Headers $headers -Uri 'http://localhost:3100/schools/my-school'
$suffix = Get-Date -Format 'yyyyMMddHHmmss'

$student = Invoke-RestMethod -Method Post -Headers $headers -Uri 'http://localhost:3100/students' -ContentType 'application/json' -Body (@{
  name = "Archive Test $suffix"
  firstName = 'Archive'
  lastName = "Test$suffix"
  email = "archive.$suffix@test.local"
  phone = "691$($suffix.Substring($suffix.Length - 6))"
} | ConvertTo-Json)

$archived = Invoke-RestMethod -Method Patch -Headers $headers -Uri "http://localhost:3100/students/$($student.id)/archive"
$restored = Invoke-RestMethod -Method Patch -Headers $headers -Uri "http://localhost:3100/students/$($student.id)/restore"

$student2 = Invoke-RestMethod -Method Post -Headers $headers -Uri 'http://localhost:3100/students' -ContentType 'application/json' -Body (@{
  name = "Workflow Test $suffix"
  firstName = 'Workflow'
  lastName = "Test$suffix"
  email = "workflow.$suffix@test.local"
  phone = "692$($suffix.Substring($suffix.Length - 6))"
} | ConvertTo-Json)

$enrollment = Invoke-RestMethod -Method Post -Headers $headers -Uri 'http://localhost:3100/enrollments' -ContentType 'application/json' -Body (@{
  studentId = $student2.id
  language = 'Anglais'
  level = 'A2'
  price = 10000
  totalPaid = 10000
  status = 'EN_COURS'
  startDate = (Get-Date).ToString('o')
  endDate = (Get-Date).AddMonths(1).ToString('o')
} | ConvertTo-Json)

$suspended = Invoke-RestMethod -Method Patch -Headers $headers -Uri "http://localhost:3100/enrollments/$($enrollment.id)/suspend" -ContentType 'application/json' -Body (@{
  reason = 'runtime check'
} | ConvertTo-Json)

$reactivated = Invoke-RestMethod -Method Patch -Headers $headers -Uri "http://localhost:3100/enrollments/$($enrollment.id)/reactivate"
$completed = Invoke-RestMethod -Method Patch -Headers $headers -Uri "http://localhost:3100/enrollments/$($enrollment.id)/complete"

$batch = Invoke-RestMethod -Method Post -Headers $headers -Uri "http://localhost:3100/schools/$($school.id)/generated-documents/batch" -ContentType 'application/json' -Body (@{
  type = 'CERTIFICATE'
  enrollmentIds = @($enrollment.id)
  issueDate = (Get-Date).ToString('yyyy-MM-dd')
  comment = 'runtime batch'
} | ConvertTo-Json)

$docId = $batch.generated[0].id
$doc = Invoke-RestMethod -Headers $headers -Uri "http://localhost:3100/schools/$($school.id)/generated-documents/$docId"

[pscustomobject]@{
  apiPid = $proc.Id
  studentArchiveStatus = $archived.status
  studentRestoreStatus = $restored.status
  enrollmentSuspendStatus = $suspended.status
  enrollmentReactivateStatus = $reactivated.status
  enrollmentCompleteStatus = $completed.status
  batchGenerated = $batch.summary.generated
  documentId = $doc.id
  documentNumber = $doc.number
  documentVerifyUrl = $doc.verifyUrl
} | ConvertTo-Json -Depth 5

Stop-Process -Id $proc.Id -Force
