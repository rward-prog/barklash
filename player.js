'use strict';
const app=document.getElementById('app');
const SES='qm_session';
let MKOWN=null,MKREJ=null,TPR=null,DPLAN=null,plLoaded=false,code=null,pid=null,myname='',S=undefined,PL={},PLAN=null,OWN=null,unsubs=[],viewKey='',cur={patch(){}},mainEl,hbTimer=null;
const locked={};   // answer key -> text I locked in
let myVote=null;   // matchup vote side
let picks=[];      // last lash picks (item ids, in rank order)

/* ---------- boot ---------- */
function chrome(){
  mainEl=h('main',{class:'pmain'});
  app.replaceChildren(h('header',{class:'ptop'},h('div',{class:'logo',text:"Murphy's Game Night"}),h('button',{class:'ghost',text:'Leave',onclick:leave})),mainEl);
}
function leave(){ sessionStorage.removeItem(SES); location.href=location.pathname; }
function show(el){ mainEl.replaceChildren(el); }
async function main(){
  chrome();
  try{ await DB.init(); }catch(e){ show(h('div',{},h('div',{class:'err',text:"Can't reach the game server. Ask Mr. Ward, or try again in a minute."}),murphy('worried'))); return; }
  let ses=null; try{ses=JSON.parse(sessionStorage.getItem(SES)||'null');}catch(e){}
  if(ses&&ses.code&&ses.pid){
    try{
      const p=await DB.get(`rooms/${ses.code}/players/${ses.pid}`); const st=await DB.get(`rooms/${ses.code}/state`);
      if(p&&st&&st.phase!=='ended'){ code=ses.code;pid=ses.pid;myname=p.name; attach(); return; }
    }catch(e){}
    sessionStorage.removeItem(SES);
  }
  joinForm();
}

/* ---------- join ---------- */
function joinForm(msg){
  const qs=new URLSearchParams(location.search);
  const codeIn=h('input',{class:'inp code',maxlength:4,placeholder:'CODE',autocomplete:'off',autocapitalize:'characters',inputmode:'text','aria-label':'Room code',value:(qs.get('room')||'').toUpperCase().slice(0,4)});
  const nameIn=h('input',{class:'inp',maxlength:12,placeholder:'First name only',autocomplete:'off','aria-label':'Your first name'});
  const err=h('div',{class:'err',style:msg?'':'display:none',text:msg||''});
  const btn=h('button',{class:'btn pink',text:'Join the game',onclick:go});
  async function go(){
    err.style.display='none'; btn.disabled=true;
    try{
      const c=codeIn.value.trim().toUpperCase(); const prob=nameProblem(nameIn.value); const nm=cleanName(nameIn.value);
      if(c.length!==4)throw new Error('Type the 4-letter code from the big screen.');
      if(prob)throw new Error(prob);
      const room=await DB.get('rooms/'+c);
      if(!room||!room.state||room.state.phase==='ended')throw new Error("Can't find that room. Check the code.");
      const players=room.players||{}; const started=room.state.phase!=='lobby';
      const ex=Object.entries(players).find(([id,p])=>String(p.name).toLowerCase()===nm.toLowerCase());
      let id;
      if(ex){
        const stale=DB.now()-(ex[1].seen||0)>15000;
        if(started||stale){ id=ex[0]; }
        else throw new Error(`Someone is already "${nm}". Try "${nm}2".`);
      } else {
        if(Object.keys(players).length>=MAX_PLAYERS)throw new Error('That room is full.');
        id='p_'+Math.random().toString(36).slice(2,8);
        await DB.set(`rooms/${c}/players/${id}`,{name:nm,score:0,joined:DB.now(),seen:DB.now(),late:started?true:null});
      }
      code=c;pid=id;myname=ex?ex[1].name:nm;
      sessionStorage.setItem(SES,JSON.stringify({code,pid}));
      attach();
    }catch(e){ err.textContent=e.message||'Something went wrong. Try again.'; err.style.display=''; btn.disabled=false; }
  }
  [codeIn,nameIn].forEach(i=>i.addEventListener('keydown',e=>{if(e.key==='Enter')go();}));
  show(h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
    murphy('puppy','Hi! I\'m Murphy. Who are you?'),
    h('div',{class:'field'},h('label',{text:'Room code'}),codeIn),
    h('div',{class:'field'},h('label',{text:'Your first name'}),nameIn),
    err,btn));
  (codeIn.value?nameIn:codeIn).focus();
}
function attach(){
  unsubs.forEach(f=>f()); unsubs=[];
  unsubs.push(DB.on(`rooms/${code}/state`,v=>{S=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/players`,v=>{PL=v||{};plLoaded=true;render();}));
  unsubs.push(DB.on(`rooms/${code}/plan`,v=>{PLAN=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/lashOwn/${pid}`,v=>{OWN=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/doodle/plan`,v=>{DPLAN=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/tees/prompts/${pid}`,v=>{TPR=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/mk/own/${pid}`,v=>{MKOWN=v;render();}));
  unsubs.push(DB.on(`rooms/${code}/mk/reject/${pid}`,v=>{MKREJ=v;render();}));
  clearInterval(hbTimer);
  hbTimer=setInterval(()=>{ if(PL[pid])DB.update(`rooms/${code}/players/${pid}`,{seen:DB.now()}).catch(()=>{}); },5000);
  setInterval(paintTimers,250);
}

/* ---------- render ---------- */
function render(){
  if(S===undefined)return;
  if(S===null||S.phase==='ended'){ if(viewKey!=='ended'){viewKey='ended';show(wait('nap','Game over!','Thanks for playing. Great job.'));} return; }
  if(plLoaded&&!PL[pid]){ if(viewKey!=='kicked'){ viewKey='kicked'; sessionStorage.removeItem(SES); unsubs.forEach(f=>f()); unsubs=[]; clearInterval(hbTimer); show(h('div',{style:'display:flex;flex-direction:column;gap:1rem'},wait('worried','You were removed from the game.','Ask Mr. Ward if that was a mistake.'),h('button',{class:'btn',text:'Back to join screen',onclick:()=>{location.href=location.pathname;}}))); } return; }
  const isD=(S.game==='doodle'||S.game==='tees'||S.game==='makeup')&&S.phase!=='lobby';
  const key=[S.phase,S.round,S.idx,S.seq,(PLAN&&S.round&&PLAN['r'+S.round])?1:0,isD&&(S.game==='tees'?(TPR?1:0):(S.game==='makeup'?1:(DPLAN?1:0)))].join('|');
  if(key!==viewKey){
    viewKey=key; cur={patch(){}};
    if(S.phase!=='vote'||true){ /* per-phase local state resets on new key */ }
    const f=isD?(()=>S.game==='tees'?TeesPlayer.view():(S.game==='makeup'?MakeupPlayer.view():DoodlePlayer.view())):({lobby:vLobby,answer:vAnswer,vote:vVote,reveal:vReveal,roundscore:vScore,lashAnswer:vLashAnswer,lashVote:vLashVote,lashReveal:vLashReveal,final:vFinal}[S.phase]||(()=>wait('puppy','...')))
    show(f());
  } else cur.patch();
  paintTimers();
}
function paintTimers(){
  document.querySelectorAll('[data-end]').forEach(el=>{
    const left=Math.max(0,+el.dataset.end-DB.now()),tot=+el.dataset.total||1000;
    el.firstChild.style.width=Math.round(left/tot*100)+'%';
    el.classList.toggle('warn',left<=6000&&left>0);
  });
}
const ptimer=total=>h('div',{class:'ptimer','data-end':S.endsAt,'data-total':total*1000},h('i'));
function wait(m,big,sub){ return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},murphy(m),h('div',{class:'big',text:big}),sub?h('div',{class:'center',text:sub}):null); }
function rankOf(id){ const me=(PL[id]||{}).score||0; return 1+Object.values(PL).filter(p=>(p.score||0)>me).length; }
const ord=n=>n+(['th','st','nd','rd'][(n%100>>3^1&&n%10<4)?n%10:0]);
function scoreBox(){ const s=(PL[pid]||{}).score||0; return h('div',{class:'scorebox'},h('b',{text:s+' pts'}),h('span',{text:`${ord(rankOf(pid))} place of ${Object.keys(PL).length}`})); }

/* ---------- views ---------- */
function vLobby(){
  const list=h('div',{style:'display:flex;flex-wrap:wrap;gap:.5rem;justify-content:center'});
  cur.patch=()=>{ list.replaceChildren(...Object.values(PL).map(p=>h('span',{class:'chip',style:'font-size:1rem',text:p.name}))); };
  setTimeout(cur.patch,0);
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},murphy('bone',`You're in, ${myname}! Watch the big screen.`),list);
}

function myAssign(r){
  const o=(PLAN&&PLAN['r'+r])||{};
  return Object.keys(o).map(k=>Object.assign({i:+k.slice(1)},o[k])).filter(m=>m.a===pid||m.b===pid).sort((x,y)=>x.i-y.i);
}
function answerBox(key,prompt,label){
  const ta=h('textarea',{class:'inp',maxlength:ANSWER_MAX,placeholder:'Type something funny...','aria-label':'Your answer',rows:3});
  ta.value=locked[key]||'';
  const cnt=h('div',{class:'count'});
  const msg=h('div',{class:'locked'});
  const btn=h('button',{class:'btn mint',text:locked[key]?'Update answer':'Lock it in'});
  const upd=()=>{cnt.textContent=`${ta.value.length}/${ANSWER_MAX}`;}; upd();
  ta.addEventListener('input',upd);
  async function send(){
    const t=ta.value.trim();
    if(!t){msg.className='locked bad';msg.textContent='Write something first!';return;}
    if(!isClean(t)){msg.className='locked bad';msg.textContent='Keep it classroom-friendly. Try another one!';return;}
    btn.disabled=true;
    try{ await DB.set(`rooms/${code}/answers/${key}/${pid}`,t.slice(0,ANSWER_MAX)); locked[key]=t; msg.className='locked';msg.textContent='Locked in!'; btn.textContent='Update answer'; }
    catch(e){ msg.className='locked bad'; msg.textContent="Didn't send. Tap again."; }
    btn.disabled=false;
  }
  btn.addEventListener('click',send);
  ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();} });
  if(locked[key])msg.textContent='Locked in!';
  return h('div',{class:'card'},label?h('div',{style:'font-size:.95rem;opacity:.7',text:label}):null,h('div',{class:'pprompt',text:prompt}),h('div',{class:'field',style:'margin-top:.7rem'},ta,cnt),h('div',{style:'margin-top:.4rem;display:flex;flex-direction:column;gap:.5rem'},btn,msg));
}
function vAnswer(){
  const r=S.round, as=myAssign(r);
  if(!as.length)return (PLAN&&PLAN['r'+r])?wait('puppy','You joined mid-round!','Watch the big screen and vote on the answers. You will play in Last Lash.'):wait('nap','Hang tight!','Getting your prompt...');
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
    h('div',{class:'center',text:`Round ${r}`,style:'font-family:var(--font-d);font-size:1.6rem'}),ptimer(T.answer),
    ...as.map((m,k)=>answerBox(`r${r}_${m.i}`,m.prompt,as.length>1?`Prompt ${k+1} of ${as.length}`:null)),
    h('div',{class:'center',text:'Tip: short and silly beats long and clever.'}));
}
function vVote(){
  const m=((PLAN&&PLAN['r'+S.round])||{})['m'+S.idx];
  if(!m)return wait('puppy','Look at the big screen!');
  myVote=null;
  if(m.a===pid||m.b===pid)return wait('sideeye',"You're in this one!","Try to look innocent while everyone votes.");
  const key=`r${S.round}_${S.idx}`; const b=S.ballot||{};
  const btns={};
  const mk=side=>{
    const bt=h('button',{class:'choice '+side,text:(b[side]||{}).text||'',onclick:async()=>{
      myVote=side; Object.entries(btns).forEach(([k,e])=>e.classList.toggle('sel',k===side));
      try{ await DB.set(`rooms/${code}/votes/${key}/${pid}`,side); status.textContent='Vote locked in! Tap the other one to change it.'; }
      catch(e){ status.textContent="Didn't send. Tap again."; }
    }}); btns[side]=bt; return bt;
  };
  const status=h('div',{class:'locked',text:'Tap the funniest answer.',style:'color:#fff'});
  const box=h('div',{style:'display:flex;flex-direction:column;gap:1rem'},mk('a'),mk('b'));
  const delay=Math.max(0,(S.t0||0)+2000-DB.now());
  if(delay>0){ box.style.visibility='hidden'; status.textContent='Get ready...'; setTimeout(()=>{box.style.visibility='';status.textContent='Tap the funniest answer.';},delay); }
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},ptimer(T.vote+2),h('div',{class:'pprompt',text:S.prompt}),box,status);
}
function vReveal(){
  const rv=S.reveal||{}; const mine=[rv.a,rv.b].find(x=>x&&x.pid===pid);
  if(mine){
    const w=mine.pts>=100||rv.quiplash===pid;
    return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
      murphy(rv.quiplash===pid?'shock':(mine.pts>0?'smile':'eyes'),rv.quiplash===pid?'QUIPLASH!':(mine.pts>0?'Nice one!':'Tough crowd...')),
      h('div',{class:'big',text:mine.pts?`+${mine.pts}`:'+0'}),h('div',{class:'center',text:mine.text?`${mine.votes} vote${mine.votes===1?'':'s'}`:'No answer in time'}),scoreBox());
  }
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},wait('smile','Votes are in!','Watch the big screen for the results.'),scoreBox());
}
function vScore(){ return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},murphy('up',`Round ${S.round} done!`),scoreBox()); }
function vLashAnswer(){
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
    h('div',{class:'center',text:'LAST LASH',style:'font-family:var(--font-d);font-size:1.8rem;color:var(--lemon)'}),ptimer(T.lashAnswer),
    answerBox('L',S.prompt,'Everyone answers this one. Big points!'));
}
function vLashVote(){
  picks=[];
  const items=(S.ballot&&S.ballot.items)||{}; const ids=Object.keys(items).sort((a,b)=>+a.slice(1)-+b.slice(1));
  const btns={};
  const status=h('div',{class:'locked',style:'color:#fff'});
  const send=h('button',{class:'btn mint',text:'Send my votes',disabled:true});
  const live=()=>(S&&S.ballot&&S.ballot.items)||{};
  const avail=()=>ids.filter(id=>id!==OWN&&!((live()[id]||{}).hidden));
  const need=()=>Math.min(3,avail().length);
  const paint=()=>{
    ids.forEach(id=>{
      const b=btns[id], it=live()[id]||{};
      b.style.display=(id===OWN)?'none':'';
      if(id===OWN)picks=picks.filter(x=>x!==id);
      b.classList.toggle('gone',!!it.hidden);
      if(it.hidden){b.firstChild.textContent='(answer removed)';picks=picks.filter(x=>x!==id);}
      b.classList.toggle('sel',picks.includes(id));
      const old=b.querySelector('.rank'); if(old)old.remove();
      if(picks.includes(id))b.append(h('span',{class:'rank',text:picks.indexOf(id)+1}));
    });
    send.disabled=picks.length!==need()||need()===0;
    status.textContent=need()===0?'Nothing to vote on!':`Tap your top ${need()} in order: 1st, 2nd, 3rd. (${picks.length}/${need()})`;
  };
  ids.forEach(id=>{
    btns[id]=h('button',{class:'choice',onclick:()=>{
      if(id===OWN||(live()[id]||{}).hidden)return;
      const k=picks.indexOf(id); if(k>=0)picks.splice(k,1); else if(picks.length<need())picks.push(id);
      paint();
    }},h('span',{text:items[id].text||'(answer removed)'}));
  });
  send.addEventListener('click',async()=>{
    const v={p1:picks[0]||'',p2:picks[1]||'',p3:picks[2]||''};
    try{ await DB.set(`rooms/${code}/votes/L/${pid}`,v); status.textContent='Votes sent! You can still change them.'; send.textContent='Update my votes'; }
    catch(e){ status.textContent="Didn't send. Tap again."; }
  });
  cur.patch=paint; setTimeout(paint,0);
  return h('div',{style:'display:flex;flex-direction:column;gap:.9rem'},ptimer(T.lashVote),h('div',{class:'pprompt',text:S.prompt}),status,...ids.map(id=>btns[id]),send);
}
function vLashReveal(){
  const rows=(S.reveal&&S.reveal.rows)||[]; const i=rows.findIndex(x=>x.pid===pid);
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
    murphy(i===0?'shock':(i>=0?'smile':'eyes'),i===0?'You won Last Lash!':(i>=0?'Look at the big screen!':'Look at the big screen!')),
    h('div',{class:'big',text:i>=0?`+${rows[i].pts}`:'+0'}),scoreBox());
}
function vFinal(){
  const r=rankOf(pid);
  return h('div',{style:'display:flex;flex-direction:column;gap:1rem'},
    murphy(r<=3?'stick':'smile',r===1?'YOU WON! Woof!':(r<=3?'Top three! Nice!':'Great game!')),
    h('div',{class:'big',text:'Final scores'}),scoreBox(),h('div',{class:'center',text:'Thanks for playing!'}));
}
main();
