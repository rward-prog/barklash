'use strict';
/* ===== Tee-rrible Shirts: host side (uses globals from host.js at call time) ===== */
window.TeesHost=(()=>{
  const TS=()=>R.tees||{};
  const SGM=()=>({game:'tees'});
  const designOf=id=>(TS().designs||{})[id]||null;

  async function start(){
    const ps=plist(); if(ps.length<MIN_PLAYERS)return;
    await guard(async()=>{
      const dp=shuffle(Tees.DRAW_PROMPTS),sp=shuffle(Tees.SLOGAN_PROMPTS),prompts={};
      ps.forEach((p,i)=>{prompts[p.id]={d1:dp[(i*2)%dp.length],d2:dp[(i*2+1)%dp.length],s1:sp[(i*2)%sp.length],s2:sp[(i*2+1)%sp.length]};});
      const u={tees:{prompts},votes:null,
        state:{game:'tees',phase:'tDraw',step:1,seq:seqNext(),endsAt:DB.now()+T.tDraw*1000}};
      ps.forEach(p=>u['players/'+p.id+'/score']=0);
      await commit(u); sfx.start();
    });
  }
  const drawDone=k=>{const s=new Set();plist().forEach(p=>{if(designOf(p.id+'_'+k))s.add(p.id);});return s;};
  const textDone=()=>{const s=new Set(),sl=TS().slogans||{};plist().forEach(p=>{if(sl[p.id+'_1']||sl[p.id+'_2'])s.add(p.id);});return s;};

  async function endDraw(){
    await guard(async()=>{
      const k=S().step,u={};
      plist().forEach(p=>{ if(!designOf(p.id+'_'+k))u[`tees/designs/${p.id}_${k}`]={by:p.id,color:'#ffffff',data:'',skip:true}; });
      u.state=k===1?{game:'tees',phase:'tDraw',step:2,seq:seqNext(),endsAt:DB.now()+T.tDraw*1000}
                   :{game:'tees',phase:'tText',seq:seqNext(),endsAt:DB.now()+T.tText*1000};
      await commit(u);
    });
  }
  function ballotItem(shirt,sid){ return {sid,d:shirt.d,col:shirt.col,text:shirt.text,mk:{a:shirt.a,w:shirt.w}}; }
  function voteState(i,count,shirts,matches){
    const m=matches['m'+i],A=shirts[m.a],B=shirts[m.b];
    const ia=ballotItem(A,m.a),ib=ballotItem(B,m.b);
    const inv=new Set([A.a,A.w,B.a,B.w]);
    const strict=plist().filter(p=>!inv.has(p.id)).length>=3;
    return {game:'tees',phase:'tVote',idx:i,count,seq:seqNext(),endsAt:DB.now()+T.tVote*1000,strict,ballot:{a:ia,b:ib}};
  }
  async function endText(){
    await guard(async()=>{
      const ps=plist(),sl=TS().slogans||{},u={};
      const designs=[],slogans=[];
      ps.forEach(p=>[1,2].forEach(k=>{
        designs.push({id:p.id+'_'+k,by:p.id});
        const id=p.id+'_'+k,e=sl[id]; const t=e&&!e.skip?clean(e.text):'';
        const good=t&&isClean(t)?t.slice(0,Tees.SLOGAN_MAX):pick(Tees.FALLBACK);
        if(!e)u[`tees/slogans/${id}`]={by:p.id,text:'',skip:true};
        slogans.push({id,by:p.id,text:good});
      }));
      let perm=shuffle(slogans);
      for(let t=0;t<400;t++){ perm=shuffle(slogans); if(designs.every((d,i)=>perm[i].by!==d.by))break; }
      const shirts={};
      designs.forEach((d,i)=>{
        const des=designOf(d.id); const col=des&&Tees.OK.has(des.color)?des.color:'#ffffff';
        shirts['s'+i]={d:d.id,s:perm[i].id,a:d.by,w:perm[i].by,col,text:perm[i].text};
      });
      const ids=shuffle(Object.keys(shirts)),matches={};
      for(let i=0;i<ids.length;i+=2)matches['m'+(i/2)]={a:ids[i],b:ids[i+1]};
      const count=Object.keys(matches).length;
      u['tees/shirts']=shirts; u['tees/matches']=matches; u['tees/hidden']=null; u['tees/sv']=null;
      u.state=voteState(0,count,shirts,matches);
      await commit(u);
    });
  }
  function eligibleCount(st){
    return plist().filter(p=>Tees.canVote(st.ballot,st.strict,p.id,'a')||Tees.canVote(st.ballot,st.strict,p.id,'b')).length;
  }
  function validVotes(st){
    const vs=((TS().votes||{})['m'+st.idx])||{},out={a:0,b:0};
    for(const [vp,c] of Object.entries(vs)){
      if(!(R.players||{})[vp]||(c!=='a'&&c!=='b'))continue;
      if(Tees.canVote(st.ballot,st.strict,vp,c))out[c]++;
    }
    return out;
  }
  const mkName=(shirt)=>({art:pname(shirt.mk.a),wri:pname(shirt.mk.w)});
  async function endVote(hideSid){
    await guard(async()=>{
      const st=S(),b=st.ballot,hid=TS().hidden||{};
      const goneA=hid[b.a.sid]||hideSid===b.a.sid, goneB=hid[b.b.sid]||hideSid===b.b.sid;
      const v=(goneA||goneB)?{a:0,b:0}:validVotes(st);
      const total=v.a+v.b;
      const mk=(it,votes,gone)=>Object.assign({sid:it.sid,d:it.d,col:it.col,text:it.text,mk:it.mk,gone:!!gone,votes,pts:gone?0:votes*25},mkName(it));
      const rv={idx:st.idx,count:st.count,total,ko:'',a:mk(b.a,v.a,goneA),b:mk(b.b,v.b,goneB)};
      if(total>=3&&!goneA&&!goneB){ if(v.a===total){rv.a.pts+=100;rv.ko='a';} else if(v.b===total){rv.b.pts+=100;rv.ko='b';} }
      const u={['tees/sv/'+b.a.sid]:v.a,['tees/sv/'+b.b.sid]:v.b};
      if(hideSid)u['tees/hidden/'+hideSid]=true;
      const add={};
      [rv.a,rv.b].forEach(x=>{ if(x.pts){ add[x.mk.a]=(add[x.mk.a]||0)+x.pts; add[x.mk.w]=(add[x.mk.w]||0)+x.pts; } });
      for(const [pid,pts] of Object.entries(add))u['players/'+pid+'/score']=(((R.players||{})[pid]||{}).score||0)+pts;
      u.state={game:'tees',phase:'tReveal',idx:st.idx,count:st.count,seq:seqNext(),endsAt:DB.now()+T.reveal*1000,reveal:rv};
      await commit(u);
    });
  }
  async function hide(sid){ const st=S(); if(st.phase!=='tVote')return; await endVote(sid); }
  async function nextAfterReveal(){
    await guard(async()=>{
      const st=S(),shirts=TS().shirts||{},matches=TS().matches||{};
      if(st.idx+1<st.count)await commit({state:voteState(st.idx+1,st.count,shirts,matches)});
      else await commit({state:{game:'tees',phase:'tScore',seq:seqNext()}});
    });
  }
  async function startOff(){
    await guard(async()=>{
      const shirts=TS().shirts||{},sv=TS().sv||{},hid=TS().hidden||{};
      const top=shuffle(Object.keys(shirts).filter(k=>!hid[k])).sort((a,b)=>(sv[b]||0)-(sv[a]||0)).slice(0,4);
      const items={}; top.forEach((sid,i)=>{items['o'+i]=ballotItem(shirts[sid],sid);});
      await commit({state:{game:'tees',phase:'tOff',seq:seqNext(),endsAt:DB.now()+T.tOff*1000,ballot:{items}}});
    });
  }
  const offItems=()=>{const it=(S().ballot||{}).items||{};return Object.keys(it).sort().map(k=>Object.assign({key:k},it[k]));};
  function offValid(){
    const vs=(TS().votes||{}).off||{},items=offItems(),out={};
    for(const [vp,c] of Object.entries(vs)){
      const it=items.find(x=>x.key===c);
      if(!(R.players||{})[vp]||!it||Tees.involved(it,vp))continue;
      out[c]=(out[c]||0)+1;
    }
    return out;
  }
  async function endOff(){
    await guard(async()=>{
      const items=offItems(),cnt=offValid(),u={},add={};
      const rows=items.map(it=>{const votes=cnt[it.key]||0;return Object.assign({},it,{votes,pts:votes*50},mkName(it));});
      rows.forEach(x=>{ if(x.pts){add[x.mk.a]=(add[x.mk.a]||0)+x.pts;add[x.mk.w]=(add[x.mk.w]||0)+x.pts;} });
      for(const [pid,pts] of Object.entries(add))u['players/'+pid+'/score']=(((R.players||{})[pid]||{}).score||0)+pts;
      const best=Math.max(...rows.map(r=>r.votes)); const win=rows.findIndex(r=>r.votes===best);
      u.state={game:'tees',phase:'tOffReveal',seq:seqNext(),reveal:{rows,win}};
      await commit(u);
    });
  }
  async function toWin(){ await guard(()=>commit({state:{game:'tees',phase:'tWin',seq:seqNext(),reveal:S().reveal}})); }
  async function toFinal(){ await guard(()=>commit({state:{game:'tees',phase:'final',seq:seqNext()}})); }
  const toScore=null;

  const asked=new Set();
  function tick(s){
    if(s.phase==='tDraw'||s.phase==='tText'){
      const need=plist().filter(p=>!(TS().prompts||{})[p.id]&&!asked.has(p.id));
      if(need.length){const u={};need.forEach(p=>{asked.add(p.id);u['tees/prompts/'+p.id]={d1:pick(Tees.DRAW_PROMPTS),d2:pick(Tees.DRAW_PROMPTS),s1:pick(Tees.SLOGAN_PROMPTS),s2:pick(Tees.SLOGAN_PROMPTS)};});commit(u);}
    }
    if(lock===s.seq)return;
    const t=DB.now(),n=plist().length;
    switch(s.phase){
      case 'tDraw': if(t>=s.endsAt+1800)endDraw(); else readyThen(n>0&&drawDone(s.step).size>=n,endDraw); break;
      case 'tText': if(t>=s.endsAt+1800)endText(); else readyThen(n>0&&textDone().size>=n,endText); break;
      case 'tVote': { const el=eligibleCount(s),v=validVotes(s); if(t>=s.endsAt)endVote(); else readyThen(el>0&&v.a+v.b>=el,endVote); break; }
      case 'tOff': { const el=plist().filter(p=>offItems().some(it=>!Tees.involved(it,p.id))).length,n2=Object.values(offValid()).reduce((a,b)=>a+b,0); if(t>=s.endsAt)endOff(); else readyThen(el>0&&n2>=el,endOff); break; }
      case 'tReveal': if(t>=s.endsAt+20000)nextAfterReveal(); break;
    }
  }

  /* ---------- views ---------- */
  const SH='min(30rem,calc(100vh - 21.5rem),40vw)';
  function chipsView(doneFn){
    const grid=h('div',{class:'chipgrid'});
    plist().forEach(p=>grid.append(h('span',{class:'chip','data-id':p.id,text:p.name})));
    cur.patch=()=>{const d=doneFn();[...grid.children].forEach(c=>c.classList.toggle('done',d.has(c.dataset.id)));};
    setTimeout(cur.patch,0);
    return grid;
  }
  function vDraw(){
    const s=S().step;
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:`Design shirt ${s} of 2`}),h('div',{class:'sub',text:'Pick a shirt color, then draw. Chips turn green when you finish.'})),timerEl(T.tDraw)),
      chipsView(()=>drawDone(s)),
      h('div',{class:'bottomrow'},murphy(s===1?'carrier':'sit',pick(['Murphy stamps look great on shirts.','Bold lines. Big shapes. Go!','Make it worse. Then make it better.']))));
  }
  function vText(){
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Write two slogans!'}),h('div',{class:'sub',text:'Short and silly. Your slogan lands on someone else\'s drawing.'})),timerEl(T.tText)),
      chipsView(textDone),
      h('div',{class:'bottomrow'},murphy('eyes',pick(['Funny words, wrong shirt. That is the game.','Keep it under 40 letters!']))));
  }
  function shirtCard(it,label,opts){
    opts=opts||{};
    const box=h('div',{class:'scard'+(opts.win?' win':'')+(opts.lose?' lose':'')},
      Tees.shirt({color:it.col,data:(designOf(it.d)||{}).data,text:it.text,w:opts.w||SH,gone:it.gone}));
    if(label)box.append(h('div',{class:'dwho',text:label}));
    return box;
  }
  function vVote(){
    const st=S(),b=st.ballot,prog=h('div',{class:'progress'});
    const mk=(it,label)=>{const c=shirtCard(it,label); c.append(h('button',{class:'hide',text:'Hide',onclick:()=>hide(it.sid)})); return c;};
    cur.patch=()=>{prog.textContent=`${validVotes(S()).a+validVotes(S()).b} of ${eligibleCount(S())} votes in`;};
    setTimeout(cur.patch,0);
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{class:'sub',text:`Shirt matchup ${st.idx+1} of ${st.count}. Which one would you wear?`}),timerEl(T.tVote)),
      h('div',{class:'shirts2'},mk(b.a,'Shirt A'),mk(b.b,'Shirt B')),
      h('div',{class:'bottomrow'},murphy('judge',pick(['Which one is worse? In a good way.','Vote for the best (worst) shirt!'])),prog));
  }
  function vReveal(){
    const rv=S().reveal,last=rv.idx+1>=rv.count;
    const side=(x,win,lose)=>{
      const c=shirtCard(x,null,{w:'min(15rem,calc(100vh - 31rem))',win,lose});
      c.append(h('div',{class:'dwho',text:`Art: ${x.art}`}),h('div',{class:'dwho',text:`Slogan: ${x.wri}`}));
      c.append(h('div',{class:'votes',text:x.gone?'removed':`${x.votes} vote${x.votes===1?'':'s'}`}),h('div',{class:'pts','data-to':x.pts,text:'0'}));
      return c;
    };
    const aw=rv.a.votes>rv.b.votes,bw=rv.b.votes>rv.a.votes;
    const nextBtn=h('button',{class:'btn mint',text:last?'Scores':'Next shirts',onclick:()=>nextAfterReveal()});
    cur.next=()=>nextBtn.click();
    const el=h('div',{},
      h('div',{class:'roundhead'},h('div',{class:'sub',text:`Shirt matchup ${rv.idx+1} of ${rv.count}`})),
      h('div',{class:'shirts2',style:'position:relative'},side(rv.a,aw,bw),side(rv.b,bw,aw),rv.ko?h('div',{class:'stamp',text:'KNOCKOUT!'}):null),
      h('div',{class:'bottomrow'},murphy(rv.ko?'shock':(rv.total?'smile':'worried'),rv.ko?'K.O.! Everybody agreed!':pick(['Winner winner, kibble dinner!','Ooh, rough crowd.'])),nextBtn));
    setTimeout(()=>{ el.querySelectorAll('.pts').forEach((p,k)=>countUp(p,+p.dataset.to,900,500+k*150)); rv.ko?sfx.quip():sfx.reveal(); },0);
    return el;
  }
  function vScore(){
    const btn=h('button',{class:'btn pink',text:'Shirt-off!',onclick:()=>{sfx.unlock();startOff();}});
    cur.next=()=>btn.click();
    return h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Scores so far'})),h('div',{style:'margin:1.2rem 0'},leaderboard()),h('div',{class:'bottomrow'},murphy('up','The top 4 shirts go to the Shirt-off. Everyone votes. Double points!'),btn));
  }
  function vOff(){
    const items=offItems(),prog=h('div',{class:'progress'});
    cur.patch=()=>{const el=plist().filter(p=>offItems().some(it=>!Tees.involved(it,p.id))).length;prog.textContent=`${Object.values(offValid()).reduce((a,b)=>a+b,0)} of ${el} votes in`;};
    setTimeout(cur.patch,0);
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Shirt-off!'}),h('div',{class:'sub',text:'Pick your favorite on your screen. Double points!'})),timerEl(T.tOff)),
      h('div',{class:'shirts4'},...items.map(it=>shirtCard(it,null,{w:'min(17.5rem,calc(100vh - 22rem),22vw)'}))),
      h('div',{class:'bottomrow'},murphy('sideeye','Only one can wear the crown...'),prog));
  }
  function vOffReveal(){
    const rv=S().reveal,btn=h('button',{class:'btn pink',text:'And the winner is...',onclick:()=>{sfx.unlock();toWin();}});
    cur.next=()=>btn.click();
    const cards=rv.rows.map((x,i)=>{
      const c=shirtCard(x,null,{w:'min(14.5rem,calc(100vh - 28rem),21vw)',win:i===rv.win,lose:i!==rv.win});
      c.append(h('div',{class:'votes',text:`${x.votes} vote${x.votes===1?'':'s'}`}),h('div',{class:'dwho',text:x.art+' + '+x.wri}));
      return c;
    });
    setTimeout(()=>sfx.reveal(),0);
    return h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Shirt-off results'})),h('div',{class:'shirts4'},...cards),h('div',{class:'bottomrow'},murphy('shock','Whoa. Look at that!'),btn));
  }
  function vWin(){
    const rv=S().reveal,x=rv.rows[rv.win];
    const btn=h('button',{class:'btn pink',text:'Final scores',onclick:()=>{sfx.unlock();toFinal();}});
    cur.next=()=>btn.click();
    setTimeout(()=>sfx.end(),400);
    const el=h('div',{style:'text-align:center'},
      h('h1',{text:'The winning shirt!',style:'font-size:3rem;text-shadow:.2rem .25rem 0 var(--ink)'}),
      h('div',{class:'scard win',style:'margin:.6rem auto'},Tees.shirt({color:x.col,data:(designOf(x.d)||{}).data,text:x.text,w:'min(26rem,calc(100vh - 20rem))'})),
      h('div',{class:'sub',text:`Art by ${x.art}. Slogan by ${x.wri}.`}),
      h('div',{class:'bottomrow'},murphy('smile','Best. Shirt. Ever.'),btn));
    const cols=['#ffd93d','#ff4d94','#2fe3b0','#41b9ff','#fff'];
    for(let i=0;i<30;i++)el.append(h('i',{class:'confetti',style:`left:${Math.random()*100}%;background:${cols[i%5]};animation-duration:${3+Math.random()*3}s;animation-delay:${Math.random()*3}s`}));
    return el;
  }
  return {start,tick,views:{tDraw:vDraw,tText:vText,tVote:vVote,tReveal:vReveal,tScore:vScore,tOff:vOff,tOffReveal:vOffReveal,tWin:vWin,final:()=>vFinal()}};
})();
