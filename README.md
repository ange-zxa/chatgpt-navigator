# ChatGPT 提问导航

在 ChatGPT 网页左侧显示当前对话的提问列表。鼠标悬停在短横线上可以预览问题，点击即可跳转。当前阅读位置用较长的横线标出。

**v1.3.5 实验版** · 独立开发的 Chrome 扩展，与 OpenAI 无隶属关系。

## 安装

1. [下载插件 ZIP](./chatgpt-navigator-v1.3.5-experimental.zip) 并解压。也可以直接克隆本仓库。
2. 打开 Chrome 地址栏，输入 `chrome://extensions/`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择含有 `manifest.json` 的 [chatgpt-navigator](./chatgpt-navigator) 文件夹。
4. 刷新已打开的 ChatGPT 网页，进入一条已有提问的对话。

## 使用

- 打开对话后，插件尝试在后台分页加载历史提问。新提问追加到列表末尾。助手更新回答时不会重新开始分页。
- 左侧数字显示已找到的提问数。悬停可查看来源和加载状态。出现省略号时，点击数字或按 Esc 可停止后台加载。
- 点击数字会在原位置刷新目录，不滚动对话。只有点击提问横线才触发定位滚动。

## 隐私与限制

扩展在 `chatgpt.com` 和 `chat.openai.com` 上运行。它读取当前对话的网页内容和匹配的响应，并使用网页已有的登录状态向同一站点请求更早的消息。提问预览保存在页面内存中，页面内其他脚本也能观察传递预览的事件。扩展不会将对话上传至第三方服务。

分页依赖 ChatGPT 网页内部接口。已用模拟数据测试，真实网页上的历史记录可能不完整。编辑旧提问或切换回答分支后，可能需要刷新页面。详见[使用说明与请求限制](./chatgpt-navigator/README.md)。

## 本地测试

安装 Node.js 后在仓库根目录执行以下命令。测试使用独立浏览器和模拟页面，无需登录 ChatGPT。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
for test in tests/*.cjs; do node "$test" || exit 1; done
```

为支持手动刷新，插件在内存中暂存网页发出的当前对话请求（包含原请求头及凭据设置），最长 5 分钟，切换对话或离开页面时清除。不会写入磁盘。请求过期后，点击数字只刷新本地目录。
