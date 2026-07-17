$ProjectRoot = Split-Path -Parent $PSScriptRoot
& node (Join-Path $ProjectRoot 'src\scripts\create-shortcut.js')
