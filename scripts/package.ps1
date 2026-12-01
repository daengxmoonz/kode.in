# Builds dist/kode.in-<version>.zip for the Chrome Web Store (only runtime files; no dev/, tests/, scripts/).
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$version = (Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json).version
$dist = Join-Path $root 'dist'
$stage = Join-Path $dist 'stage'
Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $stage | Out-Null
foreach ($item in 'manifest.json', '_locales', 'icons', 'src', 'vendor', 'LICENSE') {
  Copy-Item -Recurse (Join-Path $root $item) $stage
}
$zip = Join-Path $dist "kode.in-$version.zip"
Remove-Item $zip -ErrorAction SilentlyContinue
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
Remove-Item -Recurse -Force $stage
Get-Item $zip | Select-Object Name, Length
