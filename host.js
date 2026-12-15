'use strict';
document.documentElement.classList.add('host');
const app=document.getElementById('app');
let code=null,R={},unsub=null,viewKey='',lock=null,doneAt=0,cur={patch(){},next:null},stageEl,codePill,muteBtn,endBtn,endArmed=false,lastSec=-1;
let muted=localStorage.getItem('qm_mute')==='1';

/* ---------- sound (synth, no files) ---------- */
const sfx=(()=>{
  let ctx;
  const get=()=>{ if(!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}} if(ctx&&ctx.state==='suspended')ctx.resume(); return ctx; };
  function tone(f,d=.12,type='square',v=.07,delay=0){
    if(muted)return; const c=get(); if(!c)return;
    const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+delay;
    o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+d+.03);
  }
  return {
    unlock:get,
    join(){tone(660,.08,'triangle');tone(990,.1,'triangle',.07,.08);},
    tick(){tone(900,.04,'square',.035);},
    start(){[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.08,i*.1));},
    reveal(){tone(392,.1,'triangle');tone(587,.18,'triangle',.07,.1);},
    quip(){[523,659,784,1047,784,1047,1319].forEach((f,i)=>tone(f,.14,'square',.06,i*.08));},
    boo(){tone(220,.25,'sawtooth',.05);tone(165,.35,'sawtooth',.05,.2);},
    end(){[392,523,659,784,659,784,1047].forEach((f,i)=>tone(f,.22,'triangle',.08,i*.14));}
  };
})();

/* ---------- helpers ---------- */
const S=()=>R.state||{};
const plist=()=>Object.entries(R.players||{}).map(([id,p])=>Object.assign({id},p)).sort((a,b)=>(a.joined||0)-(b.joined||0));
const pname=id=>(R.players&&R.players[id]&&R.players[id].name)||'?';
const seqNext=()=>(S().seq||0)+1;
const commit=u=>DB.update('rooms/'+code,u);
const okText=t=>{const c=clean(t);return c&&isClean(c)?c:'';};
function matchups(r){
  const o=(R.plan&&R.plan['r'+r])||{};
  return Object.keys(o).map(k=>Object.assign({i:+k.slice(1)},o[k])).sort((a,b)=>a.i-b.i);
}
function banner(msg){
  let b=document.getElementById('banner');
  if(!b){b=h('div',{id:'banner',class:'err'});app.prepend(b);}
  b.textContent=msg;
}
const joinUrl=()=>location.host+location.pathname.replace(/host(\.html)?$/,'');
const mood=(a)=>pick(a);

/* ---------- boot ---------- */
async function main(){
  buildChrome();
  try{ await DB.init(); }
  catch(e){ banner("Can't reach the game server (Firebase). Check the school network, then reload."); return; }
  const saved=localStorage.getItem('qm_hostroom');
  if(saved){
    try{ const r=await DB.get('rooms/'+saved); if(r&&r.state&&r.state.phase!=='ended'){ attach(saved); return; } }catch(e){}
  }
  await newRoom();
}
function genCode(){const L='BCDFGHJKLMNPRSTVWXZ';let s='';for(let i=0;i<4;i++)s+=L[Math.floor(Math.random()*L.length)];return s;}
async function newRoom(){
  try{
    for(let i=0;i<30;i++){
      const c=genCode(); const ex=await DB.get('rooms/'+c);
      if(!ex||!ex.state){
        await DB.set('rooms/'+c,{created:DB.now(),state:{phase:'lobby',seq:1}});
        localStorage.setItem('qm_hostroom',c); attach(c); return;
      }
    }
  }catch(e){ banner("Couldn't create a game. Check the connection and database rules, then reload."); }
}
function attach(c){
  code=c; viewKey='';
  if(unsub)unsub();
  codePill.textContent=c;
  unsub=DB.on('rooms/'+c,v=>{ R=v||{}; if(R.state)render(); });
  if(!window._tick)window._tick=setInterval(tick,250);
}
function buildChrome(){
  codePill=h('span',{class:'pill',title:'Room code'});
  muteBtn=h('button',{class:'ghost',onclick:()=>{muted=!muted;localStorage.setItem('qm_mute',muted?'1':'0');sfx.unlock();paintMute();}});
  endBtn=h('button',{class:'ghost',onclick:endSession});
  stageEl=h('main',{class:'stage',id:'stage'});
  app.append(h('header',{class:'top'},h('div',{class:'logo',id:'logo',text:"Murphy's Game Night"}),h('div',{class:'topright'},muteBtn,endBtn,codePill)),stageEl);
  paintMute(); endBtn.textContent='End session';
}
function paintMute(){muteBtn.textContent=muted?'Sound: off':'Sound: on';}
async function endSession(){
  if(!endArmed){endArmed=true;endBtn.textContent='Tap again to end';setTimeout(()=>{endArmed=false;endBtn.textContent='End session';},3000);return;}
  endArmed=false; endBtn.textContent='End session';
  if(unsub){unsub();unsub=null;}
  try{ await commit({'state/phase':'ended'}); setTimeout(()=>DB.remove('rooms/'+code),1500); }catch(e){}
  localStorage.removeItem('qm_hostroom');
  stageEl.replaceChildren(h('div',{class:'center'},h('h1',{text:'Session over. Thanks for playing!'}),h('p',{class:'sub',text:'Great job, everyone.'}),h('p',{},h('button',{class:'btn',onclick:()=>location.reload(),text:'Start a new session'}))));
  codePill.textContent='';
}

/* ---------- render ---------- */
let known=null;
function toast(msg){ const t=h('div',{class:'toast',text:msg}); document.body.append(t); sfx.join(); setTimeout(()=>t.remove(),4500); }
function render(){
  const s=S();
  const ids=Object.keys(R.players||{});
  if(known&&s.phase!=='lobby')ids.filter(i=>!known.has(i)).forEach(i=>toast(((R.players[i]||{}).name||'Someone')+' joined the game!'));
  known=new Set(ids);
  const lg=document.getElementById('logo'); if(lg){const g=GAMES[s.game||'barklash']; lg.textContent=(s.phase==='lobby'||!g)?"Murphy's Game Night":(g.short||g.name)+'!';} const key=[s.phase,s.round,s.idx,s.seq].join('|');
  if(key!==viewKey){
    viewKey=key; if(lock!==null&&lock!==s.seq)lock=null; doneAt=0;
    stageEl.replaceChildren(); cur={patch(){},next:null};
    const g=s.game||'barklash';
    const BARK={answer:vAnswer,vote:vVote,reveal:vReveal,roundscore:vRoundScore,lashAnswer:vLashAnswer,lashVote:vLashVote,lashReveal:vLashReveal,final:vFinal};
    const table=s.phase==='lobby'?{lobby:vLobby}:(g==='doodle'?DoodleHost.views:(g==='makeup'?MakeupHost.views:(g==='tees'&&window.TeesHost?TeesHost.views:BARK)));
    const v=(table[s.phase]||(()=>h('div')))();
    stageEl.append(v);
  } else cur.patch();
  updateTimers();
}
function timerEl(total){ return h('div',{class:'timer','data-end':S().endsAt,'data-total':total*1000},h('span',{text:'0'})); }
function updateTimers(){
  const t=DB.now();
  document.querySelectorAll('[data-end]').forEach(el=>{
    const end=+el.dataset.end,tot=+el.dataset.total||1000;
    const left=Math.max(0,end-t),sec=Math.ceil(left/1000);
    el.firstChild.textContent=sec; el.style.setProperty('--p',Math.round(left/tot*100));
    el.classList.toggle('warn',sec<=5&&sec>0);
    if(sec<=5&&sec>0&&sec!==lastSec){lastSec=sec;sfx.tick();}
  });
}

const LINES={
  lobby:["Welcome! Grab a seat. I already did.","Type the code on your computer. I'll wait. I'm great at waiting.","More friends = more jokes. Science."],
  answer:["Be funny. Be fast. Be Murphy.","Write it on YOUR screen. I'm judging already.","Treats for the funniest answer! (There are no treats.)"],
  vote:["Pick the funniest one!","I can't vote. I'm a dog. You can!","Choose wisely. Or chaotically."],
  win:["Winner winner, kibble dinner!","Ooh, that one got me.","Somebody's been practicing."],
  quip:["QUIPLASH! I just barked at the ceiling!","Everyone? EVERYONE?! Legendary."],
  forfeit:["Somebody ran out of time.","One answer showed up. Free points!"],
  none:["Nobody wrote anything. I'm going back to my nap."],
  score:["Look at those numbers!","Somebody's pulling ahead...","The race is on!"],
  lash:["LAST LASH! Everyone writes. Everyone votes. Big points!","This is the big one. Make it count!"],
  lashvote:["Pick your top three. Choose wisely."],
  final:["Best. Game. Ever. (I say that every time.)"]
};

/* ---------- views ---------- */
function vLobby(){
  const chips=h('div',{class:'chips'});
  const startBtn=h('button',{class:'btn pink',text:'Start game',onclick:()=>{sfx.unlock();startGame();}});
  const hint=h('div',{class:'hint'});
  const count=h('span',{class:'pcount'});
  const tiles=h('div',{class:'tiles'});
  const soon=g=>g.soon&&!(window.TeesHost);
  Object.entries(GAMES).forEach(([k,g])=>{
    tiles.append(h('button',{class:'tile','data-game':k,disabled:soon(g),onclick:()=>{sfx.unlock();DB.set('rooms/'+code+'/pick',k);}},
      h('img',{src:IMG(g.mood),alt:'',width:64,height:64}),
      h('div',{},h('div',{class:'tn',text:g.name}),h('div',{class:'td',text:soon(g)?'Coming next!':g.desc}))));
  });
  const stepVal=h('b',{class:'sv'});
  const setSteps=d=>{const v=Math.max(3,Math.min(7,(+((R.settings||{}).steps)||5)+d));DB.set('rooms/'+code+'/settings/steps',v);};
  const stepper=h('div',{class:'stepper'},h('span',{text:'Chain length:'}),h('button',{class:'dbtn',onclick:()=>setSteps(-1),'aria-label':'Fewer steps',text:'\u2212'}),stepVal,h('button',{class:'dbtn',onclick:()=>setSteps(1),'aria-label':'More steps',text:'+'}),h('span',{class:'sm',text:'(never more than the number of players)'}));
  const liarVal=h('b',{class:'sv'});
  const setLiars=d=>{const v=Math.max(3,Math.min(8,(+((R.settings||{}).liars)||4)+d));DB.set('rooms/'+code+'/settings/liars',v);};
  const liarStep=h('div',{class:'stepper'},h('span',{text:'Fake answers per question:'}),h('button',{class:'dbtn',onclick:()=>setLiars(-1),'aria-label':'Fewer',text:'\u2212'}),liarVal,h('button',{class:'dbtn',onclick:()=>setLiars(1),'aria-label':'More',text:'+'}),h('span',{class:'sm',text:'(big groups take turns)'}));
  cur.patch=()=>{
    const ps=plist(), g=R.pick||'barklash';
    const have=new Set([...chips.children].map(c=>c.dataset.id));
    ps.forEach(p=>{ if(!have.has(p.id)){ chips.append(h('span',{class:'chip pop','data-id':p.id},h('span',{class:'nm',text:p.name}),h('button',{class:'kick',title:'Remove '+p.name,'aria-label':'Remove '+p.name,text:'\u00d7',onclick:()=>DB.remove(`rooms/${code}/players/${p.id}`)}))); sfx.join(); } });
    [...chips.children].forEach(c=>{ const p=(R.players||{})[c.dataset.id]; if(!p)c.remove(); else c.querySelector('.nm').textContent=p.name; });
    [...tiles.children].forEach(t=>t.classList.toggle('on',t.dataset.game===g));
    stepper.style.display=g==='doodle'?'flex':'none';
    stepVal.textContent=Math.max(3,Math.min(7,+((R.settings||{}).steps)||5));
    liarStep.style.display=g==='makeup'?'flex':'none'; liarVal.textContent=Math.max(3,Math.min(8,+((R.settings||{}).liars)||4));
    count.textContent=ps.length+' / '+MAX_PLAYERS; count.classList.toggle('full',ps.length>=MAX_PLAYERS);
    startBtn.disabled=ps.length<MIN_PLAYERS;
    startBtn.textContent='Start '+(GAMES[g].short||GAMES[g].name);
    hint.textContent=ps.length<MIN_PLAYERS?`Need at least ${MIN_PLAYERS} players (${ps.length} so far).`:`${ps.length} players ready.${ps.length>=MAX_PLAYERS?' Room is full.':''}`;
  };
  cur.next=()=>{ if(!startBtn.disabled)startBtn.click(); };
  const el=h('div',{class:'lobby'},
    h('div',{},h('div',{class:'joinlabel',text:'On your computer, go to'}),h('div',{class:'joinurl',text:joinUrl()}),h('div',{class:'joinlabel',text:'and type this code:'}),h('div',{class:'bigcode',text:code}),murphy('puppy',pick(LINES.lobby),'')),
    h('div',{},h('div',{class:'whohead'},h('h2',{text:"Who's here?",style:'font-size:2.2rem'}),count),chips,h('h2',{text:'Pick a game',style:'font-size:1.8rem'}),tiles,stepper,liarStep,h('div',{style:'margin-top:1rem'},startBtn),hint));
  setTimeout(cur.patch,0);
  return el;
}

function answeredSet(r){
  const done=new Set(), need={};
  matchups(r).forEach(m=>{ const key=`r${r}_${m.i}`; [m.a,m.b].forEach(p=>{ (need[p]=need[p]||[]).push(key); }); });
  for(const [p,keys] of Object.entries(need)){ if(keys.every(k=>clean(((R.answers||{})[k]||{})[p])))done.add(p); }
  return done;
}
function vAnswer(){
  const s=S(),r=s.round;
  const grid=h('div',{class:'chipgrid'});
  const need=new Set(); matchups(r).forEach(m=>{need.add(m.a);need.add(m.b);});
  plist().forEach(p=>grid.append(h('span',{class:'chip','data-id':p.id,text:p.name})));
  cur.patch=()=>{ const d=answeredSet(r); [...grid.children].forEach(c=>c.classList.toggle('done',d.has(c.dataset.id))); };
  setTimeout(cur.patch,0);
  return h('div',{},
    h('div',{class:'roundhead'},h('div',{},h('h1',{text:`Round ${r}`}),h('div',{class:'sub',text:'Check your screen and write something funny. Chips turn green when you lock in.'})),timerEl(T.answer)),
    grid,
    h('div',{class:'bottomrow'},murphy(r===1?'bone':'leash',pick(LINES.answer))));
}

function eligibleVoters(m){ return plist().filter(p=>p.id!==m.a&&p.id!==m.b); }
function curMatch(){ const s=S(); return matchups(s.round).find(x=>x.i===s.idx); }
function votesIn(){
  const s=S(),m=curMatch(); if(!m)return[0,0];
  const el=eligibleVoters(m).map(p=>p.id);
  const vs=(R.votes&&R.votes[`r${s.round}_${s.idx}`])||{};
  return [el.filter(id=>vs[id]==='a'||vs[id]==='b').length,el.length];
}
function vVote(){
  const s=S(),b=s.ballot||{};
  const prog=h('div',{class:'progress'});
  const mk=(side,cls)=>h('div',{class:'ans later '+cls+(side==='a'?' l1':' l2')},h('button',{class:'hide',title:'Remove this answer',text:'Hide',onclick:()=>hideAnswer(side)}),h('div',{class:'txt',text:(b[side]||{}).text||''}));
  cur.patch=()=>{ const [n,t]=votesIn(); prog.textContent=`${n} of ${t} votes in`; };
  setTimeout(cur.patch,0);
  setTimeout(()=>sfx.join(),1000); setTimeout(()=>sfx.join(),2000);
  return h('div',{},
    h('div',{class:'roundhead'},h('div',{class:'sub',text:`Round ${s.round}, matchup ${s.idx+1} of ${s.count}`}),timerEl(T.vote+2)),
    h('div',{class:'promptcard',text:s.prompt}),
    h('div',{class:'duel'},mk('a','a'),mk('b','b')),
    h('div',{class:'bottomrow'},murphy('judge',pick(LINES.vote)),prog));
}

function vReveal(){
  const s=S(),rv=s.reveal||{};
  const A=rv.a||{},B=rv.b||{};
  const aw=A.pts>B.pts,bw=B.pts>A.pts;
  const side=(x,cls,w,l)=>{
    const txt=x.text||(x.st==='hidden'?'(answer removed)':'(no answer)');
    return h('div',{class:'ans '+cls+(w?' win':'')+(l?' lose':'')},
      h('div',{class:'txt',text:txt}),
      h('div',{class:'who',text:x.name}),
      rv.total?h('div',{class:'votes',text:`${x.votes} vote${x.votes===1?'':'s'}`}):null,
      h('div',{class:'pts','data-to':x.pts,text:'0'}));
  };
  const q=rv.quiplash?h('div',{class:'stamp',text:'QUIPLASH!'}):null;
  const m=rv.quiplash?'shock':(rv.forfeit?'worried':(!A.text&&!B.text?'nap':(Math.abs((A.pts||0)-(B.pts||0))<=10?'sideeye':'smile')));
  const line=rv.quiplash?pick(LINES.quip):(rv.forfeit?pick(LINES.forfeit):(!A.text&&!B.text?pick(LINES.none):pick(LINES.win)));
  const last=s.idx+1>=s.count;
  const nextBtn=h('button',{class:'btn mint',text:last?'Round scores':'Next matchup',onclick:()=>nextAfterReveal()});
  cur.next=()=>nextBtn.click();
  const el=h('div',{},
    h('div',{class:'roundhead'},h('div',{class:'sub',text:`Round ${s.round}, matchup ${s.idx+1} of ${s.count}`})),
    h('div',{class:'promptcard',text:rv.prompt}),
    h('div',{class:'duel',style:'position:relative'},side(A,'a',aw,bw),side(B,'b',bw,aw),q),
    h('div',{class:'bottomrow'},murphy(m,line),nextBtn));
  setTimeout(()=>{
    el.querySelectorAll('.pts').forEach((p,k)=>countUp(p,+p.dataset.to,900,600+k*150));
    if(rv.quiplash)setTimeout(()=>sfx.quip(),600); else if(rv.forfeit||(!A.text&&!B.text))sfx.boo(); else sfx.reveal();
  },0);
  return el;
}
function countUp(el,to,dur,delay){
  if(!to){el.textContent='0';return;}
  const t0=performance.now()+delay;
  const f=n=>{ const p=Math.max(0,Math.min(1,(n-t0)/dur)); el.textContent='+'+Math.round(to*(1-Math.pow(1-p,3))); if(p<1)requestAnimationFrame(f); };
  el.textContent='0'; requestAnimationFrame(f);
}

function leaderboard(showGain){
  const ps=plist().slice().sort((a,b)=>(b.score||0)-(a.score||0)||(a.name>b.name?1:-1));
  const max=Math.max(1,...ps.map(p=>p.score||0));
  const lb=h('div',{class:'lb'+(ps.length>10?' dense':''),style:ps.length>10?`--rows:${Math.ceil(ps.length/2)}`:''});
  ps.forEach((p,i)=>lb.append(h('div',{class:'lbrow'},h('span',{text:i+1}),h('span',{class:'nm',text:p.name}),h('div',{class:'bar'},h('i',{'data-w':Math.max(2,Math.round((p.score||0)/max*100))})),h('span',{class:'sc',text:p.score||0}))));
  setTimeout(()=>lb.querySelectorAll('i').forEach(i=>i.style.width=i.dataset.w+'%'),60);
  return lb;
}
function vRoundScore(){
  const s=S(),r=s.round;
  const btn=h('button',{class:'btn pink',text:r===1?'Round 2':'Last Lash!',onclick:()=>{sfx.unlock();r===1?startRound(2):startLash();}});
  cur.next=()=>btn.click();
  return h('div',{},h('div',{class:'roundhead'},h('h1',{text:`Scores after round ${r}`})),h('div',{style:'margin:1.4rem 0'},leaderboard()),h('div',{class:'bottomrow'},murphy('up',pick(LINES.score)),btn));
}

function lashChips(key){
  const grid=h('div',{class:'chipgrid'});
  plist().forEach(p=>grid.append(h('span',{class:'chip','data-id':p.id,text:p.name})));
  return grid;
}
function vLashAnswer(){
  const s=S(); const grid=lashChips();
  cur.patch=()=>{ const a=(R.answers&&R.answers.L)||{}; [...grid.children].forEach(c=>c.classList.toggle('done',!!clean(a[c.dataset.id]))); };
  setTimeout(cur.patch,0);
  return h('div',{},
    h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Last Lash!'}),h('div',{class:'sub',text:'Everybody answers the same prompt. Big points on the line.'})),timerEl(T.lashAnswer)),
    h('div',{class:'promptcard',text:s.prompt}),grid,
    h('div',{class:'bottomrow'},murphy('paws',pick(LINES.lash))));
}
function vLashVote(){
  const s=S(); const items=((s.ballot||{}).items)||{};
  const prog=h('div',{class:'progress'});
  const grid=h('div',{class:'lashgrid'+(Object.keys(items).length>10?' dense':'')});
  Object.keys(items).sort((a,b)=>+a.slice(1)-+b.slice(1)).forEach(id=>{
    const it=items[id];
    grid.append(h('div',{class:'lrow','data-id':id},h('span',{text:it.text||'(answer removed)'}),h('button',{class:'hide',text:'Hide',onclick:()=>DB.update(`rooms/${code}/state/ballot/items/${id}`,{hidden:true,text:''})})));
  });
  cur.patch=()=>{
    const its=((S().ballot||{}).items)||{};
    [...grid.children].forEach(c=>{ const it=its[c.dataset.id]||{}; if(it.hidden){ c.classList.add('removed'); c.firstChild.textContent='(answer removed)'; } });
    const vs=(R.votes&&R.votes.L)||{}; const n=plist().filter(p=>vs[p.id]).length; prog.textContent=`${n} of ${plist().length} ballots in`;
  };
  setTimeout(cur.patch,0);
  return h('div',{},
    h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Vote!'}),h('div',{class:'sub',text:'Pick your top 3 on your screen. You can\'t vote for your own.'})),timerEl(T.lashVote)),
    h('div',{class:'promptcard',text:s.prompt}),grid,
    h('div',{class:'bottomrow'},murphy('sideeye',pick(LINES.lashvote)),prog));
}
function vLashReveal(){
  const s=S(),rv=s.reveal||{},allRows=rv.rows||[],rows=allRows.slice(0,6);
  const list=h('div',{class:'lrev'});
  const n=rows.length;
  rows.forEach((x,i)=>{
    const rank=i+1, delay=(n-1-i)*1.6;
    list.append(h('div',{class:'lrr'+(rank===1?' first':''),style:`animation-delay:${delay}s`},
      h('span',{class:'rk',text:rank}),
      h('div',{},h('div',{class:'t',text:x.text}),h('div',{class:'by',text:`${x.name}  |  1sts: ${x.c1}, 2nds: ${x.c2}, 3rds: ${x.c3}`})),
      h('span',{class:'pp',text:'+'+x.pts})));
  });
  const btn=h('button',{class:'btn pink',text:'Final scores',onclick:()=>{sfx.unlock();toFinal();}});
  cur.next=()=>btn.click();
  setTimeout(()=>{ for(let i=0;i<n;i++)setTimeout(()=>sfx.reveal(),(n-1-i)*1600); },0);
  return h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Last Lash results'})),h('div',{class:'sub',text:rv.prompt+(allRows.length>6?`  (top 6 of ${allRows.length} shown)`:'')}),list,h('div',{class:'bottomrow'},murphy('shock','Whoa. Look at that!'),btn));
}

const CROWN='<svg class="crown" viewBox="0 0 64 44" xmlns="http://www.w3.org/2000/svg"><path d="M4 38 L8 10 L22 24 L32 4 L42 24 L56 10 L60 38 Z" fill="#ffd93d" stroke="#1f1147" stroke-width="4" stroke-linejoin="round"/><circle cx="8" cy="9" r="4" fill="#ff4d94" stroke="#1f1147" stroke-width="2.5"/><circle cx="32" cy="4" r="4" fill="#2fe3b0" stroke="#1f1147" stroke-width="2.5"/><circle cx="56" cy="9" r="4" fill="#41b9ff" stroke="#1f1147" stroke-width="2.5"/></svg>';
function vFinal(){
  const ps=plist().slice().sort((a,b)=>(b.score||0)-(a.score||0));
  const col=(p,cls,crown)=>{ if(!p)return h('div',{class:'pcol '+cls}); const c=h('div',{class:'pcol '+cls});
    if(crown){const w=h('div');w.innerHTML=CROWN;c.append(w.firstChild);}
    c.append(h('div',{class:'pn',text:p.name}),h('div',{class:'blk'},h('b',{text:p.score||0}),h('span',{text:cls==='p1'?'1st':cls==='p2'?'2nd':'3rd'}))); return c; };
  const rest=h('div',{class:'lb'+(ps.length>11?' dense':''),style:ps.length>11?`--rows:${Math.ceil((ps.length-3)/2)}`:''});
  ps.slice(3).forEach((p,i)=>rest.append(h('div',{class:'lbrow',style:'grid-template-columns:2.4rem 1fr 4rem'},h('span',{text:i+4}),h('span',{text:p.name}),h('span',{class:'sc',text:p.score||0}))));
  const again=h('button',{class:'btn pink',text:'Back to game menu',onclick:()=>playAgain()});
  const el=h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Final scores'})),
    h('div',{class:'final'},h('div',{class:'podium'},col(ps[1],'p2'),col(ps[0],'p1',true),col(ps[2],'p3')),h('div',{},rest,h('div',{style:'margin-top:1rem'},murphy('stick',pick(LINES.final))))),
    h('div',{class:'bottomrow'},h('span'),again));
  const cols=['#ffd93d','#ff4d94','#2fe3b0','#41b9ff','#fff'];
  for(let i=0;i<36;i++){ const c=h('i',{class:'confetti',style:`left:${Math.random()*100}%;background:${cols[i%5]};animation-duration:${3+Math.random()*3}s;animation-delay:${2.6+Math.random()*3}s;border-radius:${i%2?'50%':'2px'}`}); el.append(c); }
  setTimeout(()=>sfx.end(),1700);
  return el;
}

/* ---------- game flow (host is the referee) ---------- */
function makePlan(pids,prompts){
  // One prompt per player per round: players are paired up, each pair answers the same prompt.
  // With an odd count, one player also gets a second prompt.
  const plan={},prev=new Set(); let pi=0;
  for(const r of [1,2]){
    let pairs;
    for(let t=0;t<80;t++){
      const p=shuffle(pids); pairs=[];
      for(let i=0;i+1<p.length;i+=2)pairs.push([p[i],p[i+1]]);
      if(p.length%2)pairs.push([p[p.length-1],pick(p.slice(0,-1))]);
      if(pairs.every(pr=>!prev.has(pr.slice().sort().join('|'))))break;
    }
    plan['r'+r]={};
    pairs.forEach((pr,i)=>{ plan['r'+r]['m'+i]={prompt:prompts[pi++],a:pr[0],b:pr[1]}; prev.add(pr.slice().sort().join('|')); });
  }
  return plan;
}
async function guard(fn){
  const s=S(); if(lock===s.seq)return; lock=s.seq;
  try{ await fn(); }catch(e){ lock=null; banner('Hiccup talking to the server. Trying again...'); setTimeout(()=>{const b=document.getElementById('banner');if(b)b.remove();},3000); }
}
function startGame(){
  const g=R.pick||'barklash';
  if(g==='doodle')return DoodleHost.start();
  if(g==='makeup')return MakeupHost.start();
  if(g==='tees'&&window.TeesHost)return TeesHost.start();
  return startBarklash();
}
async function startBarklash(){
  const ps=plist(); if(ps.length<MIN_PLAYERS)return;
  await guard(async()=>{
    const plan=makePlan(ps.map(p=>p.id),shuffle(PROMPTS));
    const u={plan,lashPrompt:pick(LASH_PROMPTS),answers:null,votes:null,hidden:null,lashmap:null,lashOwn:null,
      state:{game:'barklash',phase:'answer',round:1,seq:seqNext(),endsAt:DB.now()+T.answer*1000}};
    ps.forEach(p=>u['players/'+p.id+'/score']=0);
    await commit(u); sfx.start();
  });
}
async function startRound(r){ await guard(()=>commit({state:{phase:'answer',round:r,seq:seqNext(),endsAt:DB.now()+T.answer*1000}})); }
async function beginVote(r,i){
  const ms=matchups(r), m=ms.find(x=>x.i===i);
  if(!m)return commit({state:{phase:'roundscore',round:r,seq:seqNext()}});
  const key=`r${r}_${i}`, ans=(R.answers&&R.answers[key])||{}, hid=(R.hidden&&R.hidden[key])||{};
  const ta=hid[m.a]?'':okText(ans[m.a]), tb=hid[m.b]?'':okText(ans[m.b]);
  if(ta&&tb){ const t0=DB.now(); return commit({state:{phase:'vote',round:r,idx:i,seq:seqNext(),t0,endsAt:t0+(T.vote+2)*1000,prompt:m.prompt,count:ms.length,ballot:{a:{text:ta},b:{text:tb}}}}); }
  return finishMatchup(r,i);
}
function finishMatchup(r,i,hidePid){
  const ms=matchups(r), m=ms.find(x=>x.i===i), key=`r${r}_${i}`;
  const ans=(R.answers&&R.answers[key])||{}, hid=(R.hidden&&R.hidden[key])||{};
  const val=pid=>(pid===hidePid||hid[pid])?'':okText(ans[pid]);
  const ta=val(m.a), tb=val(m.b);
  const mk=(pid,t)=>({pid,name:pname(pid),text:t,votes:0,pts:0,st:t?'ok':((hid[pid]||pid===hidePid)?'hidden':'none')});
  const rv={key,prompt:m.prompt,a:mk(m.a,ta),b:mk(m.b,tb),total:0,quiplash:'',forfeit:false};
  if(ta&&tb){
    const vs=(R.votes&&R.votes[key])||{};
    for(const [vp,c] of Object.entries(vs)){
      if(vp===m.a||vp===m.b||!(R.players||{})[vp])continue;
      if(c==='a')rv.a.votes++; else if(c==='b')rv.b.votes++;
    }
    rv.total=rv.a.votes+rv.b.votes;
    if(rv.total){ rv.a.pts=Math.round(100*rv.a.votes/rv.total); rv.b.pts=100-rv.a.pts; }
    if(rv.total>=3){
      if(rv.a.votes===rv.total){rv.a.pts+=50;rv.quiplash=m.a;}
      else if(rv.b.votes===rv.total){rv.b.pts+=50;rv.quiplash=m.b;}
    }
  } else if(ta||tb){ rv.forfeit=true; (ta?rv.a:rv.b).pts=100; }
  const u={state:{phase:'reveal',round:r,idx:i,seq:seqNext(),endsAt:DB.now()+T.reveal*1000,count:ms.length,reveal:rv}};
  for(const x of [rv.a,rv.b]) if(x.pts)u['players/'+x.pid+'/score']=(((R.players||{})[x.pid]||{}).score||0)+x.pts;
  return commit(u);
}
async function hideAnswer(side){
  const s=S(),m=curMatch(); if(!m||s.phase!=='vote')return;
  const pid=side==='a'?m.a:m.b, key=`r${s.round}_${s.idx}`;
  await guard(async()=>{ await DB.set(`rooms/${code}/hidden/${key}/${pid}`,true); await finishMatchup(s.round,s.idx,pid); });
}
async function nextAfterReveal(){
  await guard(async()=>{ const s=S(); await beginVote(s.round,s.idx+1); });
}
async function endAnswer(){ await guard(async()=>{ const s=S(); await beginVote(s.round,0); }); }
async function endVote(){ await guard(async()=>{ const s=S(); await finishMatchup(s.round,s.idx); }); }
async function startLash(){ await guard(()=>commit({state:{phase:'lashAnswer',seq:seqNext(),endsAt:DB.now()+T.lashAnswer*1000,prompt:R.lashPrompt}})); }
async function endLashAnswer(){
  await guard(async()=>{
    const ans=(R.answers&&R.answers.L)||{}, hid=(R.hidden&&R.hidden.L)||{};
    const items=Object.entries(ans).map(([pid,t])=>[pid,okText(t)]).filter(([pid,t])=>t&&(R.players||{})[pid]&&!hid[pid]);
    if(items.length<2){ await commit({state:{phase:'final',seq:seqNext()}}); return; }
    const sh=shuffle(items),map={},own={},it={};
    sh.forEach(([pid,t],k)=>{const id='x'+k;map[id]=pid;own[pid]=id;it[id]={text:t};});
    await commit({lashmap:map,lashOwn:own,state:{phase:'lashVote',seq:seqNext(),endsAt:DB.now()+T.lashVote*1000,prompt:R.lashPrompt,ballot:{items:it}}});
  });
}
async function endLashVote(){
  await guard(async()=>{
    const items=((S().ballot||{}).items)||{}, map=R.lashmap||{}, votes=(R.votes&&R.votes.L)||{};
    const rows={}; Object.keys(items).forEach(id=>{ if(!items[id].hidden)rows[id]={pid:map[id],name:pname(map[id]),text:items[id].text,c1:0,c2:0,c3:0,pts:0}; });
    for(const [vp,b] of Object.entries(votes)){
      if(!(R.players||{})[vp]||!b)continue;
      const seen=new Set();
      [b.p1,b.p2,b.p3].forEach((id,k)=>{ if(!id||seen.has(id)||!rows[id]||map[id]===vp)return; seen.add(id); rows[id]['c'+(k+1)]++; rows[id].pts+=LASH_PTS[k]; });
    }
    const list=Object.values(rows).sort((a,b)=>b.pts-a.pts||(a.name>b.name?1:-1));
    const u={state:{phase:'lashReveal',seq:seqNext(),reveal:{prompt:R.lashPrompt,rows:list}}};
    list.forEach(x=>{ if(x.pts)u['players/'+x.pid+'/score']=(((R.players||{})[x.pid]||{}).score||0)+x.pts; });
    await commit(u);
  });
}
async function toFinal(){ await guard(()=>commit({state:{phase:'final',seq:seqNext()}})); }
function toLobby(){return playAgain();}
async function playAgain(){
  await guard(async()=>{
    const u={plan:null,answers:null,votes:null,hidden:null,lashmap:null,lashOwn:null,lashPrompt:null,doodle:null,tees:null,mk:null,state:{phase:'lobby',seq:seqNext()}};
    plist().forEach(p=>{u['players/'+p.id+'/score']=0;u['players/'+p.id+'/late']=null;});
    await commit(u);
  });
}

/* ---------- referee loop ---------- */
function allAnswered(r){ const ms=matchups(r); if(!ms.length)return false; return ms.every(m=>{const a=(R.answers&&R.answers[`r${r}_${m.i}`])||{};return clean(a[m.a])&&clean(a[m.b]);}); }
function allLash(){ const a=(R.answers&&R.answers.L)||{}; const ps=plist().filter(p=>!p.late||clean(a[p.id])); return ps.length&&ps.every(p=>clean(a[p.id])); }
function allLashVoted(){ const v=(R.votes&&R.votes.L)||{}; const ps=plist().filter(p=>!p.late||v[p.id]); return ps.length&&ps.every(p=>v[p.id]); }
function readyThen(cond,fn){
  if(cond){ if(!doneAt)doneAt=Date.now(); if(Date.now()-doneAt>1200)fn(); } else doneAt=0;
}
function tick(){
  updateTimers();
  const s=S();
  if(s.game==='doodle'&&s.phase!=='lobby'){DoodleHost.tick(s);return;}
  if(s.game==='makeup'&&s.phase!=='lobby'){MakeupHost.tick(s);return;}
  if(s.game==='tees'&&s.phase!=='lobby'&&window.TeesHost){TeesHost.tick(s);return;}
  if(!s.phase||lock===s.seq)return;
  const t=DB.now();
  switch(s.phase){
    case 'answer': if(t>=s.endsAt)endAnswer(); else readyThen(allAnswered(s.round),endAnswer); break;
    case 'vote': { const [n,tot]=votesIn(); if(t>=s.endsAt)endVote(); else readyThen(tot>0&&n>=tot,endVote); break; }
    case 'reveal': if(t>=s.endsAt+20000)nextAfterReveal(); break;   // safety: waits for Next, auto-moves after a long pause
    case 'lashAnswer': if(t>=s.endsAt)endLashAnswer(); else readyThen(allLash(),endLashAnswer); break;
    case 'lashVote': if(t>=s.endsAt)endLashVote(); else readyThen(allLashVoted(),endLashVote); break;
  }
}
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')return;
  if(e.key===' '||e.key==='ArrowRight'){ if(cur.next){e.preventDefault();cur.next();} }
});
main();
