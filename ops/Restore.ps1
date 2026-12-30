# Opens a backup. Without options it is for practising: the newest one goes into the database in Docker on this
# computer, opens in the browser, and is deleted again afterwards. On a bad day, follow RESTORE.md in this folder.
param(
  # Which backup. Without it, the newest one in the folder.
  [string] $File,
  [string] $Folder = 'C:\MoneyManagerBackups',
  # Asks for the address of another, empty database and restores into that one.
  [switch] $Elsewhere,
  # Only deletes what was restored for practising, in case the window was closed too early.
  [switch] $Forget
)
. (Join-Path $PSScriptRoot 'Shared.ps1')
$project = Split-Path $PSScriptRoot
$compose = @('compose', '--file', (Join-Path $project 'docker-compose.yml'))

function Remove-Practice {
  $drop = @('exec', '-T', 'db', 'mongosh', '--quiet', 'money_restored', '--eval', 'db.dropDatabase().ok')
  Invoke-Tool docker ($compose + $drop) | Out-Null
  if ($LASTEXITCODE) { throw 'The database in Docker is not running. Run "npm.cmd run db" in the Backend folder first.' }
  Write-Host 'The restored records are gone from this computer.'
}

# Starts the server with the restored records, on a port of its own, until somebody has seen enough.
function Show-Practice {
  $busy = (Get-NetTCPConnection -State Listen).LocalPort
  $port = 4081..4099 | Where-Object { $_ -notin $busy } | Select-Object -First 1
  $values = @{
    MONGODB_URI = 'mongodb://127.0.0.1:27180/money_restored?directConnection=true'
    PORT = "$port"
    # It is only for looking, so nothing in it goes to the AI service.
    AI_ENABLED = 'off'
  }
  $address = "http://127.0.0.1:$port"
  $server = $null
  try {
    foreach ($name in $values.Keys) { Set-Item "Env:$name" $values[$name] }
    $server = Start-Process node 'server.js' -WorkingDirectory (Join-Path $project 'Backend') -NoNewWindow -PassThru
    foreach ($try in 1..60) {
      if ($server.HasExited) { throw 'The server did not start. The reason is above.' }
      try {
        Invoke-WebRequest "$address/api/v1/health/ready" -UseBasicParsing -TimeoutSec 5 | Out-Null
        break
      }
      catch { Start-Sleep 1 }
    }
    Start-Process $address
    Write-Host "`nThe backup is open in the browser, at $address."
    Write-Host 'Sign in as yourself and compare Home, Plan and Reports with the real app. Nothing you do there reaches it.'
    Read-Host 'Press Enter once you have seen enough' | Out-Null
  }
  finally {
    if ($server -and -not $server.HasExited) { Stop-Process $server.Id -Force }
    foreach ($name in $values.Keys) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
  }
}

Start-Docker
if ($Forget) {
  Remove-Practice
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
  try { Show-Practice } finally { Remove-Practice }
}
exit $code
