# MissAV NoPause

一个极简 Chrome MV3 扩展，用于减少 MissAV / ThisAV 页面在失焦、切换窗口或点击页面其他区域时自动暂停播放的问题。

## 适用场景

- 视频开始播放后，切到其他窗口仍继续播放。
- 点击播放器外的页面区域时，不触发站点脚本的自动暂停。
- 屏蔽页面常见的 `visibilitychange`、`blur`、`pagehide` 等失焦暂停逻辑。

## 安装方式

新版官方 Chrome 已经不再可靠支持通过 `--load-extension` 启动参数加载本地扩展，因此推荐手动加载未打包扩展。

1. 下载或克隆本仓库。
2. 打开 Chrome，进入 `chrome://extensions/`。
3. 右上角打开「开发者模式」。
4. 点击「加载已解压的扩展程序」或 `Load unpacked`。
5. 选择本仓库根目录，也就是直接包含 `manifest.json` 的目录。
6. 确认扩展列表里出现 `MissAV NoPause`，并且开关处于开启状态。

## 使用方式

安装后不需要额外配置。用同一个 Chrome Profile 打开支持的网站，扩展会自动运行。

支持的域名：

- `https://missav.ai/*`
- `https://*.missav.ai/*`
- `https://missav.ws/*`
- `https://*.missav.ws/*`
- `https://missav.com/*`
- `https://*.missav.com/*`
- `https://thisav.com/*`
- `https://*.thisav.com/*`

## 工作原理

扩展在页面启动早期注入脚本，并做几件事：

- 将 `document.hidden`、`document.visibilityState`、`document.hasFocus()` 固定为前台可见状态。
- 阻止页面注册常见失焦暂停事件。
- 接管受保护视频元素的 `pause()` 调用。
- 只有当用户点击播放器明确的暂停/停止控制时，才认为是主动暂停。
- 如果页面脚本因为失焦或普通点击触发暂停，扩展会立即恢复播放。

## 隐私说明

本扩展不收集、不上传、不存储任何个人数据。

它不包含后端服务，不访问第三方 API，也不会读取浏览历史。代码只在声明匹配的站点页面内运行。

更详细说明见 [PRIVACY.md](./PRIVACY.md)。

## 开发与校验

本项目没有构建步骤，直接加载源码目录即可。

本地基础校验：

```powershell
node --check main.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json', 'utf8')); console.log('manifest ok')"
```

更新代码后，在 `chrome://extensions/` 里点击本扩展的「重新加载」按钮，再刷新目标页面测试。

## 版本记录

- `v1.0.2`：修复早期阻止页面注册失焦事件监听器导致播放器按钮初始化异常的问题。新版只在事件触发时捕获拦截，不再改写 `document.addEventListener` / `window.addEventListener`。
- `v1.0.1`：修复 `v1.0.0` 手动加载后可能影响 MissAV 视频开始播放的问题。此版本收窄注入范围，只注入主页面，并恢复播放器控件点击兼容逻辑。
- `v1.0.0`：首个开源版本。

## 许可证

[MIT License](./LICENSE)

## 免责声明

本项目只用于改善个人浏览器播放体验，不提供下载、搬运、破解、绕过付费或绕过 DRM 的能力。请遵守所在地区法律法规和目标网站的使用条款。
