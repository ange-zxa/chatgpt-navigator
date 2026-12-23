const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const extension=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const page=await browser.newPage();
    const requests=[];
    const user=n=>({id:'u'+n,author:{role:'user'},content:{parts:['问题 '+n]},create_time:n});
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.pathname.startsWith('/c/')) return r.fulfill({contentType:'text/html; charset=utf-8',body:`
        <main style="height:450px;overflow:auto"><div style="height:4000px">
          <section data-turn-key="u5"><div data-user-message-bubble>问题 5</div></section>
        </div></main><script>window.moves=0;document.querySelector('main').onscroll=()=>window.moves++;</script>`});
      const id=url.pathname.split('/')[3];
      const before=url.searchParams.get('before');
      requests.push([url.origin,url.pathname,before,r.request().method(),url.searchParams.get('num_turns')]);
      if(url.searchParams.has('refresh')) return r.fulfill({json:{conversation_id:id,
        messages:[user(5),...(url.searchParams.get('refresh')==='new'?[user(6)]:[]),
          {id:'answer',author:{role:'assistant'}}],has_more:true,next_cursor:'p1'}});
      if(id==='desktop' || id==='missing'){
        const messages=!before?[user(5)]:before==='p1'?[]:[user(3),user(4)];
        const page_info={has_previous_page:before!=='p2',start_cursor:id==='missing'?null:before?'p2':'p1'};
        return r.fulfill({json:{conversation_id:id,messages,page_info}});
      }
      if(!before) return r.fulfill({json:{conversation_id:id,messages:[user(4),user(5)],has_more:true,next_cursor:'p1'}});
      if(id==='limit') return r.fulfill({status:429,body:'limited'});
      if(id==='deny') return r.fulfill({status:403,body:'denied'});
      if(id==='cycle') return r.fulfill({json:{messages:[user(3)],next_cursor:'p1',has_more:true}});
      if(id==='unknown') return r.fulfill({json:{unrecognized:[]}});
      if(before==='p1')return r.fulfill({json:{messages:[user(4),user(3),user(2)],next_cursor:'p2',has_more:true}});
      return r.fulfill({json:{messages:[user(1),{id:'a',author:{role:'assistant'}}],has_more:false}});
    });
    const scan=page.locator('#scan');
    const buttons=page.locator('#local-prompt-navigator nav button');
    for(const [id,title,count,calls] of [['desktop','已读取',3,3],['missing','部分记录',1,1],['good','已读取',5,3],['midload','已读取',6,3],['cycle','部分记录',3,2],['limit','请求受限',2,2],['deny','访问被拒绝',2,2],['unknown','未识别',2,2],['cancel','后台分页已停止',2,1],['switch','',0,1]]){
      requests.length=0;
      await page.goto('https://chatgpt.com/c/'+id);
      await scan.waitFor({timeout:3000});
      await page.evaluate(id=>fetch('/backend-api/conversations/'+id+'?num_turns=2&include_has_versions=true').then(r=>r.json()).then(()=>true),id);
      if(id!=='missing') await scan.filter({hasText:'…'}).waitFor({timeout:2000});
      if(id==='midload'){
        await page.evaluate(async()=>{
          document.querySelector('main > div').insertAdjacentHTML('beforeend','<section data-turn-key="u6"><div data-user-message-bubble>问题 6</div></section>');
          await fetch('/backend-api/conversations/midload?refresh=new');
        });
      }
      if(id==='cancel') await scan.click();
      if(id==='switch') await page.evaluate(()=>{history.pushState({},'','/c/other');document.querySelector('main').replaceChildren()});
      else await page.waitForFunction(t=>document.querySelector('#local-prompt-navigator').shadowRoot.querySelector('#scan').title.startsWith(t),title,{timeout:4000});
      await page.waitForTimeout(550);
      assert.equal(await buttons.count(),count,id);
      assert.equal(await page.evaluate(()=>window.moves),0);
      if(id==='midload'){
        assert.equal(await buttons.last().getAttribute('aria-label'),'提问 6 问题 6');
        requests.splice(1,1);
      }
      assert.equal(requests.length,calls,id);
      for(const [i,req] of requests.entries())assert.deepEqual(req,['https://chatgpt.com','/backend-api/conversations/'+id+(i?'/messages':''),i?'p'+i:null,'GET','2']);
      if(id==='desktop'){
        assert.equal(await buttons.first().getAttribute('aria-label'),'提问 1 问题 3');
        await page.evaluate(()=>{
          const main=document.querySelector('main');
          main.firstChild.insertAdjacentHTML('afterbegin','<section data-content-search-unit-key="u3" style="margin-top:1500px;height:750px"></section>');
          main.onscroll=()=>{
            const target=main.querySelector('[data-content-search-unit-key]');
            if(Math.abs(target.getBoundingClientRect().top-100)<70 && !target.firstChild)
              target.innerHTML='<div data-user-message-bubble>已渲染的第三条</div>';
          };
        });
        await buttons.first().click();
        await page.locator('[data-content-search-unit-key] [data-user-message-bubble]').waitFor({timeout:3000});
        await scan.filter({hasText:/^3$/}).waitFor({timeout:2500});
        assert.equal(await buttons.count(),3);
        await page.locator('nav [data-index="0"][aria-current]').waitFor({timeout:2000});
        await page.locator('[data-content-search-unit-key]').evaluate(el=>el.style.height='50px');
        await buttons.first().click();
        await scan.filter({hasText:/^3$/}).waitFor({timeout:2500});
        await page.locator('nav [data-index="0"][aria-current]').waitFor({timeout:2000});
        await page.locator('main').evaluate(el=>el.scrollTop+=75);
        await page.locator('nav [data-index="2"][aria-current]').waitFor({timeout:2000});
      }
      if(id==='good'){
        const first=await buttons.first().elementHandle();
        const refresh=type=>page.evaluate(type=>fetch('/backend-api/conversations/good?refresh='+type).then(r=>r.json()).then(()=>true),type);
        await refresh('answer');
        await page.waitForTimeout(650);
        assert.equal(await buttons.count(),5);
        await refresh('new');
        await buttons.nth(5).waitFor({timeout:1500});
        await refresh('new');
        await page.waitForTimeout(650);
        assert.equal(await buttons.count(),6);
        assert.equal(await buttons.last().getAttribute('aria-label'),'提问 6 问题 6');
        assert.ok(await first.evaluate(el=>el.isConnected));
        assert.equal(requests.filter(r=>r[2]).length,2);
        assert.equal(await page.evaluate(()=>window.moves),0);
        await scan.click();
        await scan.filter({hasText:'…'}).waitFor({timeout:2000});
        await scan.click();
        await page.waitForTimeout(600);
        assert.equal(await buttons.count(),6);
        assert.equal(await page.evaluate(()=>window.moves),0);
        assert.equal(requests.filter(r=>r[2]).length,2);
        console.log('PASS: cancel manual refresh, old index and scroll position preserved');
        console.log('PASS: answer refresh, append, duplicate refresh, original marker preserved, zero additional history requests');
        for(let i=0;i<5;i++) assert.equal(await buttons.nth(i).getAttribute('aria-label'),'提问 '+(i+1)+' 问题 '+(i+1));
        await page.evaluate(()=>{
          const main=document.querySelector('main');
          main.scrollTop=2500;
          main.onscroll=()=>{if(main.scrollTop<4 && !main.querySelector('[data-turn-key=u1]')){
            const older=document.createElement('section');older.dataset.turnKey='u1';
            older.innerHTML='<div data-user-message-bubble>问题 1</div>';main.prepend(older);
          }};
        });
        await buttons.first().click();
        await page.locator('[data-turn-key=u1]').waitFor({timeout:3500});
      }
      console.log('PASS',id);
    }
  }finally{await browser.close();}
})();
