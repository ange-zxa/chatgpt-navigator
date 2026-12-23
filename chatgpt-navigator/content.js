(() => {
  const selector = '[data-user-message-bubble], [data-message-author-role="user"]';
  const host = document.createElement('div');
  host.id = 'local-prompt-navigator';
  const root = host.attachShadow({mode: 'open'});
  root.innerHTML = `
    <style>
      :host { all: initial; position: fixed; left: calc(var(--chat-left, 0px) + 14px); top: 50%;
        transform: translateY(-50%); z-index: 2; color-scheme: light dark;
        color: light-dark(#111,#fafafa); font: 14px/1.5 system-ui,sans-serif; }
      :host([hidden]), [hidden] { display: none !important }
      nav { max-height: 60vh; overflow: auto; scrollbar-width: none; overscroll-behavior: contain; }
      button { display: flex; align-items: center; border: none; background: transparent;
        color: inherit; padding: 0 8px; width: 48px; height: 16px; cursor: pointer; }
      button::before { content: ''; height: 4px; width: 24px; border-radius: 4px;
        background: currentColor; opacity: .11; transition: width .14s, opacity .14s; }
      button:hover::before, button:focus-visible::before { opacity: .55; width: 30px }
      button[aria-current]::before { opacity: 1; width: 32px }
      button:focus-visible { outline: 2px solid #568ee5; outline-offset: -2px; border-radius: 6px }
      aside { position: absolute; left: calc(100% + 6px); width: min(320px,65vw);
        box-sizing: border-box; padding: 12px 15px; border-radius: 14px;
        background: light-dark(white,#292929); border: 1px solid #8883;
        box-shadow: 0 4px 20px #0002; pointer-events: none; }
      small { opacity: .6; font-size: 12px }
      p { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere;
        display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden }
      @media(max-width: 760px) {
        :host { left: calc(var(--chat-left, 0px) + 1px) }
        button { width: 26px; padding: 0 4px }
        button::before { max-width: 12px }
        button[aria-current]::before { max-width: 18px }
      }
    </style>
    <nav aria-label="当前对话提问"></nav>
    <aside hidden role="tooltip"><small></small><p dir="auto"></p></aside>`;
  const nav = root.querySelector('nav');
  const tip = root.querySelector('aside');
  host.hidden = true;
  document.body.append(host);

  function scrollParent(el) {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(parent).overflowY)
          && parent.scrollHeight > parent.clientHeight) return parent;
    }
    return document.scrollingElement;
  }

  const control = document.createElement('button');
  control.id = 'scan';
  nav.after(control);
  root.querySelector('style').textContent += `
    nav button { height:var(--step,16px) }
    #scan { position:absolute; top:100%; margin-top:5px; width:auto; min-width:100%;
      height:24px; justify-content:center; font:12px system-ui; white-space:nowrap;
      border-radius:8px; background:light-dark(#fff,#252525); opacity:.75 }
    #scan::before { display:none }
    #scan:hover, #scan:focus-visible { opacity:1; box-shadow:0 1px 6px #8884 }
  `;
  const turn = '[data-content-search-unit-key],[data-turn-key],[data-message-id],[data-content-search-turn-key],[data-testid^="conversation-turn-"]';
  const virtual = '[data-virtualized-turn],[data-turn-key],[data-content-search-turn-key]';
  const keyOf = el => el?.getAttribute('data-content-search-unit-key') || el?.getAttribute('data-turn-key') || el?.getAttribute('data-message-id')
    || el?.getAttribute('data-content-search-turn-key') || el?.getAttribute('data-testid');
  const cache = new Map();
  let list = [], pane, main, route = location.pathname, job, frame, active, status = '';
  let historyRows = [], dirty = true, persistent = false;
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function settle() {
    // Wait for scroll handlers and the following render before advancing again.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await pause(85);
  }
  const height = () => pane.scrollHeight - pane.clientHeight;
  const top = () => pane === document.scrollingElement ? 0 : pane.getBoundingClientRect().top;
  const offset = el => el.getBoundingClientRect().top - top();
  const distance = el => height() - pane.scrollTop - offset(el);
  const clampScroll = y => pane.scrollTo({top:Math.max(0,Math.min(height(),y)),behavior:'instant'});
  function align() {
    if (!main) return;
    host.style.setProperty('--chat-left', Math.max(0,main.getBoundingClientRect().left)+'px');
    nav.style.setProperty('--step', Math.min(16,Math.max(8,Math.floor(innerHeight*.6/Math.max(list.length,1))))+'px');
  }
  const layout = new ResizeObserver(align);
  let loading=false, source='';
  function cancelPages() {
    if (!loading) return;
    document.dispatchEvent(new Event('local-prompt-cancel-v1'));
    loading=false;
    source='后台分页已停止';
    label();
  }
  function label() {
    control.textContent = job ? '定位中' : loading ? list.length+' …' : status || String(list.length);
    control.title = job ? '点击停止' : loading ? '后台加载中，点击停止' : (source || (historyRows.length ? '已读取对话数据' : '仅记录网页已加载的内容'))+
      '，共 '+list.length+' 条提问。点击在原位刷新目录';
    control.setAttribute('aria-label',control.title);
  }
  function preview(b,m) {
    const i = Number(b.dataset.index);
    if (!b.isConnected || list[i]!==m) { tip.hidden=true; return; }
    tip.querySelector('small').textContent = '提问 '+(i+1)+' / '+list.length;
    tip.querySelector('p').textContent = m.text;
    tip.hidden = false;
    const y = b.getBoundingClientRect().top + b.offsetHeight/2 - tip.offsetHeight/2;
    tip.style.top = Math.max(6, Math.min(y, innerHeight-tip.offsetHeight-6)) - host.getBoundingClientRect().top+'px';
  }
  function render(next) {
    if (next.length === list.length && next.every((m,i)=>m===list[i] && m.label===m.text)) return;
    const append = list.length<next.length && list.every((m,i)=>m===next[i] && m.label===m.text);
    const start = append ? list.length : 0;
    list = next;
    if (!append) active = null;
    tip.hidden = true;
    host.hidden = !list.length;
    align();
    const buttons = list.slice(start).map((m,n)=>{
      const i=start+n;
      const b = document.createElement('button');
      b.dataset.index = i;
      m.label = m.text;
      b.setAttribute('aria-label','提问 '+(i+1)+' '+m.text.slice(0,80));
      b.onmouseenter = b.onfocus = () => preview(b,m);
      b.onmouseleave = b.onblur = () => { tip.hidden = true; };
      b.onclick = () => {
        tip.hidden = true;
        if (!b.matches(':focus-visible')) b.blur();
        jump(m);
      };
      return b;
    });
    if (append) nav.append(...buttons);
    else nav.replaceChildren(...buttons);
    label();
  }
  let pinned;
  function reset() {
    pinned=null;
    job = null;
    byId.clear(); byText.clear();
    historyRows = [];
    loading=false; source='';
    persistent = false;
    status = '';
    cache.clear();
    render([]);
    pane = null;
    route = location.pathname;
  }
  const normalize = text=>text.replace(/\s+/g,' ').trim();
  const byId = new Map(), byText = new Map();
  document.addEventListener('local-prompt-index-v1',e=>{
    if (typeof e.detail!=='string') return;
    let payload;
    try { payload=JSON.parse(e.detail); } catch { return; }
    const id = location.pathname.match(/\/c\/([\w-]+)\/?$/)?.[1];
    if (!id || payload?.id!==id || !Array.isArray(payload.rows) ||
        !payload.rows.every(r=>typeof r?.id==='string' && typeof r.node==='string' && typeof r.text==='string')) return;
    const names={local:'仅刷新已加载的内容',end:'已读取对话数据',partial:'部分记录，分页中止',format:'未识别数据格式',denied:'访问被拒绝',limited:'请求受限'};
    const append=payload.state==='append';
    if (route!==location.pathname || (!append && payload.rows.length)) reset();
    if (!append) {
      loading=payload.state==='loading';
      source=(names[payload.state] || '后台加载中')+'（'+Number(payload.pages)+' 页）';
      label();
    }
    if (!payload.rows.length) return;
    persistent = true;
    for (const r of payload.rows) {
      if (byId.has(r.id)) continue;
      // Reuse the bubble already shown while the reply was streaming.
      const m=cache.get(r.id) || cache.get(r.node) || {key:r.id};
      if (m.key!==r.id) cache.delete(m.key);
      m.key=r.id;
      m.text=r.text.slice(0,800);
      m.index=historyRows.length;
      historyRows.push(m);
      byId.set(m.key,m);
      byId.set(r.node,m);
      const text=normalize(m.text);
      byText.set(text,byText.has(text) ? null : m);
      cache.set(m.key,m);
    }
    rescan();
  });
  function bubbleText(el) {
    return (el.innerText || el.textContent || '').trim().slice(0,800) || '图片或附件';
  }
  // Use the same key before and after a server refresh. A search unit may
  // identify a subpart of the prompt, e.g. "<message-id>:0:user".
  function messageKey(el) {
    const direct=el.closest('[data-message-id]')?.getAttribute('data-message-id');
    if (direct) return direct;
    const group=el.closest('[data-chatgpt-search-message-ids]');
    const ids=group?.getAttribute('data-chatgpt-search-message-ids')?.match(/[\w-]+/g) || [];
    const unit=el.closest('[data-content-search-unit-key]')?.getAttribute('data-content-search-unit-key');
    const prefix=unit?.split(':')[0];
    if (prefix && ids.includes(prefix)) return prefix;
    if (ids.length===1) return ids[0];
    if (prefix && prefix===el.closest('[data-turn-key]')?.getAttribute('data-turn-key')) return prefix;
  }
  const provisional = new WeakMap();
  function matchRow(el) {
    // A virtualized turn may still carry the previous message's group key.
    // Only use group hints when no more specific message key is available.
    let group, unit, turnRow;
    for (let a=el;a && a!==main;a=a.parentElement) {
      const direct=byId.get(a.getAttribute('data-message-id'));
      if (direct) return direct;
      unit ??= byId.get(a.getAttribute('data-content-search-unit-key'));
      const ids=a.getAttribute('data-chatgpt-search-message-ids');
      if (ids && !group) {
        const matches=new Set((ids.match(/[\w-]+/g)||[]).map(id=>byId.get(id)).filter(Boolean));
        if (matches.size===1) group=matches.values().next().value;
      }
      turnRow ??= byId.get(a.getAttribute('data-turn-key')) ||
        byId.get(a.getAttribute('data-content-search-turn-key'));
    }
    if (unit) return unit;
    const hint=group || turnRow;
    const text=normalize(bubbleText(el));
    if (hint && normalize(hint.text)===text) return hint;
    return byText.get(text) || hint;
  }
  const excluded = 'aside,dialog,[role="dialog"],[role="complementary"],[data-testid*="file-preview"],[data-testid*="artifact-panel"],[data-testid*="side-panel"]';
  const inChat = el => !el.closest(excluded);
  const areaSelector = 'main,[role="main"]';
  const roleSelector = '[data-conversation-role="user"],[data-turn="user"]';
  const visible = el=>inChat(el) && el.getClientRects().length && !el.closest('[hidden],[inert]');
  function findPrompts() {
    const found = new Set([...document.querySelectorAll(selector)]
      .filter(el=>visible(el) && !el.querySelector(selector)));
    for (const role of document.querySelectorAll(roleSelector)) {
      if (!inChat(role) || role.closest(selector) || role.querySelector(selector)) continue;
      const group = role.closest(turn+','+virtual+',article');
      if (group?.querySelector(selector)) continue;
      // Some layouts put the user label in a heading before the actual text.
      const el = role.matches('h1,h2,h3,h4,h5,h6,[role="heading"]') ? role.nextElementSibling : role;
      if (el && visible(el) && !el.matches('[data-conversation-role="assistant"]') &&
          !el.querySelector('[data-conversation-role="assistant"],'+selector)) found.add(el);
    }
    return [...found].sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  }
  function sync() {
    if (route !== location.pathname) reset();
    if (!host.isConnected && document.body) document.body.append(host);
    const prompts = findPrompts();
    const areas = [...document.querySelectorAll(areaSelector)].filter(visible);
    const area = areas.find(a=>prompts.some(el=>a.contains(el))) ||
      (prompts.length ? document.body : areas[0] || document.body);
    if (!area) return;
    if (area !== main) {
      layout.disconnect();
      main = area;
      layout.observe(main);
    }
    const nodes = prompts.filter(el=>main.contains(el));
    const anchor = nodes[0] || (cache.size && [...main.querySelectorAll(turn+','+virtual)].find(visible));
    if (anchor || !pane?.isConnected) {
      const nextPane = anchor ? scrollParent(anchor) : main;
      if (pane && pane!==nextPane && job) stop();
      pane = nextPane;
    }
    const scope = main.contains(pane) ? pane : main;
    host.hidden = !nodes.length && !cache.size;
    // A virtualized turn can be replaced by a spacer. Keep only its key, preview and geometry.
    if (!persistent && (nodes.some(el=>el.closest(virtual)))) {
      cache.clear();
      persistent = true;
    }
    if (!persistent) {
      const attached = new Set(nodes);
      for (const [key,m] of cache) if (!attached.has(m.el)) cache.delete(key);
    }
    for (const m of cache.values()) m.el = m.anchor = null;
    const seen = new Set();
    for (const el of nodes) {
      const wrapper = el.closest(turn);
      const id=messageKey(el);
      const row=id ? byId.get(id) : historyRows.length && matchRow(el);
      const base = row?.key || id || keyOf(wrapper) || (persistent && el.closest('[data-virtualized-turn]')
        ? 'position:'+Math.round(distance(el))+':'+el.textContent.slice(0,50) : el);
      // A temporary DOM key can be replaced while the same bubble stays mounted.
      const prior=provisional.get(el);
      if (prior && prior.key!==base && cache.get(prior.key)===prior &&
          prior.index===undefined && !seen.has(prior.key) &&
          normalize(prior.text)===normalize(bubbleText(el))) cache.delete(prior.key);
      if (id && seen.has(base)) continue;
      let key = base;
      for (let n=2; seen.has(key); n++) key = String(base)+'#'+n;
      seen.add(key);
      const m = cache.get(key) || {key};
      m.el = el;
      // History owns the preview. Recycled DOM nodes only supply geometry.
      if (m.index===undefined) {
        m.text=bubbleText(el);
        provisional.set(el,m);
      } else provisional.delete(el);
      m.dist = distance(el);
      m.inset = wrapper ? offset(el)-offset(wrapper) : 0;
      cache.set(key,m);
    }
    if (persistent) {
      for (const anchor of scope.querySelectorAll(turn)) {
        if (!inChat(anchor)) continue;
        const key=keyOf(anchor);
        const m = byId.get(key) || cache.get(key) || byId.get(key?.split(':')[0]);
        if (m && !m.el && anchor.getClientRects().length) {
          m.anchor = anchor;
          m.dist = distance(anchor)-(m.inset || 0);
        }
      }
    }
    const extra = [...cache.values()].filter(m=>m.index===undefined).sort((a,b)=>b.dist-a.dist);
    render([...historyRows,...extra]);
  }
  function estimate(m) {
    return m.dist ?? height()*(1-m.index/Math.max(1,historyRows.length-1));
  }
  function reveal() {
    if (!active || nav.matches(':hover') || root.activeElement) return;
    if (active.offsetTop<nav.scrollTop || active.offsetTop+active.offsetHeight>nav.scrollTop+nav.clientHeight)
      nav.scrollTop = active.offsetTop-nav.clientHeight/2;
  }
  function update() {
    frame = 0;
    if (dirty || route!==location.pathname) sync();
    dirty = false;
    if (!list.length || !pane) return;
    const remaining = height()-pane.scrollTop;
    let i = 0;
    const first = list.findIndex(m=>m.el);
    const last = list.findLastIndex(m=>m.el);
    for (const [j,m] of list.entries()) {
      if (last>=0 && j>last) break;
      if (first>=0 && j<first-1) continue;
      if (j===first-1) i=j;
      if ((m.el ? offset(m.el) : remaining-estimate(m)) <= pane.clientHeight*.32) i=j;
    }
    if (remaining<2 && pane.scrollTop>0) i=list.length-1;
    // Adjacent short turns can share the reading zone. Honor the click until scrolling.
    if (pinned) {
      const index=list.indexOf(pinned.target);
      if (index>=0 && pinned.target.el && Math.abs(pane.scrollTop-pinned.y)<2) i=index;
      else pinned=null;
    }
    if (active!==nav.children[i]) {
      active?.removeAttribute('aria-current');
      active = nav.children[i];
      active.setAttribute('aria-current','location');
    }
    reveal();
  }
  function schedule() { frame ||= requestAnimationFrame(update); }
  function rescan() { dirty = true; schedule(); }
  function stop(message='已暂停') {
    if (job) { job=null; status=message; label(); }
  }
  function valid(token) {
    return job===token && route===location.pathname && pane?.isConnected;
  }
  async function jump(m) {
    cancelPages();
    stop();
    pinned=null;
    const token = job = {jump:true};
    label();
    const originalBottom=height()-pane.scrollTop;
    let low=0, high=height(), stable=0, oldHeight=height(), edgeSince=0, retries=0;
    let earliest, progress=Date.now();
    const deadline=progress+45000;
    for (let attempt=0;valid(token) && Date.now()<deadline && Date.now()-progress<8000;attempt++) {
      sync();
      if (!valid(token)) return;
      const target = cache.get(m.key);
      const inset = Math.min(88,pane.clientHeight*.15);
      if (target?.el) {
        const delta = offset(target.el)-inset;
        if (Math.abs(delta)<2 || (delta<0 && pane.scrollTop<2) || (delta>0 && height()-pane.scrollTop<2)) {
          if (++stable>=2) {
            pinned={target,y:pane.scrollTop};
            stop('');
            rescan();
            return;
          }
        } else {
          stable=0;
          clampScroll(pane.scrollTop+delta);
        }
      } else if (target?.anchor?.isConnected && attempt<12) {
        // A placeholder can be mounted before the actual message bubble.
        const delta=offset(target.anchor)+(target.inset || 0)-inset;
        if (Math.abs(delta)>1) clampScroll(pane.scrollTop+delta);
      } else if (attempt===0) {
        clampScroll(height()-estimate(m)-inset);
      } else {
        // Correct stale estimates after layout changes using the visible range.
        const index=list.indexOf(m);
        const first=list.findIndex(x=>x.el);
        const last=list.findLastIndex(x=>x.el);
        if (index<0) break;
        if (oldHeight!==height()) { low=0; high=oldHeight=height(); }
        if (first>=0 && (earliest===undefined || first<earliest)) {
          earliest=first;
          progress=Date.now();
          retries=0;
        }
        if (first>=0 && index<first) {
          if (pane.scrollTop<=1) {
            // If prepending leaves scrollTop at zero, the next page may only
            // load after leaving and re-entering the top loading zone.
            edgeSince ||= Date.now();
            const advanced=progress>=edgeSince && retries===0 && attempt>1;
            if (Date.now()-edgeSince >= (advanced?300:1000+retries*600) && retries<4 && height()>1) {
              retries++;
              clampScroll(Math.min(height(),pane.clientHeight*1.25));
              await settle();
              if (!valid(token)) return;
              sync();
              if (!valid(token)) return;
              if (!cache.get(m.key)?.el) clampScroll(0);
              edgeSince=Date.now();
            }
          } else {
            edgeSince=0;
            // The first rendered prompt can be far above the viewport.
            high=Math.min(high,pane.scrollTop,Math.max(0,pane.scrollTop+offset(list[first].el)));
            if (low>=high) low=0;
            clampScroll(high<pane.clientHeight ? 0 : (low+high)/2);
          }
        } else if (last>=0 && index>last) {
          edgeSince=0;
          low=Math.max(low,pane.scrollTop);
          if (low>=high) high=height();
          clampScroll(high-low<4?high:(low+high)/2);
        } else if (first<0 && attempt%5===0) {
          clampScroll(Math.max(0,pane.scrollTop-pane.clientHeight));
        }
      }
      await pause(100);
    }
    if (valid(token)) {
      clampScroll(height()-originalBottom);
      stop('未定位，重试');
      rescan();
    }
  }
  control.onclick = () => {
    if (loading) return cancelPages();
    if (job) return stop();
    status='';
    label();
    rescan();
    // Only the history bridge can refresh additional pages. Never scroll here.
    document.dispatchEvent(new Event('local-prompt-refresh-v1'));
  };
  nav.onmouseleave = reveal;
  nav.onfocusout = schedule;
  nav.onscroll = ()=>{ tip.hidden=true; };
  for (const name of ['wheel','touchstart','pointerdown','keydown']) {
    window.addEventListener(name,e=>{
      if (e.target===host && e.key!=='Escape') return;
      if (e.type==='keydown' && e.key!=='Escape' && !job) return;
      stop();
      if (e.key==='Escape') { tip.hidden=true; cancelPages(); }
    },{capture:true,passive:true});
  }
  window.addEventListener('scroll',e=>{
    if (e.target===pane || (e.target===document && pane===document.scrollingElement)) schedule();
  },{capture:true,passive:true});
  window.addEventListener('resize',rescan);
  window.addEventListener('popstate',rescan);
  window.navigation?.addEventListener('navigatesuccess',rescan);
  const watched = [selector,turn,virtual,roleSelector,areaSelector].join(',');
  // A CSS transition may reveal pre-mounted turns without inserting a single node.
  setInterval(()=>{
    if (!document.hidden && (route!==location.pathname || !host.isConnected ||
        (host.hidden && location.pathname.includes('/c/')) || (list.length && !pane?.isConnected))) rescan();
  },1000);
  new MutationObserver(records=>{
    const promptChanged=records.some(r=>{
      const el=r.target.nodeType===3 ? r.target.parentElement : r.target;
      return el?.closest?.(selector) && inChat(el);
    });
    if (promptChanged || !host.isConnected || route!==location.pathname || records.some(r=>r.target!==host && r.target.nodeType===1 && inChat(r.target) && (r.type==='attributes' ||
      [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1 && (n.matches(watched)||n.querySelector(watched)))))) rescan();
  }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,
    attributeFilter:['hidden','inert','data-turn','data-conversation-role','data-message-author-role','data-user-message-bubble','data-message-id','data-chatgpt-search-message-ids','data-content-search-unit-key','data-turn-key','data-content-search-turn-key']});
  document.dispatchEvent(new Event('local-prompt-ready-v1'));
  rescan();
})();
