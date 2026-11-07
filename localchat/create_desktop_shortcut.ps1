$WshShell = New-Object -ComObject WScript.Shell
$desktopPath = [Environment]::GetFolderPath('Desktop')
$startMenuPath = [Environment]::GetFolderPath('Programs')

$projectDir = $PSScriptRoot
if (-not $projectDir) {
    $projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}
if (-not $projectDir) {
    $projectDir = (Get-Location).Path
}

$pywExe = (Get-Command pythonw -ErrorAction SilentlyContinue).Source
if (-not $pywExe) {
    $pywExe = "C:\Program Files\Python312\pythonw.exe"
}

$iconPath = Join-Path $projectDir "app_icon.ico"
$scriptPath = Join-Path $projectDir "run_app.pyw"

# 1. Desktop Shortcut
$desktopShortcutPath = Join-Path $desktopPath "Presy AI.lnk"
# Clean up old shortcuts if present
$oldShortcuts = @(
    (Join-Path $desktopPath "Presy.lnk"),
    (Join-Path $desktopPath "LocalChat.lnk"),
    (Join-Path $desktopPath "Talos.lnk")
)
foreach ($old in $oldShortcuts) {
    if (Test-Path $old) {
        Remove-Item -Path $old -Force -ErrorAction SilentlyContinue
    }
}

$shortcut = $WshShell.CreateShortcut($desktopShortcutPath)
$shortcut.TargetPath = $pywExe
$shortcut.Arguments = "`"$scriptPath`""
$shortcut.WorkingDirectory = $projectDir
$shortcut.Description = "Presy AI - Private Local AI Assistant"
if (Test-Path $iconPath) {
    $shortcut.IconLocation = "$iconPath,0"
}
$shortcut.Save()
Write-Output "Created Desktop Shortcut at: $desktopShortcutPath"

# 2. Start Menu Shortcut
if ($startMenuPath -and (Test-Path $startMenuPath)) {
    $startMenuShortcutPath = Join-Path $startMenuPath "Presy AI.lnk"
    $oldSmShortcuts = @(
        (Join-Path $startMenuPath "Presy.lnk"),
        (Join-Path $startMenuPath "LocalChat.lnk"),
        (Join-Path $startMenuPath "Talos.lnk")
    )
    foreach ($oldSm in $oldSmShortcuts) {
        if (Test-Path $oldSm) {
            Remove-Item -Path $oldSm -Force -ErrorAction SilentlyContinue
        }
    }
    $smShortcut = $WshShell.CreateShortcut($startMenuShortcutPath)
    $smShortcut.TargetPath = $pywExe
    $smShortcut.Arguments = "`"$scriptPath`""
    $smShortcut.WorkingDirectory = $projectDir
    $smShortcut.Description = "Presy AI - Private Local AI Assistant"
    if (Test-Path $iconPath) {
        $smShortcut.IconLocation = "$iconPath,0"
    }
    $smShortcut.Save()
    Write-Output "Created Start Menu Shortcut at: $startMenuShortcutPath"
}

# 3. Direct Desktop Batch Launcher
$desktopBatPath = Join-Path $desktopPath "Launch_Presy_AI.bat"
$oldDesktopBats = @(
    (Join-Path $desktopPath "Launch_Presy.bat"),
    (Join-Path $desktopPath "Launch_LocalChat.bat"),
    (Join-Path $desktopPath "Launch_Talos.bat")
)
foreach ($oldBat in $oldDesktopBats) {
    if (Test-Path $oldBat) {
        Remove-Item -Path $oldBat -Force -ErrorAction SilentlyContinue
    }
}

$batContent = "@echo off`r`ntitle Presy AI Desktop App`r`ncd /d `"$projectDir`"`r`necho Starting Presy AI Desktop App...`r`nstart `"`" pythonw.exe run_app.pyw`r`nexit`r`n"
Set-Content -Path $desktopBatPath -Value $batContent -Encoding Ascii
Write-Output "Created Desktop Batch Launcher at: $desktopBatPath"
