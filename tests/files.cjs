const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const ext=require('node:path').resolve(__dirname,'../chatgpt-navigator');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    viewport:{width:1200,height:800},args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    const page=await browser.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`
      <style>body{margin:0}main{height:100vh;overflow:auto}section{height:700px;padding-left:180px}
      aside{position:fixed;right:0;top:0;width:320px;height:100vh;background:white}</style>
      <main>${Array.from({length:12},(_,i)=>'<section data-turn-key="t'+i+'"><div data-user-message-bubble>问题</div>'+
        (i===0?'<ul><li><a href="#pdf"><span>讲义.pdf</span></a></li><li><a href="#docx">讲义.docx</a></li></ul>':'')+'</section>').join('')}</main>
      <aside hidden></aside><script>
      const panel=document.querySelector('aside');
      document.querySelectorAll('a').forEach(a=>a.onclick=e=>{
        e.preventDefault();panel.hidden=false;panel.textContent=a.textContent;
        document.body.dataset.clicks=Number(document.body.dataset.clicks||0)+1;
      });
      </script>`}));
    await page.goto('https://chatgpt.com/c/files');
    await page.locator('#local-prompt-navigator').waitFor({timeout:3000});
    for(const [i,type] of ['pdf','docx'].entries()){
      const link=page.locator('a').nth(i);
      const box=await link.boundingBox();
      await page.mouse.move(box.x+6,box.y+6);
      // A real mouse stays still while a user reads. Locator.click would follow a moving link.
      await page.waitForTimeout(1100);
      await page.mouse.down(); await page.mouse.up();
      assert.equal(await page.locator('body').getAttribute('data-clicks'),String(i+1),type+' first click');
      assert.equal(await page.locator('body > aside').innerText(),'讲义.'+type);
      assert.equal(await page.locator('main').evaluate(e=>e.scrollTop),0);
      await page.locator('body > aside').evaluate(el=>el.hidden=true);
    }
    await page.reload();
    await page.mouse.move(600,350);
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('main').evaluate(e=>e.scrollTop),0);
    await page.locator('#scan').click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('main').evaluate(el=>el.scrollTop),0);
    await page.keyboard.press('Escape');
    console.log('PASS: visible files suppress automatic scrolling, refresh stays in place');
    console.log('PASS: stationary pointer, first click PDF and DOCX, no scroll');
  }finally{await browser.close();}
})();
