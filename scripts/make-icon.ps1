# Draws the Orbit app icon and writes assets/app.ico with PNG entries for
# 16, 24, 32, 48, 64, 128 and 256 px. Same material as the in-app logo tile
# (--mat-logo-* in src/renderer/styles/01-materials.css): dark green surface
# with a local mint glow, a light bevel brighter at the top left, and a
# contrasting atom (long thin orbits, nucleus, satellite on the rising orbit;
# proportions of docs/design/orbit/02-welcome.png). Each size is drawn 4x
# larger and scaled down, so small sizes stay smooth.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/make-icon.ps1
Add-Type -AssemblyName System.Drawing
$assetDirectory = Join-Path $PSScriptRoot '..\assets'
New-Item -ItemType Directory -Path $assetDirectory -Force | Out-Null

function Rgb([int]$a, [int]$r, [int]$g, [int]$b) { [System.Drawing.Color]::FromArgb($a, $r, $g, $b) }

function New-RoundedPath([System.Drawing.RectangleF]$rect, [single]$radius) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $d = 2 * $radius
  $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
  $path.AddArc($rect.Right - $d, $rect.Y, $d, $d, 270, 90)
  $path.AddArc($rect.Right - $d, $rect.Bottom - $d, $d, $d, 0, 90)
  $path.AddArc($rect.X, $rect.Bottom - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Draw-Atom($g, [single]$c, [single]$s, [single]$tile, [System.Drawing.Color]$color, [single]$stroke, [single]$grow) {
  $pen = [System.Drawing.Pen]::new($color, $stroke + $grow)
  $brush = [System.Drawing.SolidBrush]::new($color)
  $rx = 0.36 * $tile; $ry = 0.14 * $tile
  foreach ($angle in 35, -35) {
    $state = $g.Save()
    $g.TranslateTransform($c, $c); $g.RotateTransform($angle)
    $g.DrawEllipse($pen, -$rx, -$ry, 2 * $rx, 2 * $ry)
    $g.Restore($state)
  }
  $r = 0.072 * $tile + $grow / 2
  $g.FillEllipse($brush, $c - $r, $c - $r, 2 * $r, 2 * $r)
  # Satellite at the end of the orbit rotated -35 degrees.
  $a = -35 * [Math]::PI / 180
  $sx = $c + $rx * [Math]::Cos($a); $sy = $c + $rx * [Math]::Sin($a)
  $sr = 0.045 * $tile + $grow / 2
  $g.FillEllipse($brush, $sx - $sr, $sy - $sr, 2 * $sr, 2 * $sr)
  $pen.Dispose(); $brush.Dispose()
}

function New-OrbitPng([int]$size) {
  $k = 4; $big = $size * $k
  $bitmap = [System.Drawing.Bitmap]::new($big, $big)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = $big / 256.0
  $small = $size -le 24
  $glowing = $size -ge 48

  # Tile: dark green surface, slightly lighter at the top left.
  $inset = if ($small) { 0.5 * $k } else { 10 * $s }
  $rect = [System.Drawing.RectangleF]::new($inset, $inset, $big - 2 * $inset, $big - 2 * $inset)
  $tile = $rect.Width
  $path = New-RoundedPath $rect (0.22 * $tile)
  $fill = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,
    (Rgb 255 17 40 32), (Rgb 255 6 11 12), 55.0)
  $g.FillPath($fill, $path)

  # Local mint glow in the middle of the surface.
  $glowPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $gw = 0.8 * $tile
  $glowPath.AddEllipse($big / 2 - $gw / 2, $big / 2 - $gw / 2, $gw, $gw)
  $glow = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPath)
  $glow.CenterColor = Rgb 70 47 179 154
  $glow.SurroundColors = @(Rgb 0 47 179 154)
  $g.SetClip($path)
  $g.FillPath($glow, $glowPath)
  $g.ResetClip()

  # Bevel: light mint at the top left fading to dark green at the bottom right.
  $bevelWidth = if ($small) { 1.4 * $k } else { [Math]::Max(1.2 * $k, 4 * $s) }
  $bevelBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,
    (Rgb 235 166 235 203), (Rgb 255 27 74 61), 50.0)
  $bevel = [System.Drawing.Pen]::new($bevelBrush, $bevelWidth)
  $g.DrawPath($bevel, $path)

  # Atom: a soft glow pass, then the crisp symbol.
  $stroke = if ($small) { 1.15 * $k } else { [Math]::Max(1.4 * $k, 0.021 * $tile) }
  $c = $big / 2.0
  if ($glowing) { Draw-Atom $g $c $s $tile (Rgb 38 119 240 198) $stroke (2 * $stroke) }
  Draw-Atom $g $c $s $tile (Rgb 255 170 242 206) $stroke 0

  $out = [System.Drawing.Bitmap]::new($size, $size)
  $h = [System.Drawing.Graphics]::FromImage($out)
  $h.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $h.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $h.DrawImage($bitmap, 0, 0, $size, $size)
  $stream = [System.IO.MemoryStream]::new()
  $out.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  foreach ($o in $g, $h, $bitmap, $out, $fill, $glow, $glowPath, $bevel, $bevelBrush, $path) { $o.Dispose() }
  return ,$stream.ToArray()
}

$sizes = 16, 24, 32, 48, 64, 128, 256
$images = @($sizes | ForEach-Object { , (New-OrbitPng $_) })
$out = [System.IO.File]::Create((Join-Path $assetDirectory 'app.ico'))
$w = [System.IO.BinaryWriter]::new($out)
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $dim = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
  $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
  $w.Write([UInt16]1); $w.Write([UInt16]32)
  $w.Write([UInt32]$images[$i].Length); $w.Write([UInt32]$offset)
  $offset += $images[$i].Length
}
foreach ($img in $images) { $w.Write($img) }
$w.Dispose()
Write-Output "Wrote assets/app.ico ($($sizes -join ', ') px)"
