Add-Type -AssemblyName System.Drawing
$assetDirectory = Join-Path $PSScriptRoot '..\assets'
New-Item -ItemType Directory -Path $assetDirectory -Force | Out-Null
$bitmap = [System.Drawing.Bitmap]::new(256,256)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::FromArgb(20,26,23))
$background = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(36,53,43))
$graphics.FillRectangle($background,20,20,216,216)
$pen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(186,215,197),9)
$graphics.DrawRectangle($pen,61,64,134,131)
$graphics.DrawLine($pen,61,105,195,105)
$graphics.DrawLine($pen,108,105,108,195)
$icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$stream = [System.IO.File]::Create((Join-Path $assetDirectory 'app.ico'))
$icon.Save($stream)
$stream.Dispose()
$graphics.Dispose()
$pen.Dispose()
$background.Dispose()
$bitmap.Dispose()
$icon.Dispose()
