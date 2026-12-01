# Renders icons/kodein-{16,32,48,128}.png: the countdown arc and centre dot in Google blue, transparent background.
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $out | Out-Null
$blue = [System.Drawing.Color]::FromArgb(255, 26, 115, 232)

foreach ($size in 16, 32, 48, 128) {
  $S = 512
  $bmp = New-Object System.Drawing.Bitmap $S, $S
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)

  # Thicker strokes at small sizes so the mark stays readable in the toolbar.
  $stroke = if ($size -le 16) { 118 } elseif ($size -le 32) { 104 } else { 96 }
  $r = (512 - $stroke) / 2 - 8
  $pen = New-Object System.Drawing.Pen $blue, $stroke
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $g.DrawArc($pen, 256 - $r, 256 - $r, 2 * $r, 2 * $r, -90, 270)
  $dot = if ($size -le 16) { 66 } else { 56 }
  $brush = New-Object System.Drawing.SolidBrush $blue
  $g.FillEllipse($brush, 256 - $dot, 256 - $dot, 2 * $dot, 2 * $dot)

  $small = New-Object System.Drawing.Bitmap $size, $size
  $g2 = [System.Drawing.Graphics]::FromImage($small)
  $g2.InterpolationMode = 'HighQualityBicubic'
  $g2.SmoothingMode = 'AntiAlias'
  $g2.PixelOffsetMode = 'HighQuality'
  $g2.DrawImage($bmp, 0, 0, $size, $size)
  $small.Save((Join-Path $out "kodein-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g2.Dispose(); $small.Dispose(); $g.Dispose(); $bmp.Dispose()
}
Get-ChildItem $out | Select-Object Name, Length
