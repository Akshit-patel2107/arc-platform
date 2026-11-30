@echo off
setlocal
cd /d "%~dp0"
echo Starting ARC GitHub Auto-Sync Watcher...
node "%~dp0scripts\auto-commit.mjs" --watch
if errorlevel 1 (
  echo.
  echo Auto-Sync stopped with an error. Check the message above.
  pause
)
