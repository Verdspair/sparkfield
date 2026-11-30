# SparkField · 灵光之野｜学校 Windows 公网服务器部署与 Windows 客户端直连方案

## 一、推荐架构（单端口极简部署，零运维负担）

- **单端口全功能**：开启 `SPARKFIELD_SERVE_WEB=1` 后，SparkField 服务端（Fastify + Colyseus）在单一公网 TCP 端口（默认 `3001`）同时提供：
  1. 网页版客户端静态站点（`/`）
  2. REST API 与版本握手接口（`/api/*`、`/api/health`）
  3. 实时联机房间 WebSocket（`/matchmake/*`）
- **版本一致自动直连**：
  - **网页端**：浏览器访问 `http://<学校公网IP>:3001`（或 HTTPS 域名）即可同源直连，零配置。
  - **Windows / macOS / 移动安装版客户端**：构建时通过 `VITE_DEFAULT_SERVER_URL=http://<学校公网IP>:3001` 注入默认公网地址（不把私有 IP 写入公开仓库）。客户端启动后自动请求 `/api/health` 核验 `protocolVersion` 与 `minClientVersion`：**版本一致时静默自动直连，版本不一致时友好提示更新或切换服务器**。

## 二、在学校 Windows 公网服务器上的 5 分钟部署步骤

1. **安装基础免费开源软件**：
   - Node.js 22 LTS（Windows x64）
   - PostgreSQL 17 for Windows（安装后创建空数据库 `beyond_light_cone` 与专用账号）
2. **拷贝服务端部署包**（`SparkField-Server-Windows` 目录或 `git clone` 仓库）到服务器，例如 `C:\SparkField`。
3. **填写公网配置**：
   - 复制 `deploy\windows\server.env.example` 为 `deploy\windows\.env`；
   - 修改 `DATABASE_URL` 为本机 PG17 密码，将 `CORS_ORIGINS` 设为 `http://<学校公网IP>:3001`（若绑定域名则设为 `https://你的域名` 并改 `COOKIE_SECURE=true`）。
4. **管理员身份运行初始化脚本**（自动装依赖、构前端静态包、放行 Windows 防火墙端口 `3001`）：
   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\deploy\windows\setup-windows-server.ps1 -Port 3001
   ```
5. **前台测试启动并验证公网可达**：
   - 双击 `deploy\windows\start-windows-server.bat`；
   - 浏览器打开 `http://<学校公网IP>:3001/api/health`，返回 `{"ok":true,"appVersion":"2.3.0","protocolVersion":"2.3.0","minClientVersion":"2.3.0"}` 即成功！
6. **注册 Windows 开机自启守护服务（崩溃 3 秒自动拉起）**：
   ```powershell
   .\deploy\windows\install-windows-service.ps1
   ```
7. **可选：绑定学校域名自动启用免费 HTTPS / WSS**：
   - 下载单文件免费开源 `caddy.exe`，参考 `deploy\windows\Caddyfile.example` 填写域名运行，即可自动申请并续签免费 TLS 证书。

## 三、构建原生 Windows 客户端安装包（`.exe` / `.msi`，默认直连学校公网服务器）

### 方式 A（推荐 · 免费开源 GitHub Actions 云端真机编译，无需本机装 Visual Studio）：
1. 打开仓库 GitHub 页面的 **Actions → Build Windows Client & Server**；
2. 点击 **Run workflow**，在 `default_server_url` 输入框填入学校公网服务器地址（如 `http://203.0.113.10:3001` 或 `https://sparkfield.school.edu.cn`）；
3. 等待约 5–8 分钟，在产物（Artifacts）中直接下载：
   - **`SparkField-Windows-Client`**（含官方原生 `SparkField_x64-setup.exe` NSIS 安装包与 `.msi` 安装包，已内置直连你的学校公网地址）；
   - **`SparkField-Windows-Server`**（免源码打包的 `SparkField-Server-Windows.zip` 服务端部署包）。

### 方式 B（在 Windows 电脑本地直接编译）：
```powershell
$env:VITE_DEFAULT_SERVER_URL = "http://<学校公网IP>:3001"
pnpm install --frozen-lockfile
pnpm --filter @app/client tauri build --bundles nsis,msi
```
产物位于 `apps\client\src-tauri\target\release\bundle\nsis\` 与 `msi\`。
