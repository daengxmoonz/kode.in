# Builds dist/kode.in-<version>.zip for the Chrome Web Store (only runtime files; no dev/, tests/, scripts/, store/).
# Entries use forward slashes (Compress-Archive in Windows PowerShell 5 writes backslashes, which break on Mac/Linux).
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json).version
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "kode.in-$version.zip"
Remove-Item $zip -ErrorAction SilentlyContinue

$files = foreach ($item in 'manifest.json', '_locales', 'icons', 'src', 'vendor', 'LICENSE') {
  $path = Join-Path $root $item
  if (Test-Path $path -PathType Container) { Get-ChildItem $path -Recurse -File } else { Get-Item $path }
}
$archive = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  foreach ($f in $files) {
    $name = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $f.FullName, $name, 'Optimal') | Out-Null
  }
} finally {
  $archive.Dispose()
}
Get-Item $zip | Select-Object Name, Length
