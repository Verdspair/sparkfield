# SparkField · Linux 客户端构建与安装指南

## 一、云端一键编译（推荐）
在 GitHub **Actions → Build Linux Client (AppImage & deb) → Run workflow** 中填入目标服务器地址（如内网 `http://192.168.0.252:3001` 或公网地址），即可下载：
- **Debian / Ubuntu / Mint**：`SparkField_0.1.0_amd64.deb`
  ```bash
  sudo apt install ./SparkField_0.1.0_amd64.deb
  ```
- **通用 Linux 发行版（Arch / Fedora / openSUSE 等）**：`SparkField_0.1.0_amd64.AppImage`
  ```bash
  chmod +x SparkField_0.1.0_amd64.AppImage
  ./SparkField_0.1.0_amd64.AppImage
  ```

## 二、Linux 本机直接编译
```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libssl-dev libgtk-3-dev
VITE_DEFAULT_SERVER_URL=http://192.168.0.252:3001 pnpm --filter @app/client tauri build --bundles deb,appimage
```
