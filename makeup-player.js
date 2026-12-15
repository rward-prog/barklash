'use strict';
/* ===== Murphy's Make 'Em Up Challenge: player side (uses globals from player.js at call time) ===== */
window.MakeupPlayer=(()=>{
  let timer=null;
  const col='display:flex;flex-direction:column;gap:.9rem';
  const LIE_MAX=35;
  const qcard=t=>h('div',{class:'card'},h('div',{class:'pprompt',text:String(t||'').replace('____','_____')}));

  function view(){
    clearInterval(timer);
    switch(S.phase){
      case 'mIntro': return intro();
      case 'mLie': return lie();
      case 'mPick': return vote();
      case 'mReveal': return reveal();
      case 'mScore': return h('div',{style:col},murphy('up','Halfway there!'),scoreBox());
      case 'final': { const r=rankOf(pid); return h('div',{style:col},murphy(r<=3?'stick':'smile',r===1?'YOU WON! Woof!':(r<=3?'Top three! Nice!':'Great game!')),h('div',{class:'big',text:'Final scores'}),scoreBox(),h('div',{class:'center',text:'Thanks for playing!'})); }
    }
    return wait('puppy','Look at the big screen!');
  }
  function intro(){
    return h('div',{style:col},
      h('div',{class:'center',text:`Question ${S.q+1} of ${S.total}`,style:'font-family:var(--font-d);font-size:1.6rem'}),
      S.double?h('div',{class:'dblbadge center',text:'DOUBLE POINTS!'}):null,
      qcard(S.qtext),
      (S.liars||true)?murphy('puppy','Get ready...'):null);
  }
  function lie(){
    const mine=S.liars&&S.liars[pid];
    if(!mine)return h('div',{style:col},ptimer(T.mLie),qcard(S.qtext),wait('sideeye','Others are making up fake answers!','Get ready to find the truth. Do not say the answer out loud!'));
    let sent=false,lastText='';
    const ta=h('textarea',{class:'inp',maxlength:LIE_MAX,rows:2,placeholder:'A fake answer that sounds real...','aria-label':'Your fake answer'});
    const cnt=h('div',{class:'count'});const upd=()=>{cnt.textContent=`${ta.value.length}/${LIE_MAX}`;};upd();ta.addEventListener('input',upd);
    const status=h('div',{class:'locked',style:'color:#fff'});
    const btn=h('button',{class:'btn mint',text:'Lock it in'});
    const ideasBox=h('div',{style:'display:none;flex-wrap:wrap;gap:.5rem;justify-content:center'});
    const ideaBtn=h('button',{type:'button',class:'btn small',text:'Give me an idea',onclick:()=>{
      ideasBox.style.display='flex';
      ideasBox.replaceChildren(...(S.ideas||[]).map(t=>h('button',{type:'button',class:'dbtn',text:t,onclick:()=>{ta.value=t;upd();}})));
    }});
    async function send(auto){
      const t=ta.value.trim().slice(0,LIE_MAX);
      if(!t){ if(!auto)status.textContent='Write something first!'; return; }
      if(!isClean(t)){ status.textContent='Keep it classroom-friendly. Try another one!'; return; }
      btn.disabled=true; lastText=t;
      try{ await DB.set(`rooms/${code}/mk/lies/q${S.q}/${pid}`,{text:t}); sent=true; status.style.color='#fff'; status.textContent='Locked in! You can change it until time is up.'; btn.textContent='Change my lie'; }
      catch(e){ status.textContent="Didn't send. Tap again."; }
      btn.disabled=false;
    }
    btn.addEventListener('click',()=>send(false));
    ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(false);} });
    cur.patch=()=>{
      if(sent&&MKREJ&&MKREJ===lastText){ status.style.color='#ffd2e5'; status.textContent="That's too close to the real answer! Try something else."; btn.textContent='Lock it in'; sent=false; }
    };
    timer=setInterval(()=>{ if(DB.now()>=S.endsAt-300){ clearInterval(timer); if(!sent)send(true); } },200);
    return h('div',{style:col},ptimer(T.mLie),qcard(S.qtext),
      h('div',{class:'field'},ta,cnt),btn,ideaBtn,ideasBox,status,
      h('div',{class:'center',text:'Make it sound like the real answer. Fool your friends!'}));
  }
  function vote(){
    const items=(S.ballot&&S.ballot.items)||{},keys=Object.keys(items).sort((a,b)=>+a.slice(1)-+b.slice(1));
    const status=h('div',{class:'locked',style:'color:#fff',text:'Tap the one you think is TRUE.'});
    const btns={},box=h('div',{style:col});
    keys.forEach(k=>{
      btns[k]=h('button',{class:'choice',onclick:async()=>{
        if(k===MKOWN||((S.ballot.items[k]||{}).hidden))return;
        Object.entries(btns).forEach(([kk,e])=>e.classList.toggle('sel',kk===k));
        try{ await DB.set(`rooms/${code}/mk/votes/q${S.q}/${pid}`,k); status.textContent='Locked in! Tap another to change it.'; }catch(e){ status.textContent="Didn't send. Tap again."; }
      }},h('span',{text:items[k].text||''}));
      box.append(btns[k]);
    });
    const paint=()=>{ keys.forEach(k=>{ const b=btns[k],it=(S.ballot.items[k]||{}); b.style.display=(k===MKOWN)?'none':''; b.classList.toggle('gone',!!it.hidden); if(it.hidden)b.firstChild.textContent='(removed)'; }); };
    cur.patch=paint; paint();
    const delay=Math.max(0,(S.t0||0)+1000+800*(S.n||keys.length)+300-DB.now());
    if(delay>0){ box.style.visibility='hidden'; status.textContent='Watch the big screen...'; setTimeout(()=>{box.style.visibility='';status.textContent='Tap the one you think is TRUE.';},delay); }
    return h('div',{style:col},ptimer(1+0.8*(S.n||keys.length)+T.mPick),qcard(S.qtext),S.double?h('div',{class:'dblbadge center',text:'DOUBLE POINTS!'}):null,box,status);
  }
  function reveal(){
    const holder=h('div',{style:col});
    cur.patch=()=>{
      const rv=S.reveal||{},done=(S.k||0)>=((rv.order||[]).length);
      if(!done){ holder.replaceChildren(wait('judge','Watch the big screen!','Who wrote what?')); return; }
      const pts=(rv.scores||{})[pid]||0;
      holder.replaceChildren(murphy(pts?'smile':'eyes',pts?'Nice!':'Better luck next time!'),h('div',{class:'big',text:'+'+pts}),
        h('div',{class:'center',text:'The answer was: '+(rv.answer||'')}),scoreBox());
    };
    cur.patch();
    return holder;
  }
  return {view};
})();
