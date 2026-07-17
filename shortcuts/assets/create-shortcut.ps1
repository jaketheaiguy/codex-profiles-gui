$ProjectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
& node (Join-Path $ProjectRoot 'src\scripts\create-shortcut.js')
