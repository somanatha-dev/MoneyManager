# Makes one encrypted backup of the database, checks it and copies it to a cloud folder.
# Windows starts a copy of this every hour. It is only at work once a day, and otherwise stops at once.
param(
  [string] $Folder = 'C:\MoneyManagerBackups',
  # Stop if there is a backup since this time of the day. Without it, one is always made.
  [string] $Since
)
. (Join-Path $PSScriptRoot 'Shared.ps1')
$log = Join-Path $Folder 'backup.log'

function Write-Log([string] $Text) {
  Write-Output $Text
  Add-Content $log "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $Text" -Encoding UTF8
}

function Test-Done {
  if (-not $Since) { return $false }
  $now = Get-Date
  $begin = $now.Date + [timespan] $Since
  if ($begin -gt $now) { $begin = $begin.AddDays(-1) }
  foreach ($file in Get-Backups $Folder) {
    $made = [datetime]::ParseExact($file.Name.Substring(13, 15), 'yyyy-MM-ddTHHmm', $null)
    # One from the future, made while the clock was wrong, must not keep the others from being made.
    if ($made -ge $begin -and $made -le $now) { return $true }
  }
  return $false
}

# Also copies what could not be copied the last time.
function Copy-Backups([string] $Copies) {
  New-Item -ItemType Directory -Force $Copies | Out-Null
  foreach ($file in Get-Backups $Folder) {
    $copy = Join-Path $Copies $file.Name
    if ((Test-Path $copy) -and (Get-Item $copy).Length -eq $file.Length) { continue }
    Copy-Item $file.FullName $copy
    if ((Get-FileHash $copy).Hash -ne (Get-FileHash $file.FullName).Hash) { throw "The copy in $Copies is damaged." }
  }
  $last = Join-Path $Folder 'last.json'
  if (-not (Test-Path $last)) { return }
  foreach ($name in (Get-Content $last -Raw | ConvertFrom-Json).gone) {
    Remove-Item (Join-Path $Copies $name) -ErrorAction SilentlyContinue
  }
}

# healthchecks.io only hears that it worked or that it did not. It sends the email, also when it hears nothing.
function Send-Signal([string] $Address, [bool] $Good) {
  if (-not $Address) { return }
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  if (-not $Good) { $Address += '/fail' }
  foreach ($try in 1..3) {
    try {
      Invoke-WebRequest $Address -UseBasicParsing -TimeoutSec 20 | Out-Null
      return
    }
    catch { Start-Sleep 5 }
  }
  Write-Log 'healthchecks.io could not be told.'
}

if (Test-Done) { exit 0 }
$lock = New-Object Threading.Mutex($false, 'MoneyManagerBackup')
# The last one may have been stopped in the middle of it.
try { $free = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $free = $true }
if (-not $free) {
  Write-Output 'Another backup is being made right now.'
  exit 0
}

# 0: all is well. 2: there is a backup, but somebody should look at it. 1: there is none.
$code = 1
$settings = $null
try {
  $settings = Get-Content (Join-Path $Folder 'settings.json') -Raw | ConvertFrom-Json
  if ((New-Object IO.DriveInfo $Folder).AvailableFreeSpace -lt 1GB) { throw 'Less than 1 GB is free on this disk.' }
  Start-Docker
  if (-not (Test-Program)) { throw 'Docker does not have the program for backups any more. Run Install-Backup.ps1 again.' }
  $values = @{
    BACKUP_FOLDER = $Folder
    BACKUP_NAME = 'moneymanager-' + (Get-Date -Format 'yyyy-MM-ddTHHmm')
    DATABASE_URI = Unprotect-Text $settings.database
    AGE_PUBLIC_KEY = $settings.publicKey
  }
  Invoke-Container $values | ForEach-Object { Write-Log $_ }
  if ($LASTEXITCODE -in 0, 2) {
    $code = 2
    $well = $LASTEXITCODE -eq 0
    try { Copy-Backups $settings.copies }
    catch { throw "The backup is in $Folder, but could not be copied to $($settings.copies). $($_.Exception.Message)" }
    if ($well) { $code = 0 }
  }
}
catch { Write-Log $_.Exception.Message }
if ($code -eq 1) { Write-Log 'NO BACKUP WAS MADE.' }
Send-Signal $settings.healthcheck ($code -eq 0)

# A few lines a day, so this is most of a year.
$lines = @(Get-Content $log -Encoding UTF8)
if ($lines.Count -gt 1000) { $lines[-800..-1] | Set-Content $log -Encoding UTF8 }
$lock.ReleaseMutex()
exit $code
