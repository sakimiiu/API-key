# API 密钥仓 · PWA

把 API 密钥、站点链接、签到与生图标记、备注保存在**本机浏览器**的小仓库。
已改造成可安装的 PWA：断网也能打开、复制，数据不上传任何服务器。

每条密钥可以分别标记「能否签到」「能否生图」，顶部按「签到 / 生图」筛选，不再按日期记录签到状态。

> 原版是单个 `API key.html`，依赖 Tailwind CDN。现在已去掉一切外部依赖，样式、脚本、图标全部本地化。

---

## 目录结构

```
index.html                 单文件页面（样式、脚本已全部内联）
manifest.webmanifest       应用清单（安装到主屏幕用）
sw.js                      Service Worker（离线缓存 / 版本更新）
assets/app.css             旧版兼容用的源样式（index 不再引用）
assets/app.js              旧版兼容用的源脚本（index 不再引用）
assets/icons/              图标（192 / 512 / maskable / apple-touch / favicon）
.nojekyll                  让 GitHub Pages 原样发布文件
```

> 现在 `index.html` 自带全部样式和逻辑，更新时只要这个文件到位就能运行，不会再出现“新 HTML 配旧 app.js”的问题。

---

## 部署到 GitHub Pages

1. 新建一个仓库（免费账号需要 **Public** 仓库才能用 Pages）
2. 把本文件夹里的**全部文件**上传到仓库根目录（保持 `assets/` 目录结构）；最关键的是 `index.html` 和 `sw.js`
3. 仓库 → **Settings → Pages** → Source 选 `Deploy from a branch` → 分支 `main`、目录 `/ (root)` → Save
4. 等 1 分钟左右，打开 `https://<你的用户名>.github.io/<仓库名>/`
5. 手机浏览器打开后，用菜单或页面里的「安装到主屏幕」

> 部署后自动是 HTTPS，Service Worker 才能生效。**不要**直接双击 `index.html` 使用，`file://` 下无法安装、也无法离线缓存。

### 命令行上传（可选）

```bash
git init
git add .
git commit -m "API vault PWA"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

---

## 安装为 App

| 平台 | 操作 |
|---|---|
| iPhone / iPad（Safari） | 分享 → 添加到主屏幕 |
| Android（Chrome / Edge） | 地址栏安装图标，或菜单 → 安装应用 |
| 桌面 Chrome / Edge | 地址栏右侧安装图标 |

安装后以独立窗口运行，打开页面里的「设置 → 安装与离线」也能看到安装状态。

---

## 数据说明

- 数据保存在浏览器 `localStorage`，键名 `apiVaultData`（与旧版一致）
- 换浏览器、换设备、换域名都**不会**自动同步
- 清理浏览器数据 / 卸载 PWA 可能丢失，务必定期「设置 → 导出备份」
- 页面会尝试申请持久化存储，降低被浏览器自动清理的概率
- 备份文件是纯 JSON；旧版备份导入新版时，原来的「支持签到」会转成「可以签到」，生图标记默认关闭

### 从旧版迁移

旧版是本地文件（`file://`），和新网址不是同一个来源，数据不会自动带过去：

1. 打开旧版 `API key.html` → 设置 → **导出备份 (JSON)**
2. 打开新地址 → 设置 → **导入恢复** → 选择刚下载的 JSON
3. 确认记录完整后，旧文件可以留作备份

> 不要把含密钥的备份 JSON 提交到 GitHub。

---

## 更新版本

改完文件后，把 `sw.js` 第一行的 `VERSION` 改一下（例如 `v1.0.1`），再推送。
已经打开的用户会看到底部「发现新版本 → 立即更新」，刷新后生效。

---

## 本地预览

```bash
python -m http.server 8080
# 或
npx serve .
```

打开 <http://localhost:8080>（localhost 也允许 Service Worker）。

---

## 安全提醒

- 仓库里只有代码，没有任何密钥；密钥只在你自己的浏览器里
- 页面已加 `noindex`，避免被搜索引擎收录，但网址本身仍是公开的
- 公共电脑上不建议保存重要密钥

## 许可

MIT，见 [LICENSE](LICENSE)。
