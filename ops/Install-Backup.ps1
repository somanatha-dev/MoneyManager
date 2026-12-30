# Sets up the daily backup, and makes the first one. Run it again after every new version of the server, or to change a
# setting: whatever is left empty stays as it was. See README.md in this folder.
param(
  [string] $Folder = 'C:\MoneyManagerBackups',
  [string] $At = '21:00',
  [string] $TaskName = 'MoneyManager backup',
  # Makes a new key, for when the old one is lost. Older backups still need the old one.
  [switch] $NewKey
)
. (Join-Path $PSScriptRoot 'Shared.ps1')

# Makes the two keys. The private one is shown once and never stored, and typing it in proves that it was kept.
function New-PublicKey {
  $run = @('run', '--rm', '--network', 'none', $image, 'age-keygen')
  $said = (Invoke-Tool docker $run) -join "`n"
  if ($said -notmatch '# public key: (age1[0-9a-z]{58})\s+(AGE-SECRET-KEY-1[0-9A-Z]{58})') {
    throw 'The key could not be made.'
  }
  $public, $private = $Matches[1], $Matches[2]
  Write-Host "`nThis is the key that opens your backups. Without it, all of them are worthless:`n"
  Write-Host "  $private`n" -ForegroundColor Yellow
  Write-Host 'Put it into your password manager, and also write it on paper. Do not save it on this computer,'
  Write-Host 'do not take a picture of it, and never paste it into a chat. It is not shown again.'
  Read-Host 'Press Enter once it is safe' | Out-Null
  Clear-Host
  while ($true) {
    if ((Read-Hidden 'Now copy it from there and paste it here, to check it') -eq $private) { return $public }
    Write-Host 'That is not the same key. Try again, or close this window and start over.'
  }
}

function Read-Database([string] $Old) {
  while ($true) {
    $typed = Read-Hidden 'Address of the database, with the user that may only read'
    if (-not $typed -and $Old) { return $Old }
    if ($typed -match '^mongodb(\+srv)?://[^/@]+@[^/]+/[^/?]+(\?|$)') {
      return ConvertTo-SecureString $typed -AsPlainText -Force | ConvertFrom-SecureString
    }
    Write-Host 'It has to look like mongodb+srv://backup:<password>@cluster.mongodb.net/<database>'
  }
}
function Read-Healthcheck([string] $Old) {
  while ($true) {
    $typed = (Read-Host 'Address of your check at healthchecks.io, or nothing').Trim().TrimEnd('/')
    if (-not $typed) { return $Old }
    if ($typed -match '^https://hc-ping\.com/[0-9a-zA-Z/_-]+$') { return $typed }
    Write-Host 'It begins with https://hc-ping.com/'
  }
}

# The second copy has to leave this computer. Windows can have a OneDrive folder without a program that uploads it, so
# that one is only offered while OneDrive is running.
function Read-Copies([string] $Old) {
  $offer = $Old
  if (-not $offer -and (Get-Process OneDrive -ErrorAction SilentlyContinue)) {
    $offer = Join-Path $env:OneDrive 'MoneyManagerBackups'
  }
  $question = 'Folder for the second copy, in a cloud or on another disk'
  if ($offer) { $question += ", or nothing for $offer" }
  while ($true) {
    $typed = (Read-Host $question).Trim().Trim('"').TrimEnd('\')
    if (-not $typed -and $offer) { return $offer }
    # The folder itself may be new, but the one that it is in has to be there already.
    $parent = if ($typed -match '^[A-Za-z]:\\.') { Split-Path $typed }
    if ($parent -and (Test-Path $parent) -and $typed -ne $Folder) { return $typed }
    Write-Host 'It has to look like G:\My Drive\MoneyManagerBackups, and G:\My Drive has to be there.'
  }
}

# Windows starts it every hour from the time given. So a backup that was missed, or that failed without the internet, is
# made up for within an hour. conhost keeps a black window from flashing up each time.
function Register-Backup([string] $Program) {
  $line = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$Program\Run-Backup.ps1`" " +
    "-Folder `"$Folder`" -Since $At"
  $daily = New-ScheduledTaskTrigger -Daily -At $At
  $hourly = @{ RepetitionInterval = New-TimeSpan -Hours 1; RepetitionDuration = New-TimeSpan -Days 1 }
  $daily.Repetition = (New-ScheduledTaskTrigger -Once -At $At @hourly).Repetition
  $rules = @{
    StartWhenAvailable = $true
    AllowStartIfOnBatteries = $true
    DontStopIfGoingOnBatteries = $true
    MultipleInstances = 'IgnoreNew'
    ExecutionTimeLimit = New-TimeSpan -Hours 1
  }
  $task = @{
    TaskName = $TaskName
    Description = 'Makes an encrypted backup of the MoneyManager database once a day. See ops/README.md in the project.'
    Action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument $line
    Trigger = $daily
    Settings = New-ScheduledTaskSettingsSet @rules
  }
  Register-ScheduledTask @task -Force | Out-Null
}

Write-Host 'Building the program. The first time takes a few minutes...'
Start-Docker
Build-Program (Split-Path $PSScriptRoot)

# The backup must not depend on what is being changed in the project, so it gets copies of its own.
$program = Join-Path $Folder 'program'
New-Item -ItemType Directory -Force $program | Out-Null
foreach ($name in 'Shared.ps1', 'Run-Backup.ps1', 'docker-compose.backup.yml') {
  Copy-Item (Join-Path $PSScriptRoot $name) $program
}

$file = Join-Path $Folder 'settings.json'
$old = if (Test-Path $file) { Get-Content $file -Raw | ConvertFrom-Json }
if ($old) { Write-Host 'Press Enter to keep a setting as it is.' }
[ordered] @{
  publicKey = if ($old -and -not $NewKey) { $old.publicKey } else { New-PublicKey }
  database = Read-Database $old.database
  healthcheck = Read-Healthcheck $old.healthcheck
  copies = Read-Copies $old.copies
} | ConvertTo-Json | Set-Content $file -Encoding UTF8

Write-Host "`nMaking the first backup..."
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $program 'Run-Backup.ps1') -Folder $Folder
if ($LASTEXITCODE -eq 1) { throw 'The first backup did not work. The reason is above. Run this again afterwards.' }
Register-Backup $program
Write-Host "`nDone. From now on there is one every day, from $At on, whenever this computer is on."
Write-Host "Backups: $Folder, and a copy in $((Get-Content $file -Raw | ConvertFrom-Json).copies)"
