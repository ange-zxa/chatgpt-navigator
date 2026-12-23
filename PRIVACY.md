# 隐私说明 / Privacy notes

适用于 v1.3.5。安装前请确认你接受以下数据处理方式。

- **访问范围**　扩展运行在 `chatgpt.com` 和 `chat.openai.com`。它在网页环境中包装 `fetch`，读取匹配的当前对话响应副本和页面上的提问，用于生成目录、预览和跳转。
- **网络请求**　扩展沿用原请求头和登录状态，向同一站点请求较早的消息。每轮最多追加 40 次分页请求。可按 Esc 停止。扩展不向开发者或第三方服务器上传聊天记录，没有分析或广告服务。
- **临时数据**　提问编号、位置和预览保存在页面内存中。每条预览最多保留 800 个字符。手动刷新会复用原请求对象，包括可能含有认证信息的请求头和凭据设置。每次匹配后暂存最多 5 分钟，切换对话或离开页面时清除该引用。扩展不将这些数据写入持久存储。
- **页面可见性**　扩展用 DOM 事件传递提问编号和预览，页面内其他脚本也能观察这些事件。请勿在不允许扩展访问的敏感对话中使用。
- **停用**　在 `chrome://extensions/` 中停用或移除扩展，再关闭或刷新已经打开的 ChatGPT 页面。

## English

The extension runs on `chatgpt.com` and `chat.openai.com`. It wraps the page's fetch function to read copies of matching conversation responses and reads rendered prompts for indexing, previews and navigation. It can make up to 40 additional same-origin page requests per pass using the original headers and session settings. Press Esc to stop. It sends no chats to the developer or third-party servers and includes no analytics or ads.

Prompt IDs, positions and previews (up to 800 characters each) stay in page memory. For manual refresh, the extension retains a reference to the original request, including potentially sensitive authentication headers and credential settings, for up to five minutes after a matching request. It clears that reference when switching conversations or leaving the page. The extension does not persist this data.

Other scripts on the page can observe DOM events carrying IDs and previews. Avoid using the extension where access to sensitive conversations is prohibited. To stop it, disable or remove it at `chrome://extensions/` and close or refresh existing ChatGPT tabs.
