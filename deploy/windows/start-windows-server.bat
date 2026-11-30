@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
set "SCRIPT_DIR=%~dp0"
set "REPO_ROOT=%SCRIPT_DIR%..\.."
set "ENV_FILE=%SCRIPT_DIR%.env"

if not exist "%ENV_FILE%" (
  echo [ERROR] 未找到 %ENV_FILE%，请先复制 server.env.example 为 .env 并填写数据库连接串。
  pause
  exit /b 1
)

for /f "usebackq tokens=1,* delims==" %%A in ("%ENV_FILE%") do (
  set "LINE=%%A"
  if not "!LINE!"=="" if not "!LINE:~0,1!"=="#" (
    set "%%A=%%B"
  )
)

cd /d "%REPO_ROOT%"
echo [SparkField] Starting server on %HOST%:%PORT% (SPARKFIELD_SERVE_WEB=%SPARKFIELD_SERVE_WEB%)...
pnpm --filter @app/server exec tsx src/index.ts
pause
