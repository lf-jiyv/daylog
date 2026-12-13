$ErrorActionPreference = 'Stop'

$root = 'HKCU:\Software\Classes\daylog-open'
if (Test-Path -LiteralPath $root) {
  Remove-Item -LiteralPath $root -Recurse -Force
  Write-Host 'DayLog open-path protocol removed.' -ForegroundColor Green
} else {
  Write-Host 'DayLog open-path protocol is not installed.'
}
