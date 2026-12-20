# Registers the daily Facebook schedule in Windows Task Scheduler, under the folder \ShopeePipeline\.
# Rerun after changing times in scheduler/schedule.json. Remove everything with: install_tasks.ps1 -Remove
#   powershell -NoProfile -ExecutionPolicy Bypass -File scheduler\install_tasks.ps1
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$folder = '\ShopeePipeline\'
$root = Split-Path -Parent $PSScriptRoot
$vbs = Join-Path $PSScriptRoot 'hidden.vbs'
$cfg = Get-Content (Join-Path $PSScriptRoot 'schedule.json') -Raw -Encoding UTF8 | ConvertFrom-Json

Get-ScheduledTask -TaskPath $folder -ErrorAction SilentlyContinue | ForEach-Object {
  Unregister-ScheduledTask -TaskName $_.TaskName -TaskPath $folder -Confirm:$false
}
if ($Remove) { Write-Output 'removed all \ShopeePipeline\ tasks'; return }

$user = "$env:USERDOMAIN\$env:USERNAME"
# Interactive: runs only while the user is logged on, because Chrome needs the desktop session.
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

function Add-Task($name, $time, $runArgs, $hours) {
  $action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`" $runArgs" -WorkingDirectory $root
  $trigger = New-ScheduledTaskTrigger -Daily -At $time
  $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours $hours) `
    -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $name -TaskPath $folder -Action $action -Trigger $trigger `
    -Settings $settings -Principal $principal | Out-Null
  Write-Output "  $time  $name"
}

Add-Task 'Prepare' $cfg.prepare_at 'prepare' 8
foreach ($t in $cfg.task_times) { Add-Task ('Slot-' + $t.Replace(':', '')) $t "slot $t" 2 }
Add-Task 'Summary' $cfg.summary_at 'summary' 1
Write-Output "registered in Task Scheduler folder $folder"
