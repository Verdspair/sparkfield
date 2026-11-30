Param(
  [int]$Port = 3001,
  [switch]$SkipFirewall
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $RepoRoot

Write-Host "=== SparkField Windows 公网服务端一键初始化 ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "未检测到 Node.js，请先安装 Node.js 22 LTS (https://nodejs.org/)"
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  Write-Host "正在启用 corepack / pnpm..." -ForegroundColor Yellow
  corepack enable
  corepack prepare pnpm@12.18.0 --activate
}

$EnvFile = Join-Path $PSScriptRoot ".env"
if (-not (Test-Path $EnvFile)) {
  Copy-Item (Join-Path $PSScriptRoot "server.env.example") $EnvFile
  Write-Host "已生成配置文件：$EnvFile —— 请先填写 DATABASE_URL 与学校公网 IP 后再启动服务。" -ForegroundColor Yellow
}

Write-Host "[1/4] 安装项目依赖..." -ForegroundColor Green
pnpm install --frozen-lockfile

Write-Host "[2/4] 构建 Web 前端生产静态包 (供单端口托管)..." -ForegroundColor Green
pnpm --filter @app/client build

Write-Host "[3/4] 验证服务端与核心包类型检查..." -ForegroundColor Green
pnpm --filter @pkg/contracts typecheck
pnpm --filter @app/server typecheck

if (-not $SkipFirewall) {
  Write-Host "[4/4] 放行 Windows 防火墙 TCP 端口 $Port ..." -ForegroundColor Green
  try {
    New-NetFirewallRule -DisplayName "SparkField Server TCP $Port" -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -ErrorAction SilentlyContinue | Out-Null
    Write-Host "防火墙入站规则已配置完成。" -ForegroundColor Green
  } catch {
    Write-Warning "自动配置防火墙需要管理员权限；请手动在 Windows 防火墙入站规则中放行 TCP $Port。"
  }
}

Write-Host "初始化完成！请确认 deploy\windows\.env 中的 PostgreSQL 连接串后，运行 start-windows-server.bat 启动测试，或运行 install-windows-service.ps1 注册为开机自启服务。" -ForegroundColor Cyan
