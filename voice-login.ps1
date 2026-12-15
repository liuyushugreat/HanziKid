param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$shortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'HanziKid Voice.lnk'
$python = Join-Path $env:LOCALAPPDATA 'HanziKid\env\Scripts\pythonw.exe'
$server = Join-Path $PSScriptRoot 'voice_server.py'
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($shortcut)
if ((Test-Path -LiteralPath $shortcut) -and $link.Description -ne 'HanziKid local speech service') {
    throw 'The shortcut name is already in use.'
}
if ($Remove) {
    if (Test-Path -LiteralPath $shortcut) { Remove-Item -LiteralPath $shortcut }
    return
}
if (!(Test-Path -LiteralPath $python) -or !(Test-Path -LiteralPath $server)) {
    throw 'Install the HanziKid speech environment first.'
}
$link.TargetPath = $python
$link.Arguments = '-B "' + $server + '" --background'
$link.WorkingDirectory = $PSScriptRoot
$link.Description = 'HanziKid local speech service'
$link.Save()
try {
    $health = Invoke-RestMethod 'http://127.0.0.1:18765/health' -TimeoutSec 2
} catch { $health = $null }
if ($null -eq $health) {
    Start-Process -FilePath $python -ArgumentList $link.Arguments -WorkingDirectory $PSScriptRoot
}
Write-Output 'HanziKid voice login enabled for this user. No microphone is opened by the service.'
