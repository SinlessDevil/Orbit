# Draws the Orbit brand mark (nucleus, two crossing orbits, satellite) and
# writes assets/app.ico with PNG entries for 16, 24, 32, 48, 64, 128 and 256 px.
# Colors follow src/renderer/styles/00-tokens.css (--gray-02, --green-03/05/15).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/make-icon.ps1
Add-Type -AssemblyName System.Drawing
$assetDirectory = Join-Path $PSScriptRoot '..\assets'
New-Item -ItemType Directory -Path $assetDirectory -Force | Out-Null

function New-OrbitPng([int]$size) {
  $bitmap = [System.Drawing.Bitmap]::new($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = $size / 256.0

  # Rounded tile with a dark navy-to-green gradient and a thin mint border.
  $inset = [Math]::Max(1, 8 * $s); $radius = 56 * $s
  $rect = [System.Drawing.RectangleF]::new($inset, $inset, $size - 2 * $inset, $size - 2 * $inset)
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $d = 2 * $radius
  $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
  $path.AddArc($rect.Right - $d, $rect.Y, $d, $d, 270, 90)
  $path.AddArc($rect.Right - $d, $rect.Bottom - $d, $d, $d, 0, 90)
  $path.AddArc($rect.X, $rect.Bottom - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $fill = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,
    [System.Drawing.Color]::FromArgb(17, 44, 37), [System.Drawing.Color]::FromArgb(10, 13, 18), 60.0)
  $g.FillPath($fill, $path)
  $border = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(27, 74, 61), [Math]::Max(1, 4 * $s))
  $g.DrawPath($border, $path)

  # Orbits, nucleus and satellite in mint (--green-15 #77f0c6).
  $mint = [System.Drawing.Color]::FromArgb(119, 240, 198)
  $pen = [System.Drawing.Pen]::new($mint, [Math]::Max(1.2, 12 * $s))
  $brush = [System.Drawing.SolidBrush]::new($mint)
  $c = $size / 2.0; $rx = 86 * $s; $ry = 40 * $s
  foreach ($angle in 35, -35) {
    $state = $g.Save()
    $g.TranslateTransform($c, $c); $g.RotateTransform($angle)
    $g.DrawEllipse($pen, -$rx, -$ry, 2 * $rx, 2 * $ry)
    $g.Restore($state)
  }
  $r = 22 * $s; $g.FillEllipse($brush, $c - $r, $c - $r, 2 * $r, 2 * $r)
  $sr = [Math]::Max(1.5, 14 * $s); $sx = $c + 63 * $s; $sy = $c - 57 * $s
  $g.FillEllipse($brush, $sx - $sr, $sy - $sr, 2 * $sr, 2 * $sr)

  $stream = [System.IO.MemoryStream]::new()
  $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  foreach ($o in $g, $bitmap, $fill, $border, $pen, $brush, $path) { $o.Dispose() }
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
