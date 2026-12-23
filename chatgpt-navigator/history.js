// Observe only ChatGPT's own single-conversation GET. Pagination uses the same
// origin and request settings. No page event can supply a request URL or cursor.
(() => {
  const original = window.fetch;
  const current = () => location.pathname.match(/\/c\/([\w-]+)\/?$/)?.[1];
  const route = /^\/backend-api\/(conversations?)\/([\w-]+)\/?$/;
  let template, expiry, pending, running, session, sequence=0, delivered=0;
  function publish() {
    if (pending?.id && pending.id===current()) {
      document.dispatchEvent(new CustomEvent('local-prompt-index-v1',{detail:JSON.stringify(pending)}));
    }
    pending=null;
  }
  function report(id,rows,state,pages) {
    if (current()!==id) return;
    pending={id,rows,state,pages};
    if (document.getElementById('local-prompt-navigator')) publish();
  }
  document.addEventListener('local-prompt-ready-v1',publish);
  function cancel() {
    running?.abort();
    running=null;
  }
  window.navigation?.addEventListener('navigatesuccess',()=>{
    if (template?.id!==current()) template=null;
    if (pending?.id!==current()) pending=null;
    if (session?.id!==current()) session=null;
    if (running?.chat!==current()) cancel();
  });
  window.addEventListener('pagehide',()=>{template=null;cancel();});
  // Permit one refresh only during a real click on our own control.
  let clicked=false;
  document.addEventListener('click',e=>{
    const host=document.getElementById('local-prompt-navigator');
    clicked=!!(e.isTrusted && host && e.target===host && e.composedPath()[0]===host.shadowRoot?.getElementById('scan'));
    if (clicked) setTimeout(()=>{clicked=false;},0);
  },true);
  document.addEventListener('local-prompt-refresh-v1',async()=>{
    if (!clicked || running) return;
    clicked=false;
    const id=current();
    if (!id) return;
    if (!template || template.id!==id) return report(id,[],'local',0);
    const {request}=template;
    const controller=running=new AbortController();
    controller.chat=id;
    const timeout=setTimeout(()=>controller.abort(),12000);
    const order=++sequence;
    report(id,[],'loading',0);
    try {
      const response=await original.call(window,request.url,{method:'GET',mode:'same-origin',
        headers:request.headers,credentials:request.credentials,redirect:'error',signal:controller.signal});
      if (running!==controller || current()!==id) return;
      if (!response.ok) return report(id,[],response.status===429?'limited': [401,403].includes(response.status)?'denied':'partial',0);
      clearTimeout(timeout);
      await read(response,request,order,controller);
      if (running===controller) report(id,[],'partial',0);
    } catch {
      if (running===controller) report(id,[],'partial',0);
    } finally {
      clearTimeout(timeout);
      if (running===controller) running=null;
    }
  });
  document.addEventListener('local-prompt-cancel-v1',cancel);
  function row(m,node) {
    if (m?.author?.role!=='user' || m.metadata?.is_visually_hidden_from_conversation) return;
    const id=m.id || node;
    if (typeof id!=='string') return;
    const parts=m.content?.parts;
    const text=Array.isArray(parts) ? parts.filter(p=>typeof p==='string').join('\n') : m.content?.text || m.text;
    return {id,node:node||id,text:typeof text==='string' && text.trim()?text.trim().slice(0,800):'图片或附件'};
  }
  function parse(data,legacy,expected) {
    const body=data.data || data;
    const info=body.page_info;
    const meta=body.pagination || body;
    let items=[], missing;
    if (body.mapping && !Array.isArray(body.mapping)) {
      const seen=new Set();
      let key=expected && Object.hasOwn(body.mapping,expected) ? expected : body.current_node;
      if (!key) return;
      while (key) {
        if (seen.has(key)) return;
        seen.add(key);
        if (!Object.hasOwn(body.mapping,key)) {
          if (legacy) return;
          missing=key;
          break;
        }
        const node=body.mapping[key];
        items.push({id:key,message:node.message});
        key=node.parent;
      }
      items.reverse();
    } else {
      items=Array.isArray(body) ? body : body.messages || body.items;
      if (!Array.isArray(items)) return;
      const date=x=>Number((x?.message || x)?.create_time);
      if (date(items[0])>date(items.at(-1)) || (items.length>1 && items[0]?.parent===items[1]?.id))
        items=items.slice().reverse();
    }
    const rows=items.map(x=>row(x.message || x,x.id)).filter(Boolean);
    // A page can be empty while the server still has earlier turns.
    // Only use the opaque cursor from this schema, never a message ID.
    if (info) return {rows,missing,end:info.has_previous_page===false,
      cursor:info.has_previous_page===true ? info.start_cursor : null, paginated:true};
    const hasMore=meta.has_more_before ?? meta.has_more ?? meta.has_previous_page ?? body.has_more_messages;
    const cursor=meta.next_before ?? meta.before_cursor ?? meta.next_cursor ?? meta.previous_cursor ?? meta.before;
    const oldest=items[0]?.message?.id || items[0]?.id;
    const end=hasMore===false || !items.length || (body.mapping && !missing && !cursor && !hasMore);
    return {rows,missing,end,cursor:end?null:cursor || oldest};
  }
  async function read(response,request,order,refresh) {
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
    const url=new URL(response.url);
    const match=url.pathname.match(route);
    if (!match || url.origin!==location.origin || current()!==match[2]) return;
    const [,kind,id]=match, legacy=kind==='conversation';
    let data=await response.clone().json();
    if (order<delivered || current()!==id || (data.conversation_id && data.conversation_id!==id)) return;
    if (refresh && running!==refresh) return;
    delivered=order;
    if (!refresh) {
      // Retain the existing same-origin request only briefly, never persist it.
      template={id,request};
      clearTimeout(expiry);
      expiry=setTimeout(()=>{template=null;},300000);
    }
    // Refreshes of the newest page must not restart or cancel an older-page walk.
    if (!refresh && session?.id===id) {
      const latest=parse(data,legacy);
      if (!latest) return;
      const added=[];
      for (const r of latest.rows) {
        if (session.seen.has(r.id)) continue;
        session.seen.add(r.id);
        session.rows.push(r);
        added.push(r);
      }
      if (added.length && !pending) report(id,added,'append',0);
      return;
    }
    cancel();
    const controller=running=new AbortController();
    controller.chat=id;
    const live=()=>running===controller && current()===id && !controller.signal.aborted;
    const seen=new Set(), cursors=new Set();
    let rows=[],pages=0,expected;
    const previous=refresh && session?.id===id ? session : null;
    const finish=state=>{
      if (!live()) return;
      if (previous && state==='loading') return;
      if (previous && state!=='end' && previous.rows.length>rows.length) {
        session=previous;
        report(id,[],state,pages);
      } else {
        if (previous) session={id,rows,seen};
        report(id,rows,state,pages);
      }
    };
    try {
      while (live()) {
        if (data.conversation_id && data.conversation_id!==id) return finish('partial');
        const page=parse(data,legacy,expected);
        if (!page) return finish('format');
        pages++;
        const added=page.rows.filter(r=>{
          if (seen.has(r.id)) return false;
          seen.add(r.id);
          return true;
        });
        rows=added.concat(rows);
        if (!previous) session={id,rows,seen};
        if (legacy || page.end) return finish('end');
        if (!page.paginated && pages>1 && !added.length) return finish('partial');
        if (pages>=41 || typeof page.cursor!=='string' || !page.cursor || cursors.has(page.cursor))
          return finish('partial');
        cursors.add(page.cursor);
        expected=page.missing;
        finish('loading');
        await new Promise(resolve=>setTimeout(resolve,450));
        if (!live()) return;
        const next=new URL('/backend-api/conversations/'+id+'/messages',location.origin);
        for (const key of ['num_turns','include_has_versions'])
          if (url.searchParams.has(key)) next.searchParams.set(key,url.searchParams.get(key));
        next.searchParams.set('before',page.cursor);
        const timeout=setTimeout(()=>controller.abort(),12000);
        try {
          const r=await original.call(window,next.href,{method:'GET',headers:request.headers,
            mode:'same-origin',credentials:request.credentials,redirect:'error',signal:controller.signal});
          if (!r.ok) return finish(r.status===429?'limited':r.status===401 || r.status===403?'denied':'partial');
          if (!r.headers.get('content-type')?.includes('application/json')) return finish('format');
          data=await r.json();
        } finally { clearTimeout(timeout); }
      }
    } catch {
      if (running===controller) report(id,previous?[]:rows,'partial',pages);
    } finally { if (running===controller) running=null; }
  }
  window.fetch=function fetch(input,init) {
    const result=Reflect.apply(original,this,arguments);
    try {
      const url=new URL(input instanceof Request?input.url:input,location.href);
      if (url.origin===location.origin && route.test(url.pathname) &&
          (init?.method || input?.method || 'GET').toUpperCase()==='GET') {
        const request=new Request(input,init);
        const order=++sequence;
        result.then(response=>read(response,request,order)).catch(()=>{});
      }
    } catch { /* Leave the site's own request untouched. */ }
    return result;
  };
})();
