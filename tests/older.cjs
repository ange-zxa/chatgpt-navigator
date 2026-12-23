const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const extension=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const page=await browser.newPage();
    const messages=Array.from({length:24},(_,i)=>({id:'m-'+i,author:{role:'user'},content:{parts:['提问 '+i]}}));
    await page.route('**/*',r=>new URL(r.request().url()).pathname.startsWith('/backend-api/')
      ?r.fulfill({json:{messages,page_info:{has_previous_page:false}}})
      :r.fulfill({contentType:'text/html; charset=utf-8',body:`
        <main style="height:500px;overflow:auto;overflow-anchor:none"></main>
        <script>
        const pane=document.querySelector('main');
        let start=24,busy=false;
        function prepend(){
          start-=4;
          let html='';
          for(let i=start;i<start+4;i++){
            html+='<section data-turn-key="different-'+i+'" style="height:'+(650+i*4)+'px"><div data-chatgpt-search-message-ids="m-'+i+'"><div data-user-message-bubble>'+(i===1?'不同的显示文本':'提问 '+i)+'</div></div></section>';
          }
          pane.insertAdjacentHTML('afterbegin',html);
          busy=false;
        }
        prepend(); pane.scrollTop=1800;
        pane.onscroll=()=>{if(!busy && start>0 && pane.scrollTop===0){busy=true;setTimeout(prepend,200)}};
        fetch('/backend-api/conversations/older')
        </script>`}));
    await page.goto('https://chatgpt.com/c/older');
    const rail=page.locator('#local-prompt-navigator');
    await rail.locator('#scan').filter({hasText:/^24$/}).waitFor({timeout:3000});
    const go=async i=>{
      await rail.locator('nav button').nth(i).click();
      const marker=page.locator('[data-chatgpt-search-message-ids="m-'+i+'"]');
      await marker.waitFor({timeout:9000});
      await page.waitForFunction(i=>{
        const el=document.querySelector('[data-turn-key="different-'+i+'"] [data-user-message-bubble]');
        return el && Math.abs(el.getBoundingClientRect().top-83)<4;
      },i,{timeout:3500});
      await rail.locator('#scan').filter({hasText:/^24$/}).waitFor({timeout:3000});
      assert.equal(await rail.locator('nav button').count(),24);
    };
    const before=await page.locator('main').evaluate(e=>{window.scrolls=0;e.addEventListener('scroll',()=>window.scrolls++);return e.scrollTop;});
    const request=page.waitForRequest(r=>r.url().includes('/backend-api/conversations/older'),{timeout:3000});
    await rail.locator('#scan').click();
    await request;
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.scrolls),0);
    assert.equal(await page.locator('main').evaluate(e=>e.scrollTop),before);
    console.log('PASS: trusted manual refresh, zero scroll events');
    const checkPreview=async i=>{
      await page.mouse.move(600,200);
      const button=rail.locator('nav button').nth(i);
      await button.hover();
      const text=await rail.locator('aside p').innerText();
      assert.equal(text,'提问 '+i);
      assert.equal(await button.getAttribute('aria-label'),'提问 '+(i+1)+' '+text);
    };
    await checkPreview(1);
    await go(1);
    await checkPreview(1);
    await go(22);
    await checkPreview(1);
    await checkPreview(22);
    // Simulate adjacent recycled containers with stale group IDs.
    await page.evaluate(()=>{
      for (const i of [2,3]) {
        const section=document.querySelector('[data-turn-key="different-'+i+'"]');
        const wrap=section.firstChild;
        wrap.setAttribute('data-chatgpt-search-message-ids','m-'+(5-i));
        wrap.firstChild.setAttribute('data-message-id','m-'+i);
      }
    });
    await go(2);
    await checkPreview(2);
    await checkPreview(3);
    console.log('PASS: stable preview before and after jumps, direct ID wins over stale group ID');
    console.log('PASS: five deferred prepends, divergent prompt text, forward jump');
  } finally { await browser.close(); }
})();
