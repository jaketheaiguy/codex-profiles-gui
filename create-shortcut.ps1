# PowerShell Script to Create Start Menu Shortcut for Codex Profile Manager

$AppTitle = "Codex Profile Manager"
$TargetDir = "X:\Projects\codex-profiles"
$ElectronExe = "$TargetDir\node_modules\electron\dist\electron.exe"
$ShortcutPath = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$AppTitle.lnk"
$PngIconPath = "$TargetDir\icon.png"
$TempPngPath = "$TargetDir\icon-256.png"
$IcoIconPath = "$TargetDir\icon.ico"

# Check if electron exists
if (-not (Test-Path $ElectronExe)) {
    Write-Error "Electron executable not found at $ElectronExe. Please make sure npm install has run."
    exit 1
}

# 1. Clean up existing shortcut if it exists
if (Test-Path $ShortcutPath) {
    Write-Host "Shortcut already exists. Deleting existing shortcut..."
    Remove-Item -Path $ShortcutPath -Force
}

# 2. Convert PNG to ICO if png is present (resizing it to 256x256 first)
$IconSource = "$ElectronExe, 0"
if (Test-Path $PngIconPath) {
    Write-Host "icon.png found. Resizing and converting to transparent icon.ico..."
    try {
        Add-Type -AssemblyName System.Drawing
        
        # A. Load and resize image to exactly 256x256 (Windows maximum standard icon dimensions)
        $srcImage = [System.Drawing.Image]::FromFile($PngIconPath)
        $destImage = New-Object System.Drawing.Bitmap(256, 256)
        $graphics = [System.Drawing.Graphics]::FromImage($destImage)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($srcImage, 0, 0, 256, 256)
        
        # Save temp 256x256 PNG
        $destImage.Save($TempPngPath, [System.Drawing.Imaging.ImageFormat]::Png)
        
        # Free resources
        $graphics.Dispose()
        $destImage.Dispose()
        $srcImage.Dispose()

        # B. Read temp PNG bytes
        $pngBytes = [System.IO.File]::ReadAllBytes($TempPngPath)
        
        # C. Construct standard Windows ICO File (6-byte Header + 16-byte Directory Entry + PNG data)
        # Header: Reserved (00 00) + Type (01 00 = Icon) + Count (01 00 = 1 image)
        $header = [byte[]](0, 0, 1, 0, 1, 0)
        
        # Directory Entry: 
        # Width (00 = 256), Height (00 = 256), Color Palette (0), Reserved (0)
        # Planes (01 00 = 1), Bits Per Pixel (20 00 = 32-bit)
        # Size (4 bytes, little endian), Offset (22 = 16 00 00 00, little endian)
        $pngLength = $pngBytes.Length
        $sizeBytes = [System.BitConverter]::GetBytes($pngLength)
        $offsetBytes = [System.BitConverter]::GetBytes(22)
        
        $dirEntry = [byte[]](
            0, 0,          # Width, Height (0 means 256)
            0, 0,          # Color count, Reserved
            1, 0,          # Color planes (1)
            32, 0,         # Bits per pixel (32-bit for transparency)
            $sizeBytes[0], $sizeBytes[1], $sizeBytes[2], $sizeBytes[3],
            $offsetBytes[0], $offsetBytes[1], $offsetBytes[2], $offsetBytes[3]
        )
        
        # D. Write ICO file structure
        $fileStream = New-Object System.IO.FileStream($IcoIconPath, [System.IO.FileMode]::Create)
        $fileStream.Write($header, 0, $header.Length)
        $fileStream.Write($dirEntry, 0, $dirEntry.Length)
        $fileStream.Write($pngBytes, 0, $pngBytes.Length)
        $fileStream.Close()
        
        # E. Clean up temp PNG file
        Remove-Item $TempPngPath -Force
        
        Write-Host "Success: Generated 256x256 alpha-transparent icon.ico."
        $IconSource = $IcoIconPath
    } catch {
        Write-Warning "Could not convert icon.png to icon.ico. Falling back to default Electron icon. Details: $_"
        if (Test-Path $TempPngPath) { Remove-Item $TempPngPath -Force }
    }
}

# 3. Create shortcut using WScript COM Object
$Shell = New-Object -ComObject WScript.Shell
$Shortcut = $Shell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $ElectronExe
$Shortcut.Arguments = """$TargetDir"""
$Shortcut.WorkingDirectory = $TargetDir
$Shortcut.Description = "GUI Wrapper for codex-profiles"
$Shortcut.IconLocation = $IconSource
$Shortcut.Save()

Write-Host "Success! Shortcut created at: $ShortcutPath"
Write-Host "You can now search for '$AppTitle' in your Start Menu and choose 'Pin to taskbar'."
