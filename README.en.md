# ChatGPT Prompt Navigator

[Download v1.3.5 experimental](https://github.com/ange-zxa/chatgpt-navigator/releases/download/v1.3.5/chatgpt-navigator-v1.3.5.zip) · [Release notes](https://github.com/ange-zxa/chatgpt-navigator/releases/tag/v1.3.5) · [中文](README.md)

Hover over a mark on the left of a ChatGPT conversation to preview a prompt. Click to jump back to it. The longer mark tracks your reading position. The extension UI is in Chinese.

![The extension previewing the sixth prompt while the fourth answer is in view](preview.png)

*The extension is running in Chrome on a simulated page with fictional messages.*

## Install and update

1. Download `chatgpt-navigator-v1.3.5.zip` above. Extract it to a permanent location.
2. Open `chrome://extensions/` and enable Developer mode.
3. Choose **Load unpacked** and select the `chatgpt-navigator` folder containing `manifest.json`.
4. Refresh ChatGPT and open an existing conversation.

To update, replace the files in the same folder, reload the extension and refresh ChatGPT. Disable the previous copy if installing to a new folder. Updates are manual.

## Controls and limitations

- Hover or focus a mark with Tab. Click or press Enter to jump.
- Hover over the count to check the data source and progress. Click it while idle to refresh the index without scrolling. Press Esc to stop loading or jumping.
- Version 1.3.5 merges the live bubble and the saved prompt by message ID. Sending the same text twice still produces two entries.
- The index can be incomplete if ChatGPT changes its internal APIs. Jumping to unloaded turns may scroll several times. Reload the page after switching branches if the list looks stale.

## Privacy and terms

Read the [privacy notes](PRIVACY.md) before installing. The extension uses your existing ChatGPT session to request earlier messages. It temporarily retains a request, including its headers, in page memory for up to five minutes. [Report bugs](https://github.com/ange-zxa/chatgpt-navigator/issues/new) without sharing chat text, private screenshots, credentials or request headers.

[Noncommercial personal use and private modification only](LICENSE). Commercial use and redistribution of original or modified versions require separate written permission. Please share the repository link.

This is an independent extension. It is not affiliated with, sponsored by or endorsed by OpenAI.
