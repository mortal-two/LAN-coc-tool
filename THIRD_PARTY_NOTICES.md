# 第三方组件与许可声明

本仓库根目录的 [`LICENSE`](LICENSE)（MIT）适用于本项目原创的代码与文档。第三方组件不因根目录许可证而被重新许可；它们保留各自的许可证、版权声明与条件。

分发或再发布本项目的发布包时，应同时保留：

- 根目录 `LICENSE`；
- 本文件；
- `LICENSES/` 下对应的完整许可证文本；
- 第三方文件原有的版权与许可头。

## Node.js v24.15.0

- 随包文件：`legacy/kp/node.exe`
- 用途：KP 端本机同步服务器运行时。
- 上游：Node.js Foundation / Node.js contributors。
- 许可证：Node.js 的整体许可采用 MIT；其内置的第三方组件另有各自许可。完整文本见 [`LICENSES/Node-v24.15.0.txt`](LICENSES/Node-v24.15.0.txt)，其中包含 Node.js 本体及内置组件的许可与声明。
- 官方来源：<https://nodejs.org/dist/v24.15.0/>
- 文件校验：本仓库中的 `node.exe` 与官方 `win-x64/node.exe` 的 SHA-256 完全一致：

```text
3331e1ffe19874215472217c5e94f5a0c6d8e18c4ac7111d3937aa0ad5e9b4a5
```

MIT 条件要求：在软件副本或实质性部分的分发中保留版权声明与许可声明。因此 `LICENSES/Node-v24.15.0.txt` 必须随二进制一起提供，不能只在本页面放一个链接。

## Electron 45.5.0

- 随桌面应用分发；桌面源码的依赖声明位于 `apps/desktop/package.json`。
- 用途：Windows 桌面窗口、Chromium 渲染器与内置 Node.js 运行时。
- 上游：Electron contributors / OpenJS Foundation。
- 许可证：MIT。完整文本见 [`LICENSES/Electron.txt`](LICENSES/Electron.txt)，并随安装包放在 `resources/licenses/Electron.txt`。
- 官方 npm 包：<https://registry.npmjs.org/electron/45.5.0>

Electron 包含 Chromium、V8 及其他开源组件，不因 Electron 的 MIT 许可证而重新许可。官方 Electron 分发包中的 Chromium 完整第三方声明 `LICENSES.chromium.html` 由 electron-builder 保留在安装目录中；V8 等组件的声明也包含在 Electron 官方许可证资料内。

## electron-updater 6.8.11 及其运行时依赖

- 用途：桌面应用检查、下载和安装 GitHub Releases 更新。
- 上游：electron-userland / electron-builder contributors。
- electron-updater 许可证：MIT，完整文本见 [`LICENSES/electron-updater.txt`](LICENSES/electron-updater.txt)。
- 运行时依赖包括 builder-util-runtime、fs-extra、js-yaml、lazy-val、lodash.escaperegexp、lodash.isequal、semver、tiny-typed-emitter 及其传递依赖；各组件保留自身许可证。
- 安装包内的 `resources/licenses/Runtime-Dependencies.txt` 汇总了打包时生产依赖树中各软件包的名称、版本、许可证声明及可获得的许可证原文。
- 官方 npm 包：<https://registry.npmjs.org/electron-updater/6.8.11>

## NSIS 3.0.4.1

- 用途：生成 Windows 安装与卸载程序。
- 上游：NSIS contributors。
- 许可证：Common Public License 1.0 等许可，完整声明见 [`LICENSES/NSIS.txt`](LICENSES/NSIS.txt)，并随安装包放在 `resources/licenses/NSIS.txt`。
- NSIS 是安装器构建工具，不嵌入应用界面；其插件与压缩组件还包含各自第三方声明，详见随附 COPYING。

## SheetJS Community Edition 0.18.5

- 随包文件：`legacy/kp/xlsx.full.min.js`、`legacy/pl/xlsx.full.min.js`、`legacy/ob/xlsx.full.min.js`、桌面应用中的 `src/renderer/xlsx.full.min.js`
- 用途：读取玩家导入的 Excel 角色卡。
- 上游：SheetJS LLC。
- 许可证：Apache License 2.0。完整文本与 SheetJS 版权声明见 [`LICENSES/SheetJS-0.18.5.txt`](LICENSES/SheetJS-0.18.5.txt)。
- 官方 npm 包：<https://registry.npmjs.org/xlsx/0.18.5>
- 文件校验：三份随包文件均与官方 npm 包中的 `dist/xlsx.full.min.js` 完全一致，SHA-256 为：

```text
c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99
```

分发时须提供 Apache-2.0 许可证副本，保留原有版权、归属与许可声明；修改文件时还须按许可证要求显著注明已修改。官方 npm 包未附带独立的 `NOTICE` 文件。

## 其他权利边界

MIT 与 Apache-2.0 都不授予第三方商标权。Call of Cthulhu 的名称、商标、规则内容，以及用户自行导入的模组、图片、文档等，不因本仓库的开源许可证而自动获得再发布授权。
