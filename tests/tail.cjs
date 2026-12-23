const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const extension=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const page=await browser.newPage();
    const labels=['第一问','上一问','**新的问题**\n第二行','**新的问题**\n第二行'];
    const id=i=>'00000000-1111-2222-3333-'+String(i).padStart(12,'0');
    const bubble=i=>`<section data-turn-key="${id(i)}" style="height:560px">
      <div data-chatgpt-search-message-ids="${id(i)}">
        <div data-content-search-unit-key="${id(i)}:0:user">
          <div data-user-message-bubble>${i<2?labels[i]:'<strong>新的问题</strong><br>第二行'}</div>
        </div>
      </div>
    </section>`;
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.pathname.startsWith('/c/'))return r.fulfill({contentType:'text/html; charset=utf-8',body:
        '<main style="height:450px;overflow:auto">'+bubble(0)+bubble(1)+'</main>'});
      const n=Number(url.searchParams.get('count'));
      return r.fulfill({json:{messages:labels.slice(0,n).map((text,i)=>({id:id(i),author:{role:'user'},content:{parts:[text]}})),page_info:{has_previous_page:false}}});
    });
    await page.goto('https://chatgpt.com/c/tail');
    const rail=page.locator('#local-prompt-navigator'),buttons=rail.locator('nav button');
    const refresh=async n=>{
      await page.evaluate(n=>fetch('/backend-api/conversations/tail?count='+n).then(r=>r.json()).then(()=>true),n);
      await page.waitForTimeout(250);
    };
    await refresh(2);
    await buttons.last().click();
    await rail.locator('#scan').filter({hasText:/^2$/}).waitFor({timeout:2500});
    for(const i of [2,3]){
      await page.locator('main').evaluate((m,html)=>m.insertAdjacentHTML('beforeend',html),bubble(i));
      await buttons.nth(i).waitFor({timeout:1500});
      await refresh(i+1);
      assert.equal(await buttons.count(),i+1);
      for(const n of [i-1,i]){
        await buttons.nth(n).hover();
        assert.equal(await rail.locator('aside p').innerText(),labels[n]);
        await buttons.nth(n).click();
        await page.waitForFunction(i=>Math.abs(document.querySelectorAll('section')[i].getBoundingClientRect().top-75.5)<3,n,{timeout:2500});
      }
    }
    console.log('PASS: click last, append formatted prompt, keep previous and intentional repeats');
  } finally {await browser.close();}
})();
