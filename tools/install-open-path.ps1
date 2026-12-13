$ErrorActionPreference = 'Stop'

$script = Join-Path $PSScriptRoot 'open-path.ps1'
if (-not (Test-Path -LiteralPath $script)) {
  throw "open-path.ps1 not found: $script"
}

$root = 'HKCU:\Software\Classes\daylog-open'
$commandKey = Join-Path $root 'shell\open\command'

New-Item -Path $root -Force | Out-Null
Set-ItemProperty -Path $root -Name '(Default)' -Value 'URL:DayLog Open Path'
New-ItemProperty -Path $root -Name 'URL Protocol' -PropertyType String -Value '' -Force | Out-Null

New-Item -Path $commandKey -Force | Out-Null
$command = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '" "%1"'
Set-ItemProperty -Path $commandKey -Name '(Default)' -Value $command

Write-Host ''
Write-Host 'DayLog open-path protocol installed for the current user.' -ForegroundColor Green
Write-Host 'Shortcut clicks on local paths will now open Windows Explorer.' -ForegroundColor Green
Write-Host ''
Write-Host ('Handler: ' + $script)
Write-Host ''
