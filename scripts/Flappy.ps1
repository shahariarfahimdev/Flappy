[CmdletBinding()]
param(
 [Parameter(Position=0,Mandatory=$true)]
 [ValidateSet('Install','Start','Stop','Restart','Status','Diagnostics','Backup','Restore','Key','Update','EnableStartup','DisableStartup','RunScheduled')]
 [string]$Action,
 [Parameter(Position=1)][string]$Snapshot
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$taskName='Flappy Personal AI'
if($PSVersionTable.PSEdition -eq "Core"){$env:FLAPPY_PWSH=Join-Path $PSHOME "pwsh.exe"}
Push-Location -LiteralPath $root
function Invoke-FlappyNode {
 param([string[]]$Arguments)
 & node.exe @Arguments
 if($LASTEXITCODE -ne 0){throw 'Flappy command failed.'}
}
function Invoke-FlappyNpm {
 param([string[]]$Arguments)
 & npm.cmd @Arguments
 if($LASTEXITCODE -ne 0){throw 'npm command failed.'}
}
function Test-FlappyOnline {
 & node.exe scripts/manage.mjs status | Out-Null
 return ($LASTEXITCODE -eq 0)
}
function Start-FlappyService {
 if(Test-FlappyOnline){Write-Output 'Flappy is already listening.';return}
 $portList=(& node.exe scripts/manage.mjs ports) -split ' '
 if($LASTEXITCODE -ne 0){throw 'Check .env ports.'}
 $listeners=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
 foreach($port in $portList){
  if($listeners.Port -contains [int]$port){throw "Port $port occupied. No process was stopped."}
 }
 if(!(Test-Path -LiteralPath 'dashboard\dist\index.html')){Invoke-FlappyNpm @('run','build')}
 $stamp=Get-Date -Format 'yyyyMMdd-HHmmss-fff'
 $proc=Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $root -ArgumentList 'agent.mjs' -WindowStyle Hidden -RedirectStandardOutput "$root\logs\$stamp.log" -RedirectStandardError "$root\logs\$stamp-error.log" -PassThru
 for($i=0;$i -lt 30;$i++){
  Start-Sleep -Milliseconds 450
  if($proc.HasExited){throw "Flappy exited. Check logs\$stamp-error.log."}
  if(Test-FlappyOnline){Invoke-FlappyNode @('scripts/manage.mjs','status');return}
 }
 throw 'Startup timed out. Inspect logs and status.'
}
function Stop-FlappyService {
 if(Test-FlappyOnline){Invoke-FlappyNode @('scripts/manage.mjs','stop')}else{Write-Output 'No listening Flappy instance detected.'}
}
try{
 [void](New-Item -ItemType Directory -Force -Path 'logs')
 switch($Action){
  'Install' {
   if((Test-Path -LiteralPath 'runtime\control.private') -and (Test-Path -LiteralPath 'node_modules\dotenv') -and (Test-FlappyOnline)){throw 'Stop Flappy before installing.'}
   if(!(Test-Path -LiteralPath 'looi-agent-sdk-0.1.0-preview.6.tgz')){throw 'Restore the original SDK archive first.'}
   if(!(Test-Path -LiteralPath '.env')){Copy-Item -LiteralPath '.env.example' -Destination '.env'}
   Invoke-FlappyNpm @('ci','--ignore-scripts','--no-fund')
   Invoke-FlappyNpm @('run','build')
   Invoke-FlappyNpm @('test')
  }
  'Start' {Start-FlappyService}
  'Stop' {Stop-FlappyService}
  'Restart' {Stop-FlappyService;Start-FlappyService}
  'Status' {
   & node.exe scripts/manage.mjs status
   $task=Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
   if($task){Write-Output "Sign-in task $($task.State)"}else{Write-Output 'Sign-in task not detected.'}
  }
  'Diagnostics' {
   Invoke-FlappyNode @('scripts/manage.mjs','status')
   Invoke-FlappyNode @('node_modules/@looi/agent-sdk/bin/looi-agent.mjs','check','--config','agent-data/connect.looi-agent.json')
   $models=Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 5 -MaximumRedirection 0
   Write-Output "Ollama reachable. Model count $($models.models.Count)"
  }
  'Backup' {Invoke-FlappyNode @('scripts/manage.mjs','backup')}
  'Restore' {
   if($Snapshot -notmatch '^snapshot-[0-9]{13}\.sqlite$'){throw 'Supply a snapshot filename from backups.'}
   if((Read-Host 'Type RESTORE to replace live Flappy data') -ceq 'RESTORE'){Invoke-FlappyNode @('scripts/manage.mjs','restore',$Snapshot)}
  }
  'Key' {
   $value=(Get-Content -LiteralPath 'runtime\dashboard.key' -Raw).Trim()
   if($value -notmatch '^(?:[a-zA-Z0-9_-]{43}|(?:[a-z]{2,6}-){4}\d{4})$'){throw 'Invalid key file.'}
   Set-Clipboard -Value $value
   Write-Output 'Dashboard key copied. Paste it into the local unlock form and clear your clipboard.'
  }
  'Update' {
   if(Test-FlappyOnline){throw 'Stop Flappy before updating packages.'}
   Invoke-FlappyNpm @('update','--ignore-scripts')
   Invoke-FlappyNpm @('run','build')
   Invoke-FlappyNpm @('test')
   Invoke-FlappyNpm @('audit','--omit=dev')
  }
  'RunScheduled' {
   if(Test-FlappyOnline){exit 0}
   $stamp=Get-Date -Format 'yyyyMMdd-HHmmss-fff'
   $proc=Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $root -ArgumentList 'agent.mjs' -WindowStyle Hidden -RedirectStandardOutput "$root\logs\$stamp.log" -RedirectStandardError "$root\logs\$stamp-error.log" -Wait -PassThru
   exit $proc.ExitCode
  }
  'EnableStartup' {
   if((Read-Host 'Type ENABLE to start Flappy automatically at sign-in') -cne 'ENABLE'){return}
   $user=[Security.Principal.WindowsIdentity]::GetCurrent().Name
   $trigger=New-ScheduledTaskTrigger -AtLogOn -User $user
   $principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
   $settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
   $run=New-ScheduledTaskAction -Execute (Get-Process -Id $PID).Path -WorkingDirectory $root -Argument ('-NoProfile -WindowStyle Hidden -File "'+$PSCommandPath+'" RunScheduled')
   Register-ScheduledTask -TaskName $taskName -Action $run -Principal $principal -Trigger $trigger -Settings $settings -Description 'Flappy local control center'
  }
  'DisableStartup' {
   $task=Get-ScheduledTask -TaskName $taskName
   if($task.Actions.Arguments -notlike "*$PSCommandPath*"){throw 'Task belongs to another installation.'}
   Unregister-ScheduledTask -TaskName $taskName -Confirm
  }
 }
}finally{Pop-Location}
