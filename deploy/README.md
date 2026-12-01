# SparkField · 多平台客户端与服务端交付目录

本项目采用业内标准的 **单仓多端（Monorepo + Tauri 2 Unified Desktop & Mobile Host）** 结构：

```text
sparkfield/
├── apps/client/
│   ├── src/                   # 共享 React + Three.js PBR 前端（内置 5 档响应式与触控/键鼠双模交互）
│   └── src-tauri/             # 统一原生宿主（macOS / Windows / Linux / Android / iOS）
│       ├── Cargo.toml         # 统一 desktop + mobile (staticlib/cdylib/rlib)
│       ├── tauri.conf.json    # 全局 + Linux (.deb/.AppImage) + macOS + Windows + Android 基础配置
│       └── tauri.android.conf.json
├── deploy/
│   ├── windows/               # Windows 服务端单端口部署脚本与说明
│   ├── linux/                 # Linux 客户端（.deb / .AppImage）安装与构建说明
│   └── android/               # Android 客户端（.apk）安装、内网直连与签名说明
└── .github/workflows/
    ├── build-windows.yml      # Windows 客户端 (.exe/.msi) + 服务端一键构建
    ├── build-linux.yml        # Linux 客户端 (.deb/.AppImage) 一键构建
    └── build-android.yml      # Android 客户端 (.apk) 一键构建
```

所有安装版客户端均支持在构建时通过 `VITE_DEFAULT_SERVER_URL` 注入默认服务器地址，启动后自动核验 `/api/health` 协议版本号（`2.3.0`），版本一致即静默直连。
