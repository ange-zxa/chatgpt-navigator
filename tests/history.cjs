const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const extension=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const page=await browser.newPage();
    const requests=[];
    await page.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname;
      const id=path.split('/').pop();
      if(path.startsWith('/c/')) return r.fulfill({contentType:'text/html; charset=utf-8',body:`
        <script>fetch('/backend-api/conversation/${id}').then(r=>r.json()).then(()=>document.title='loaded')</script>
        <script src="/delay"></script>
        <main style="height:450px;overflow:auto"><div data-turn-key="b" style="height:3000px">${id==='history-only'?'': '<div data-user-message-bubble>当前</div>'}</div></main>`});
      if(path==='/delay') return new Promise(resolve=>setTimeout(resolve,350)).then(()=>r.fulfill({contentType:'text/javascript',body:'void 0'}));
      requests.push(path);
      const user=text=>({author:{role:'user'},content:{parts:[text]}});
      return r.fulfill({json:{current_node:'b',mapping:{
        a:{parent:id==='partial'?'missing':null,message:user('早期')},
        b:{parent:'a',message:user('当前')}
      }}});
    });
    for(const id of ['complete','partial','history-only']){
      await page.goto('https://chatgpt.com/c/'+id);
      const rail=page.locator('#local-prompt-navigator');
      await rail.waitFor({timeout:3000});
      await page.waitForTimeout(900);
      assert.equal(await page.title(),'loaded');
      assert.equal(await rail.locator('nav button').count(),id==='partial'?1:2);
      assert.equal(await page.locator('main').evaluate(e=>e.scrollTop),0);
    }
    assert.equal(requests.length,3);
    console.log('PASS: early response and incomplete branch fallback, history without rendered prompts');
  }finally{await browser.close();}
})();
