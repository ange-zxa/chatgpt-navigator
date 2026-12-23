# ChatGPT 提问导航

[下载 v1.3.5 实验版](https://github.com/ange-zxa/chatgpt-navigator/releases/download/v1.3.5/chatgpt-navigator-v1.3.5.zip) · [发布说明](https://github.com/ange-zxa/chatgpt-navigator/releases/tag/v1.3.5) · [English](README.en.md)

在 ChatGPT 网页左侧，**悬停预览提问，点击跳回原文**。每条短横线对应一次提问，长横线标出当前阅读位置。新提问会追加到末尾。

![在模拟对话中阅读第 4 条回答，同时悬停预览第 6 条提问](preview.png)

*截图来自安装了本扩展的独立 Chrome 测试环境，对话为虚构示例。*

## 安装与更新

1. 下载上方的 `chatgpt-navigator-v1.3.5.zip`，解压到打算长期保留的位置。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，打开「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的 `chatgpt-navigator` 文件夹。
4. 刷新 ChatGPT 网页，打开一条已有提问的对话。

更新时用新版替换原目录中的文件，在扩展管理页点击「重新加载」，再刷新网页。若选择新目录，请先停用旧版，避免同时运行两份插件。手动安装的版本需要自行更新。

## 使用

| 操作 | 效果 |
| --- | --- |
| 悬停或用 Tab 聚焦横线 | 预览提问，点击或按回车跳转 |
| 悬停在数字上 | 查看提问数量、来源和加载状态 |
| 空闲时点击数字 | 原位刷新目录，无需滚动页面 |
| 加载或定位时按 Esc | 停止当前操作 |

**v1.3.5** 修复了点击最后一条导航后再提问，末尾可能出现两条不同格式预览的问题。主动发送两次相同内容仍保留两条记录。

## 隐私与限制

插件会读取当前对话，借用网页的登录状态向 ChatGPT 请求更早的消息。为支持手动刷新，当前请求及请求头会在内存中暂存最多 5 分钟。请在安装前阅读[隐私说明](PRIVACY.md)。

分页依赖网页内部接口，目录可能不完整。跳转到尚未加载的提问时，页面可能多次滚动。若切换回答分支后记录不符，请刷新网页。[查看详细说明](chatgpt-navigator/README.md)

[反馈问题](https://github.com/ange-zxa/chatgpt-navigator/issues/new)时请提供 Chrome 和插件版本、复现步骤及预期效果。请勿公开聊天原文、请求头、登录凭据或未打码截图。

## 测试

在安装了 Node.js 的环境中，从仓库根目录运行以下命令。测试使用独立浏览器和模拟对话，无需登录。

```sh
npm install --no-save --package-lock=false playwright@1.66.1
npx playwright install chromium
for test in tests/*.cjs; do node "$test" || exit 1; done
```

## 使用许可

[仅限非商业自用和自行修改](LICENSE)。未经另行书面授权，不得商用或另行分发原版及修改版。欢迎分享本仓库链接。

本项目由第三方独立开发，与 OpenAI 无隶属关系，未经其赞助或背书。
