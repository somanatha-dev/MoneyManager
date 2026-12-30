# What the other scripts share. Install-Backup.ps1 puts a copy next to the script that runs every day.
$ErrorActionPreference = 'Stop'
$image = 'moneymanager-backup'

# Runs a program and gives back every line it says. Otherwise PowerShell takes a harmless remark for a failure.
function Invoke-Tool([string] $Program, [string[]] $Arguments, [string] $Typed) {
  $ErrorActionPreference = 'Continue'
  $run = { if ($Typed) { $Typed | & $Program @Arguments 2>&1 } else { & $Program @Arguments 2>&1 } }
  & $run | ForEach-Object { if ($_.Exception) { $_.Exception.Message } else { "$_" } } | Where-Object { $_.Trim() }
}

function Test-Docker {
  Invoke-Tool docker @('info') | Out-Null
  $LASTEXITCODE -eq 0
}
function Start-Docker {
  if (Test-Docker) { return }
  $program = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (-not (Test-Path $program)) { throw 'Docker Desktop is not installed.' }
  Start-Process $program
  foreach ($try in 1..60) {
    Start-Sleep 5
    if (Test-Docker) { return }
  }
  throw 'Docker Desktop did not start within five minutes.'
}

# Backups are checked with the code of the server, so this has to be done again when that changes.
function Build-Program([string] $Project) {
  $file = Join-Path $Project 'ops\Dockerfile'
  $said = Invoke-Tool docker @('build', '--quiet', '--file', $file, '--tag', $image, $Project)
  if ($LASTEXITCODE) { throw "Docker could not build the program for backups.`n" + ($said -join "`n") }
}
function Test-Program {
  Invoke-Tool docker @('image', 'inspect', $image) | Out-Null
  $LASTEXITCODE -eq 0
}

# Runs the container. The settings only exist as long as it does, and $Typed is never written down anywhere.
function Invoke-Container([hashtable] $Values, [string[]] $Command, [string] $Typed) {
  try {
    foreach ($name in $Values.Keys) { Set-Item "Env:$name" $Values[$name] }
    $file = Join-Path $PSScriptRoot 'docker-compose.backup.yml'
    $run = @('compose', '--progress', 'quiet', '--file', $file, 'run', '--rm', '-T', 'backup')
    Invoke-Tool docker ($run + $Command) $Typed
  }
  finally {
    foreach ($name in $Values.Keys) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
  }
}

# The newest backup is the last one by name, because the name is the date.
function Get-Backups([string] $Folder) {
  Get-ChildItem $Folder -Filter 'moneymanager-*.archive.gz.age' | Sort-Object Name
}

# Only this Windows account on this computer can read what Windows has scrambled.
function Unprotect-Text([string] $Scrambled) {
  (New-Object Net.NetworkCredential('', (ConvertTo-SecureString $Scrambled))).Password
}
function Read-Hidden([string] $Question) {
  (New-Object Net.NetworkCredential('', (Read-Host $Question -AsSecureString))).Password.Trim()
}
