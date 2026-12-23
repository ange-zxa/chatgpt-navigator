const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const extension=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const page=await browser.newPage();
    const failures=[];
    page.on('pageerror',e=>failures.push(e.message));
    await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<main></main>'}));
    await page.goto('https://chatgpt.com/c/start');
    const rail=page.locator('#local-prompt-navigator');
    await rail.waitFor({state:'attached'});
    const bubble='<div data-user-message-bubble>问题</div>';
    const cases=[
      ['role-main','<div role="main">'+bubble+'</div>'],
      ['two-main','<main hidden>'+bubble+'</main><main>'+bubble+'</main>'],
      ['no-main','<section data-turn-key="x">'+bubble+'</section>'],
      ['delayed','<main hidden>'+bubble+'</main>'],
      ['css-delay','<main style="display:none">'+bubble+'</main>'],
      ['role-only','<main><section data-turn-key="y"><h4 data-conversation-role="user">You</h4><div>问题</div></section></main>'],
      ['replacement','<main>'+bubble+'</main>'],
    ];
    for(const [id,html] of cases){
      await page.evaluate(({id,html})=>{
        history.pushState({},'', '/c/'+id);
        const host=document.getElementById('local-prompt-navigator');
        document.querySelector('#fixture')?.remove();
        document.querySelector('main')?.remove();
        const container=document.createElement('div');
        container.id='fixture';
        container.innerHTML=html+'<aside><div data-user-message-bubble>忽略</div></aside>';
        document.body.prepend(container);
        if(id==='delayed') setTimeout(()=>container.querySelector('main').hidden=false,200);
        if(id==='css-delay') setTimeout(()=>container.querySelector('main').style.display='block',150);
        if(id==='replacement') host?.remove();
      },{id,html});
      try {
        await page.waitForTimeout(80);
        await rail.getByRole('button',{name:'提问 1 问题',exact:true}).waitFor({timeout:2200});
        assert.equal(await rail.locator('nav button').count(),1);
      } catch { failures.push(id); }
    }
    assert.deepEqual(failures,[]);
    console.log('PASS: alternative containers, delayed visibility, role headings, remount');
  }finally{await browser.close();}
})();
