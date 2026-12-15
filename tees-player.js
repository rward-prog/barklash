'use strict';
/* ===== Tee-rrible Shirts: player side (uses globals from player.js at call time) ===== */
window.TeesPlayer=(()=>{
  let timer=null;
  const col='display:flex;flex-direction:column;gap:.9rem';
  const SW='min(78vw,16rem)';

  function view(){
    clearInterval(timer);
    switch(S.phase){
      case 'tDraw': return vDraw();
      case 'tText': return vText();
      case 'tVote': return vVote();
      case 'tOff': return vOff();
      case 'tReveal': return vReveal();
      case 'tOffReveal': return vOffReveal();
      case 'tScore': return h('div',{style:col},murphy('up','Scores are up on the big screen!'),scoreBox());
      case 'tWin': return wait('smile','The winning shirt!','Look at the big screen.');
      case 'final': { const r=rankOf(pid); return h('div',{style:col},murphy(r<=3?'stick':'smile',r===1?'YOU WON! Woof!':(r<=3?'Top three! Nice!':'Great game!')),h('div',{class:'big',text:'Final scores'}),scoreBox(),h('div',{class:'center',text:'Thanks for playing!'})); }
    }
    return wait('puppy','Look at the big screen!');
  }
  function autosend(fn){ timer=setInterval(()=>{ if(DB.now()>=S.endsAt-300){ clearInterval(timer); fn(true); } },200); }

  function vDraw(){
    if(!TPR)return wait('nap','Hang tight!','Getting your prompt...');
    const k=S.step; let color='#ffffff',sent=false;
    const ed=Draw.editor({bg:color});
    const swatches=h('div',{class:'dcolors tcolors'}); const sbtns=[];
    Tees.COLORS.forEach(([name,hex])=>{ const b=h('button',{type:'button',class:'dsw',style:`background:${hex}`,'aria-label':name+' shirt',onclick:()=>{color=hex;ed.setBg(hex);paint();}}); sbtns.push([hex,b]); swatches.append(b); });
    const paint=()=>sbtns.forEach(([hex,b])=>b.classList.toggle('on',hex===color)); paint();
    const status=h('div',{class:'locked',style:'color:#fff'});
    const root=h('div',{style:col});
    const done=h('button',{class:'btn mint',text:'Done drawing'});
    async function send(){
      if(sent)return; sent=true; done.disabled=true;
      try{ await DB.set(`rooms/${code}/tees/designs/${pid}_${k}`,{by:pid,color,data:ed.getData()}); ed.lock();
        root.replaceChildren(wait('nap','Sent!','Waiting for everyone else...')); }
      catch(e){ sent=false; done.disabled=false; status.textContent="Didn't send. Tap again."; }
    }
    done.addEventListener('click',send);
    root.append(h('div',{class:'center',text:`Shirt ${k} of 2`,style:'font-family:var(--font-d);font-size:1.5rem'}),ptimer(T.tDraw),
      h('div',{class:'card'},h('div',{style:'font-size:.95rem;opacity:.7',text:'Draw something like this (or anything!):'}),h('div',{class:'pprompt',text:TPR['d'+k]||'Anything you like'})),
      h('div',{style:'font-size:.95rem',text:'Shirt color:'}),swatches,ed.el,done,status);
    autosend(send);
    return root;
  }

  function vText(){
    if(!TPR)return wait('nap','Hang tight!','Getting your prompts...');
    let sent=false;
    const mk=n=>{
      const ta=h('textarea',{class:'inp',maxlength:Tees.SLOGAN_MAX,rows:2,placeholder:'Your slogan...','aria-label':'Slogan '+n});
      const cnt=h('div',{class:'count'});const upd=()=>{cnt.textContent=`${ta.value.length}/${Tees.SLOGAN_MAX}`;};upd();ta.addEventListener('input',upd);
      return {ta,box:h('div',{class:'card'},h('div',{style:'font-size:.95rem;opacity:.7',text:`Slogan ${n} of 2`}),h('div',{class:'pprompt',text:TPR['s'+n]||''}),h('div',{class:'field',style:'margin-top:.6rem'},ta,cnt))};
    };
    const a=mk(1),b=mk(2),status=h('div',{class:'locked',style:'color:#fff'});
    const root=h('div',{style:col}); const btn=h('button',{class:'btn mint',text:'Send slogans'});
    async function send(auto){
      if(sent)return;
      const vals=[a.ta.value.trim().slice(0,Tees.SLOGAN_MAX),b.ta.value.trim().slice(0,Tees.SLOGAN_MAX)];
      if(!vals[0]&&!vals[1]){ if(!auto)status.textContent='Write at least one slogan!'; return; }
      if(vals.some(v=>v&&!isClean(v))){ status.textContent='Keep it classroom-friendly. Try something else!'; return; }
      sent=true; btn.disabled=true;
      try{
        for(let n=1;n<=2;n++) if(vals[n-1])await DB.set(`rooms/${code}/tees/slogans/${pid}_${n}`,{by:pid,text:vals[n-1]});
        root.replaceChildren(wait('nap','Sent!','Waiting for everyone else...'));
      }catch(e){ sent=false; btn.disabled=false; status.textContent="Didn't send. Tap again."; }
    }
    btn.addEventListener('click',()=>send(false));
    root.append(ptimer(T.tText),a.box,b.box,btn,status); autosend(send);
    return root;
  }

  /* shirt buttons: fetch the drawings once, then render */
  function shirtBtn(it,label,disabled,onpick){
    const holder=h('div',{class:'center',text:'Loading shirt...'});
    const b=h('button',{type:'button',class:'choice shirtbtn'+(disabled?' gone':''),onclick:()=>{if(!disabled)onpick(b);}},holder,h('div',{class:'sl',text:disabled?'You helped make this one':label}));
    const get=async(n)=>{ try{ const d=await DB.get(`rooms/${code}/tees/designs/${it.d}`); holder.replaceChildren(Tees.shirt({color:it.col,data:d&&d.data,text:it.text,w:SW})); }catch(e){ if(n<5)setTimeout(()=>get(n+1),600); } };
    get(0);
    return b;
  }
  function vVote(){
    const b=S.ballot,strict=S.strict,key=`rooms/${code}/tees/votes/m${S.idx}/${pid}`;
    const okA=Tees.canVote(b,strict,pid,'a'),okB=Tees.canVote(b,strict,pid,'b');
    if(!okA&&!okB)return h('div',{style:col},wait('sideeye','You helped make these!','Sit tight while everyone else votes.'));
    const btns={};
    const status=h('div',{class:'locked',style:'color:#fff',text:'Tap the shirt you like best.'});
    const pickFn=side=>async()=>{
      Object.entries(btns).forEach(([k,e])=>e.classList.toggle('sel',k===side));
      try{ await DB.set(key,side); status.textContent='Vote locked in! Tap the other one to change it.'; }catch(e){ status.textContent="Didn't send. Tap again."; }
    };
    btns.a=shirtBtn(b.a,'Shirt A',!okA,()=>pickFn('a')());
    btns.b=shirtBtn(b.b,'Shirt B',!okB,()=>pickFn('b')());
    return h('div',{style:col},ptimer(T.tVote),btns.a,btns.b,status);
  }
  function vOff(){
    const items=Object.entries((S.ballot||{}).items||{}).sort().map(([k,v])=>Object.assign({key:k},v));
    const key=`rooms/${code}/tees/votes/off/${pid}`,btns={};
    if(items.every(it=>Tees.involved(it,pid)))return wait('sideeye','You helped make them all!','Sit tight.');
    const status=h('div',{class:'locked',style:'color:#fff',text:'Pick your favorite. Double points!'});
    const grid=h('div',{class:'offgrid'});
    items.forEach(it=>{
      const dis=Tees.involved(it,pid);
      const b=shirtBtn(it,'Pick this one',dis,async()=>{
        Object.entries(btns).forEach(([k,e])=>e.classList.toggle('sel',k===it.key));
        try{ await DB.set(key,it.key); status.textContent='Vote locked in! Tap another to change it.'; }catch(e){ status.textContent="Didn't send. Tap again."; }
      });
      btns[it.key]=b; grid.append(b);
    });
    return h('div',{style:col},ptimer(T.tOff),h('div',{class:'center',text:'SHIRT-OFF!',style:'font-family:var(--font-d);font-size:1.8rem;color:var(--lemon)'}),grid,status);
  }
  const mine=(x)=>x&&x.mk&&(x.mk.a===pid||x.mk.w===pid);
  function vReveal(){
    const rv=S.reveal||{},mm=[rv.a,rv.b].filter(mine);
    if(mm.length){
      const pts=mm.reduce((s,x)=>s+(x.pts||0),0),votes=mm.reduce((s,x)=>s+(x.votes||0),0);
      return h('div',{style:col},murphy(rv.ko&&mm.some(x=>x===(rv.ko==='a'?rv.a:rv.b))?'shock':(pts?'smile':'eyes'),pts?'Nice shirt!':'Tough crowd...'),h('div',{class:'big',text:'+'+pts}),h('div',{class:'center',text:`${votes} vote${votes===1?'':'s'} on your shirt`}),scoreBox());
    }
    return h('div',{style:col},wait('smile','Votes are in!','Watch the big screen.'),scoreBox());
  }
  function vOffReveal(){
    const rv=S.reveal||{},mm=(rv.rows||[]).filter(mine);
    if(mm.length){ const pts=mm.reduce((s,x)=>s+(x.pts||0),0); return h('div',{style:col},murphy(pts?'smile':'eyes',pts?'Your shirt made the Shirt-off!':'Close one!'),h('div',{class:'big',text:'+'+pts}),scoreBox()); }
    return h('div',{style:col},wait('smile','Shirt-off results!','Watch the big screen.'),scoreBox());
  }
  return {view};
})();
