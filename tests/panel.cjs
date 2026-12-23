const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const extension = path.resolve(__dirname,'../chatgpt-navigator');
  const browser = await chromium.launchPersistentContext('', {
    channel:'chromium', headless:true, viewport:{width:1200,height:800},
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]
  });
  try {
    const page = await browser.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`
      <style>body{margin:0}main{display:flex}#thread{flex:1;overflow:auto;height:100vh}
      #panel{width:400px;height:100vh;overflow:auto}#toggle{position:fixed;right:8px;top:8px}</style>
      <main><section id="thread">${Array.from({length:15},(_,i)=>'<div style="height:400px" data-turn-key="t'+i+'"><div data-user-message-bubble>问题'+i+'</div></div>').join('')}</section>
      <aside id="panel" hidden><div data-turn-key="copy"><div data-user-message-bubble>引用的提问</div></div><div style="height:2600px"></div></aside></main>
      <button id="toggle" onclick="document.querySelector('#panel').toggleAttribute('hidden')">面板</button>`}));
    await page.goto('https://chatgpt.com/c/panel');
    const rail=page.locator('#local-prompt-navigator');
    await rail.waitFor({timeout:3000});
    const count=()=>rail.locator('nav button').count();
    assert.equal(await count(),15);
    await page.locator('#toggle').click();
    await page.locator('#panel').evaluate(e=>{e.scrollTop=330; e.querySelector("div").setAttribute("data-turn-key","preview");});
    await page.waitForTimeout(1000);
    assert.equal(await page.locator('#panel').isVisible(),true);
    assert.equal(await page.locator('#panel').evaluate(e=>e.scrollTop),330);
    assert.equal(await page.locator('#thread').evaluate(e=>e.scrollTop),0);
    assert.equal(await count(),15);
    await page.locator('#toggle').click();
    await page.locator('#panel').waitFor({state:'hidden'});
    console.log('PASS: panel open, independent scrolling, prompt count, close');
  } finally { await browser.close(); }
})();
