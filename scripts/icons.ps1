# Renders icons/icon{16,32,48,128}.png: violet rounded square, white countdown arc and dot.
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $out | Out-Null

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

foreach ($size in 16, 32, 48, 128) {
  $S = 512
  $bmp = New-Object System.Drawing.Bitmap $S, $S
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)

  $pad = if ($size -le 16) { 0 } else { 16 }
  $rect = New-Object System.Drawing.RectangleF $pad, $pad, ($S - 2 * $pad), ($S - 2 * $pad)
  $path = New-RoundedPath $rect.X $rect.Y $rect.Width $rect.Height 132
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 160, 146, 255)), ([System.Drawing.Color]::FromArgb(255, 98, 78, 235)), 55
  $g.FillPath($brush, $path)

  $stroke = if ($size -le 16) { 64 } elseif ($size -le 32) { 54 } else { 46 }
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), $stroke
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $r = 128
  $g.DrawArc($pen, 256 - $r, 256 - $r, 2 * $r, 2 * $r, -90, 272)
  $dot = if ($size -le 16) { 50 } else { 42 }
  $g.FillEllipse([System.Drawing.Brushes]::White, 256 - $dot, 256 - $dot, 2 * $dot, 2 * $dot)

  $small = New-Object System.Drawing.Bitmap $size, $size
  $g2 = [System.Drawing.Graphics]::FromImage($small)
  $g2.InterpolationMode = 'HighQualityBicubic'
  $g2.SmoothingMode = 'AntiAlias'
  $g2.PixelOffsetMode = 'HighQuality'
  $g2.DrawImage($bmp, 0, 0, $size, $size)
  $small.Save((Join-Path $out "icon$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g2.Dispose(); $small.Dispose(); $g.Dispose(); $bmp.Dispose()
}
Get-ChildItem $out | Select-Object Name, Length
