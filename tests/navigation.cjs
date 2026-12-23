const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const extension = path.resolve(__dirname, '../chatgpt-navigator');
  const browser = await chromium.launchPersistentContext('', {
    channel:'chromium', headless:true, viewport:{width:1200,height:800},
    args:['--disable-extensions-except='+extension, '--load-extension='+extension]
  });
  try {
    const page = await browser.newPage();
    page.on("pageerror",e=>console.error(e.message));
    const turns = n => Array.from({length:n},(_,i)=>`<article><div data-message-author-role="user">测试问题 ${i+1}</div><div data-message-author-role="assistant">回答</div></article>`).join('');
    await page.route('**/*', route=>route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<style>body{margin:0}main{height:100vh;overflow:auto}article{height:810px}</style><main>'+turns(10)+'</main>'}));
    let requests=0;
    await page.route('**/backend-api/conversation/*',r=>{
      requests++;
      const mapping={root:{parent:null},other:{parent:'root',message:{author:{role:'user'},content:{parts:['不在当前分支']}}}};
      let parent='root';
      for(let i=0;i<100;i++){
        mapping['id'+i]={parent,message:{id:'turn-'+i,author:{role:'user'},content:{parts:['重复问题 '+i%3]}}};
        parent='id'+i;
      }
      mapping.hidden={parent,message:{author:{role:'user'},metadata:{is_visually_hidden_from_conversation:true}}};
      mapping.final={parent:'hidden',message:{author:{role:'assistant'}}};
      return r.fulfill({json:{mapping,current_node:'final',conversation_id:'virtual'}});
    });
    await page.goto('https://chatgpt.com/c/local-test');
    const buttons = page.locator('nav button');
    const current = page.locator('button[aria-current]');
    await current.waitFor({timeout:4000});
    assert.equal(await buttons.count(),10);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#local-prompt-navigator').shadowRoot.querySelector('[aria-current]'),'::before').width === '32px', null, {timeout:3000});
    const size = b => b.evaluate(el=>['width','height'].map(k=>getComputedStyle(el,'::before')[k]));
    assert.deepEqual(await size(current),['32px','4px']);
    assert.deepEqual(await size(buttons.nth(2)),['24px','4px']);
    for (const offset of [0,260,56,0]) {
      await page.locator('main').evaluate((el,x)=>el.style.marginLeft=x+'px',offset);
      await page.waitForFunction(x=>document.querySelector('#local-prompt-navigator')
        .getBoundingClientRect().left===x+14,offset,{timeout:2000});
    }
    await buttons.nth(4).hover();
    const rail = await page.locator('nav').boundingBox();
    assert.ok((await page.locator('aside').boundingBox()).x > rail.x + rail.width);
    assert.equal(await page.locator('aside p').innerText(),'测试问题 5');
    await buttons.nth(4).click();
    await page.mouse.move(300,350);
    await page.locator('button[data-index="4"][aria-current]').waitFor({timeout:3000});
    await page.waitForTimeout(850);
    assert.ok(Math.abs((await page.locator('article').nth(4).boundingBox()).y)<120);
    await page.locator('main').evaluate((el,html)=>el.insertAdjacentHTML('beforeend',html),turns(60));
    await buttons.nth(69).waitFor({state:'attached'});
    await page.locator('main').evaluate(el=>el.scrollTop=el.scrollHeight);
    await page.locator('button[data-index="69"][aria-current]').waitFor({timeout:3000});
    assert.ok((await current.boundingBox()).y < 650);
    await page.locator('main').evaluate(el=>el.replaceChildren());
    await buttons.first().waitFor({state:'detached'});
    await page.locator('main').evaluate((el,html)=>el.innerHTML=html,turns(2));
    await current.waitFor();
    assert.equal(await buttons.count(),2);
    await page.locator('main').evaluate(el => {
      el.innerHTML = '<section data-virtualized-turn><h4 data-conversation-role="user"></h4><div data-user-message-bubble>新版提问</div><h4 data-conversation-role="assistant"></h4></section>';
    });
    await buttons.first().getAttribute('aria-label');
    await page.getByRole('button',{name:'提问 1 新版提问'}).waitFor({timeout:2000});
    assert.equal(await buttons.count(),1);
    await buttons.first().hover();
    assert.equal(await page.locator('aside p').innerText(),'新版提问');
    await page.locator('main').evaluate(el => {
      el.insertAdjacentHTML('beforeend','<div data-message-author-role="user"><div data-user-message-bubble>兼容提问</div></div>');
    });
    await buttons.nth(1).waitFor({timeout:2000});
    assert.equal(await buttons.count(),2);
    console.log('PASS: new bubbles and mixed markup');
    await page.evaluate(()=>{
      history.pushState({},'', '/c/virtual');
      const main=document.querySelector('main');
      main.innerHTML='<div style="height:24000px;position:relative"></div>';
      const draw=()=>{
        const i=Math.floor(main.scrollTop/240);
        main.firstChild.innerHTML=Array.from({length:8},(_,n)=>i+n-2)
          .filter(n=>n>=0 && n<100).map(n=>`<section data-turn-key="turn-${n}" data-virtualized-turn style="position:absolute;top:${240*n}px"><div data-user-message-bubble>重复问题 ${n%3}</div></section>`).join('');
      };
      main.scrollTop=18300;
      main.onscroll=draw;
      draw();
    });
    await page.waitForTimeout(200);
    const original=await page.evaluate(async()=>{
      window.moves=0;
      document.querySelector('main').addEventListener('scroll',()=>window.moves++);
      const res=await fetch('/backend-api/conversation/virtual');
      return (await res.json()).current_node;
    });
    assert.equal(original,'final');
    await page.locator('button#scan').filter({hasText:/^100$/}).waitFor({timeout:3000});
    await page.waitForTimeout(1100);
    assert.equal(requests,1);
    assert.equal(await page.evaluate(()=>window.moves),0);
    console.log('PASS: single request, unmodified body, no automatic scroll');
    assert.equal(await buttons.count(),100);
    assert.equal(await page.locator('main').evaluate(el=>el.scrollTop),18300);
    for(const n of [0,84,23,99]){
      await buttons.nth(n).click();
      await page.locator('button#scan').filter({hasText:/^100$/}).waitFor({timeout:6000});
      const box=await page.locator('[data-turn-key="turn-'+n+'"]').boundingBox();
      assert.ok(box && box.y>=0 && box.y<800,JSON.stringify({n,box}));
    }
    await page.evaluate(()=>{history.pushState({},'','/c/new');const el=document.querySelector('main');el.onscroll=null;el.innerHTML='<div data-user-message-bubble>新对话</div>';});
    await page.getByRole('button',{name:'提问 1 新对话'}).waitFor({timeout:2000});
    assert.equal(await buttons.count(),1);
    console.log('PASS: 100 virtual prompts, restored scroll, 4 cross-window jumps, isolated routes');
    await page.evaluate(()=>{
      history.pushState({},'', '/c/prepend');
      const main=document.querySelector('main');
      main.style.overflowAnchor='none';
      let start=30;
      function prepend(){
        start-=10;
        main.insertAdjacentHTML('afterbegin', Array.from({length:10},(_,j)=>
          `<section data-turn-key="p${start+j}" style="height:260px"><div data-user-message-bubble>问题 ${start+j}</div></section>`).join(''));
      }
      main.replaceChildren();
      prepend();
      main.scrollTop=1800;
      main.onscroll=()=>{ if(!main.scrollTop && start>0) setTimeout(prepend,200); };
    });
    await page.locator('#scan').filter({hasText:/^10$/}).waitFor({timeout:3000});
    await page.locator('#scan').click();
    await page.locator('#scan').filter({hasText:/^30$/}).waitFor({timeout:15000});
    assert.equal(await buttons.count(),30);
    assert.equal(await page.locator('main').evaluate(el=>el.scrollTop),7000);
    assert.equal(await buttons.first().getAttribute('aria-label'),'提问 1 问题 0');
    console.log('PASS: two delayed history batches, original bottom restored');
    console.log('PASS: extension injection, geometry, preview, navigation, new turns, overflow, chat replacement');
  } finally { await browser.close(); }
})();
