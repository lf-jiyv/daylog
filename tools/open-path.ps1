param(
  [Parameter(Mandatory = $true)]
  [string]$Url
)

$ErrorActionPreference = 'Stop'

$raw = $Url -replace '(?i)^daylog-open:', ''
$path = [System.Uri]::UnescapeDataString($raw).Trim()
if ($path.Length -ge 2 -and $path.StartsWith('"') -and $path.EndsWith('"')) {
  $path = $path.Substring(1, $path.Length - 2)
}

if (-not (Test-Path -LiteralPath $path)) {
  exit 1
}

$item = Get-Item -LiteralPath $path
if ($item.PSIsContainer) {
  Start-Process -FilePath explorer.exe -ArgumentList ('"' + $item.FullName + '"')
} else {
  Start-Process -FilePath explorer.exe -ArgumentList ('/select,"' + $item.FullName + '"')
}
