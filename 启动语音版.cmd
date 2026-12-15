@echo off
setlocal
cd /d "%~dp0"
set "VOICE=%LOCALAPPDATA%\HanziKid"
set "PY=%VOICE%\env\Scripts\python.exe"
if not exist "%PY%" goto setup
if not exist "%VOICE%\env\Lib\site-packages\silero_vad\data\silero_vad.onnx" goto setup
if exist "%VOICE%\sensevoice\model.int8.onnx" goto start
:setup
py -3.12 install-voice.py
if errorlevel 1 goto failed
:start
"%PY%" -c "import json,urllib.request as u; exit(json.load(u.urlopen('http://127.0.0.1:18765/health',timeout=2)).get('engine')!='HanziKid-SenseVoice')" 2>nul
if not errorlevel 1 (
  start "" "%~dp0game.html"
  exit /b 0
)
"%PY%" -B voice_server.py --open
if not errorlevel 1 exit /b 0
:failed
echo Please see README.md for setup instructions.
pause
exit /b 1
