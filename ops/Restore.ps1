# Opens a backup. Without options it is for practising: the newest one goes into the database in Docker on this computer.
# On a bad day, follow RESTORE.md in this folder.
param(
  # Which backup. Without it, the newest one in the folder.
  [string] $File,
  [string] $Folder = 'C:\MoneyManagerBackups',
  # Asks for the address of another, empty database and restores into that one.
  [switch] $Elsewhere,
  # Deletes what was restored for practising.
  [switch] $Forget
)
. (Join-Path $PSScriptRoot 'Shared.ps1')
$project = Split-Path $PSScriptRoot
$compose = @('compose', '--file', (Join-Path $project 'docker-compose.yml'))

Start-Docker
if ($Forget) {
  $drop = @('exec', '-T', 'db', 'mongosh', '--quiet', 'money_restored', '--eval', 'db.dropDatabase().ok')
  Invoke-Tool docker ($compose + $drop) | Out-Null
  if ($LASTEXITCODE) { throw 'The database in Docker is not running. Run "npm.cmd run db" in the Backend folder first.' }
  Write-Host 'The restored records are gone from this computer.'
  exit 0
}
if (-not $File) {
  $File = (Get-Backups $Folder | Select-Object -Last 1).FullName
  if (-not $File) { throw "There is no backup in $Folder." }
}
$chosen = Get-Item $File
if (-not (Test-Program)) {
  Write-Host 'Building the program. This takes a few minutes...'
  Build-Program $project
}
if (-not $Elsewhere) {
  $said = Invoke-Tool docker ($compose + @('up', '-d', '--wait', 'db'))
  if ($LASTEXITCODE) { throw "The database in Docker did not start.`n" + ($said -join "`n") }
}

# A cloud folder may only have it online. Copying it first makes sure that all of it is here.
$place = Join-Path $env:TEMP "moneymanager-restore-$PID"
New-Item -ItemType Directory $place | Out-Null
try {
  Copy-Item $chosen.FullName $place
  Write-Host "Opening $($chosen.Name)"
  $values = @{ BACKUP_FOLDER = $place; BACKUP_NAME = $chosen.Name }
  if ($Elsewhere) { $values.DATABASE_URI = Read-Hidden 'Address of the empty database, with a user that may write' }
  $key = Read-Hidden 'The private key of your backups'
  Invoke-Container $values @('node', 'ops/restore.js') $key
  $code = $LASTEXITCODE
}
finally { Remove-Item $place -Recurse -Force }
if ($code -ne 1 -and -not $Elsewhere) {
  Write-Host "`nTo look at it, run these in the Backend folder and open http://127.0.0.1:4080:"
  Write-Host "  `$env:MONGODB_URI = 'mongodb://127.0.0.1:27180/money_restored?directConnection=true'"
  Write-Host '  npm.cmd start'
  Write-Host 'Afterwards close that window, and delete the restored records with: Restore.ps1 -Forget'
}
exit $code
