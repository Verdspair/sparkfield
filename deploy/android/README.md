# SparkField · Android 客户端（手机 / 平板）构建与安装指南

## 一、移动端交互与适配特性
- 自动横屏沉浸式（`sensorLandscape`）+ 全面屏刘海安全区（`safe-area-inset-*`）避让；
- 触控单指点选棋子移动/换位 + 流畅单指拖拽（增大触控容差与防遮挡）；
- 手机小屏下对局左右侧栏自动折叠、商店一键收放、学习答题板自动切换护眼单栏抽屉；
- 已启用 `android:usesCleartextTraffic="true"` 支持校园内网 HTTP 服务器直连（公网部署 HTTPS 后自动无缝支持）。

## 二、云端一键编译可安装 APK（推荐）
在 GitHub **Actions → Build Android Client (APK) → Run workflow** 中填入目标服务器地址（如 `http://192.168.0.252:3001`），构建完成后在 Artifacts 下载 **`SparkField-Android-APK`**，传到安卓手机或平板直接安装即可。

## 三、本地直接编译（需 JDK 17 + Android SDK/NDK 27）
```bash
cd apps/client
pnpm exec tauri android init
VITE_DEFAULT_SERVER_URL=http://192.168.0.252:3001 pnpm exec tauri android build --apk --target aarch64 --debug --config src-tauri/tauri.android.conf.json
```
