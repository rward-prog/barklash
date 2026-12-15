'use strict';
/* ===== Murphy's Make 'Em Up Challenge: host side (uses globals from host.js at call time) ===== */
window.MakeupHost=(()=>{
  const TOTAL=Math.max(2,Math.min(10,+(new URLSearchParams(location.search).get('mkq'))||10)), LIE_MAX=35, STAG=0.8;
  const MK=()=>R.mk||{};
  const plan=()=>MK().plan||{};
  const factOf=q=>FACTS[(plan().qs||{})['q'+q]];
  const dbl=q=>q>=TOTAL-2;
  const NUMS={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20};
  function norm(s){
    s=String(s||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim().replace(/^(the|a|an) /,'');
    return s.split(' ').map(w=>w in NUMS?String(NUMS[w]):w).join(' ');
  }
  function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>1)return 2;const d=[];for(let i=0;i<=m;i++){d[i]=[i];}for(let j=0;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
  function matchesReal(text,f){
    const t=norm(text); if(!t)return false;
    return [f.a].concat(f.alt||[]).some(x=>{const r=norm(x);return t===r||(r.length>=7&&lev(t,r)<=1);});
  }
  const fmt=t=>{t=String(t||'').trim().replace(/\s+/g,' ');return t.charAt(0).toUpperCase()+t.slice(1);};
  const lieOf=(q,pid)=>{const e=((MK().lies||{})['q'+q]||{})[pid];return e&&typeof e.text==='string'?e.text.trim().slice(0,LIE_MAX):'';};
  const bad=(t,f)=>!t||!isClean(t)||matchesReal(t,f);

  /* ---------- flow ---------- */
  async function start(){
    const ps=plist(); if(ps.length<MIN_PLAYERS)return;
    await guard(async()=>{
      const n=ps.length,per=Math.min(n,Math.max(3,Math.min(8,+((R.settings||{}).liars)||4)));
      const idxs=shuffle([...Array(FACTS.length).keys()]).slice(0,TOTAL);
      const order=shuffle(ps.map(p=>p.id)),qs={},liars={}; let c=0;
      idxs.forEach((fi,q)=>{ qs['q'+q]=fi; const l={}; for(let k=0;k<per;k++)l[order[(c+k)%n]]=true; c+=per; liars['q'+q]=l; });
      const u={mk:{plan:{qs,liars}},votes:null,answers:null,state:introState(0,qs)};
      ps.forEach(p=>u['players/'+p.id+'/score']=0);
      await commit(u); sfx.start();
    });
  }
  function introState(q,qs,seqOverride){
    const f=FACTS[qs['q'+q]];
    return {game:'makeup',phase:'mIntro',q,total:TOTAL,double:dbl(q),qtext:f.q,seq:seqOverride||seqNext(),endsAt:DB.now()+3800};
  }
  const startQ=q=>guard(()=>commit({'mk/reject':null,'mk/own':null,state:introState(q,plan().qs||{})}));
  async function beginLie(){
    await guard(async()=>{
      const s=S(),f=factOf(s.q),liars=(plan().liars||{})['q'+s.q]||{};
      await commit({state:{game:'makeup',phase:'mLie',q:s.q,total:TOTAL,double:dbl(s.q),qtext:f.q,seq:seqNext(),endsAt:DB.now()+T.mLie*1000,liars,ideas:shuffle(f.decoys).slice(0,3)}});
    });
  }
  const liarsDone=()=>{const s=S(),f=factOf(s.q);return Object.keys(s.liars||{}).every(p=>{const t=lieOf(s.q,p);return t&&!bad(t,f);});};
  let rejBusy=false;
  function tidyRejects(){
    const s=S(),f=factOf(s.q); if(!f||rejBusy)return;
    const upd={};
    Object.keys(s.liars||{}).forEach(p=>{
      const t=lieOf(s.q,p),cur=(MK().reject||{})[p]||null;
      if(t){ if(bad(t,f)){ if(cur!==t)upd['mk/reject/'+p]=t; } else if(cur)upd['mk/reject/'+p]=null; }
    });
    if(Object.keys(upd).length){rejBusy=true;commit(upd).catch(()=>{}).finally(()=>{rejBusy=false;});}
  }
  async function endLie(){
    await guard(async()=>{
      const s=S(),q=s.q,f=factOf(q),liarIds=Object.keys(s.liars||{});
      const map=new Map(); let got=0;
      liarIds.forEach(pid=>{const t=lieOf(q,pid); if(t&&!bad(t,f)){got++;const k=norm(t);if(!map.has(k))map.set(k,{text:fmt(t),by:[pid],real:false});else map.get(k).by.push(pid);}});
      const lies=[...map.values()];
      const used=new Set([norm(f.a),...lies.map(l=>norm(l.text))]);
      let fillN=Math.max(liarIds.length-got,3-lies.length);
      for(const d of shuffle(f.decoys)){ if(fillN<=0)break; if(used.has(norm(d)))continue; used.add(norm(d)); lies.push({text:fmt(d),by:[],real:false}); fillN--; }
      const opts=shuffle(lies.concat([{text:fmt(f.a),by:[],real:true}]));
      const items={},secret={},own={};
      opts.forEach((o,i)=>{const k='o'+i;items[k]={text:o.text};secret[k]=o.real?{real:true}:{by:o.by};o.by.forEach(p=>{own[p]=k;});});
      const N=opts.length,t0=DB.now();
      await commit({'mk/secret':secret,'mk/own':own,'mk/reject':null,
        state:{game:'makeup',phase:'mPick',q,total:TOTAL,double:dbl(q),qtext:f.q,seq:seqNext(),t0,n:N,endsAt:t0+(1+STAG*N+T.mPick)*1000,ballot:{items}}});
    });
  }
  const itemsNow=()=>((S().ballot||{}).items)||{};
  function validVotes(){
    const s=S(),items=itemsNow(),sec=MK().secret||{},vs=((MK().votes||{})['q'+s.q])||{},out={};
    for(const [vp,k] of Object.entries(vs)){
      if(!(R.players||{})[vp]||!items[k]||items[k].hidden)continue;
      if(sec[k]&&sec[k].by&&sec[k].by.includes(vp))continue;
      (out[k]=out[k]||[]).push(vp);
    }
    return out;
  }
  async function endPick(){
    await guard(async()=>{
      const s=S(),q=s.q,f=factOf(q),items=itemsNow(),sec=MK().secret||{},mult=dbl(q)?2:1,vv=validVotes(),scores={};
      const rows=Object.keys(items).filter(k=>!items[k].hidden).map(k=>{
        const real=!!(sec[k]&&sec[k].real),by=(sec[k]&&sec[k].by)||[],voters=vv[k]||[];
        let pts=0;
        if(real){ pts=100*mult; voters.forEach(p=>{scores[p]=(scores[p]||0)+pts;}); }
        else { pts=by.length?50*mult*voters.length:0; by.forEach(p=>{scores[p]=(scores[p]||0)+50*mult*voters.length;}); }
        return {key:k,text:items[k].text,real,by:by.map(pname),voters:voters.map(pname),n:voters.length,pts};
      });
      const lies=rows.filter(r=>!r.real).sort((a,b)=>a.n-b.n||(a.text>b.text?1:-1)),truth=rows.find(r=>r.real);
      const order=lies.concat(truth?[truth]:[]);
      const u={state:{game:'makeup',phase:'mReveal',q,total:TOTAL,double:dbl(q),qtext:f.q,seq:seqNext(),k:0,mult,reveal:{order,scores,answer:fmt(f.a)}}};
      for(const [pid,pts] of Object.entries(scores))u['players/'+pid+'/score']=(((R.players||{})[pid]||{}).score||0)+pts;
      await commit(u);
    });
  }
  async function hide(key){ const s=S(); if(s.phase!=='mPick')return; await DB.update(`rooms/${code}/state/ballot/items/${key}`,{hidden:true,text:''}); }
  async function afterReveal(){
    await guard(async()=>{
      const s=S(),q=s.q;
      if(q+1>=TOTAL)await commit({state:{game:'makeup',phase:'final',seq:seqNext()}});
      else if(q===4)await commit({state:{game:'makeup',phase:'mScore',q,total:TOTAL,seq:seqNext()}});
      else await commit({'mk/reject':null,'mk/own':null,state:introState(q+1,plan().qs||{})});
    });
  }
  const afterScore=()=>startQ(S().q+1);

  function tick(s){
    if(s.phase==='mLie')tidyRejects();
    if(lock===s.seq)return;
    const t=DB.now();
    switch(s.phase){
      case 'mIntro': if(t>=s.endsAt)beginLie(); break;
      case 'mLie': if(t>=s.endsAt+1500)endLie(); else readyThen(liarsDone(),endLie); break;
      case 'mPick': { const n=Object.values(validVotes()).reduce((a,b)=>a+b.length,0),tot=plist().length; if(t>=s.endsAt)endPick(); else readyThen(tot>0&&n>=tot,endPick); break; }
    }
  }

  /* ---------- views ---------- */
  const qCard=(txt,cls)=>h('div',{class:'promptcard '+(cls||''),text:txt.replace('____','_____')});
  function vIntro(){
    const s=S();
    return h('div',{style:'text-align:center'},
      h('div',{class:'roundhead'},h('h1',{text:`Question ${s.q+1} of ${s.total}`}),s.double?h('div',{class:'dblbadge',text:'DOUBLE POINTS!'}):null),
      qCard(s.qtext,'mkbig'),
      h('div',{class:'bottomrow'},murphy('puppy',s.double?'Last questions. Everything counts double!':pick(['Here it comes...','Get ready to make something up!']))));
  }
  function vLie(){
    const s=S(),grid=h('div',{class:'chipgrid'});
    Object.keys(s.liars||{}).forEach(pid=>grid.append(h('span',{class:'chip','data-id':pid,text:pname(pid)})));
    cur.patch=()=>{ const f=factOf(S().q); [...grid.children].forEach(c=>{const t=lieOf(S().q,c.dataset.id);c.classList.toggle('done',!!t&&!bad(t,f));}); };
    setTimeout(cur.patch,0);
    const n=Object.keys(s.liars||{}).length,all=plist().length;
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Make up a fake answer!'}),h('div',{class:'sub',text:n<all?'Only these players are writing fake answers. Everyone else will hunt for the truth.':'Write a fake answer that sounds real.'})),timerEl(T.mLie)),
      qCard(s.qtext),grid,
      h('div',{class:'bottomrow'},murphy('sideeye',pick(['Sound believable. Sound confident.','Short and sneaky wins.','Do NOT write the real answer!']))));
  }
  function vPick(){
    const s=S(),items=s.ballot.items,keys=Object.keys(items).sort((a,b)=>+a.slice(1)-+b.slice(1));
    const prog=h('div',{class:'progress'}),grid=h('div',{class:'mkgrid'+(keys.length>6?' dense':'')});
    keys.forEach((k,i)=>grid.append(h('div',{class:'mkopt later','data-key':k,style:`animation-delay:${1+STAG*i}s`},h('span',{text:items[k].text}),h('button',{class:'hide',text:'Hide',onclick:()=>hide(k)}))));
    cur.patch=()=>{
      const its=itemsNow();
      [...grid.children].forEach(c=>{const it=its[c.dataset.key]||{};if(it.hidden){c.classList.add('removed');c.firstChild.textContent='(removed)';}});
      prog.textContent=`${Object.values(validVotes()).reduce((a,b)=>a+b.length,0)} of ${plist().length} votes in`;
    };
    setTimeout(cur.patch,0);
    keys.forEach((k,i)=>setTimeout(()=>sfx.join(),(1+STAG*i)*1000));
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:'Which one is the TRUTH?'}),h('div',{class:'sub',text:'Pick on your screen. You can\'t pick your own.'+(s.double?' Double points!':'')})),timerEl(1+STAG*s.n+T.mPick)),
      qCard(s.qtext),grid,
      h('div',{class:'bottomrow'},murphy('judge',pick(['One of these is real...','Trust nobody.'])),prog));
  }
  function vReveal(){
    const s=S(),rv=s.reveal,order=rv.order||[];
    const grid=h('div',{class:'mkgrid'+(order.length>6?' dense':'')});
    const byKey={}; order.forEach(r=>{byKey[r.key]=r;});
    const cards={};
    [...order].sort((a,b)=>+a.key.slice(1)-+b.key.slice(1)).forEach(r=>{cards[r.key]=h('div',{class:'mkopt','data-key':r.key},h('span',{class:'mtxt',text:r.text}));grid.append(cards[r.key]);});
    let shown=0;
    const nextBtn=h('button',{class:'btn mint',onclick:()=>advance()});
    cur.next=()=>advance();
    function advance(){ const k=S().k||0; if(k<order.length)DB.update('rooms/'+code,{'state/k':k+1}); else afterReveal(); }
    function mark(i,quiet){
      const r=order[i],c=cards[r.key]; if(!c)return;
      c.classList.add('rv'); c.classList.add(r.real?'truth':'lie');
      const info=h('div',{class:'mkinfo'});
      if(r.real){
        info.append(h('div',{class:'mkby',text:'THE TRUTH!'}),h('div',{class:'mkvot',text:r.voters.length?'Found it: '+r.voters.join(', '):'Nobody found it!'}));
        if(r.voters.length)info.append(h('div',{class:'mkpts',text:'+'+(100*(s.mult||1))+' each'}));
      } else {
        info.append(h('div',{class:'mkby',text:r.by.length?'Written by '+r.by.join(' + '):"A decoy from Murphy"}),h('div',{class:'mkvot',text:r.voters.length?'Fooled: '+r.voters.join(', '):'Fooled nobody'}));
        if(r.by.length&&r.voters.length)info.append(h('div',{class:'mkpts',text:'+'+(50*(s.mult||1)*r.voters.length)+(r.by.length>1?' each':'')}));
      }
      c.append(info);
      if(!quiet){ r.real?sfx.quip():sfx.reveal(); }
    }
    cur.patch=()=>{
      const k=Math.min(S().k||0,order.length);
      while(shown<k){mark(shown,shown<k-1);shown++;}
      nextBtn.textContent=k<order.length?(k===0?'Reveal the first lie':(k===order.length-1?'Reveal the truth!':'Next lie')):(s.q+1>=s.total?'Final scores':(s.q===4?'Halfway scores':'Next question'));
      mood.src=IMG(k>=order.length?'smile':(k===0?'judge':'shock'));
    };
    const mood=h('img',{class:'sticker',src:IMG('judge'),alt:'Murphy the dog',width:320,height:320});
    setTimeout(cur.patch,0);
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{class:'sub',text:`Question ${s.q+1} of ${s.total}${s.mult>1?'  |  DOUBLE POINTS':''}`})),
      qCard(s.qtext),grid,
      h('div',{class:'bottomrow'},h('div',{class:'murphy'},mood,h('div',{class:'bubble',text:'Who wrote what? Let\'s see...'})),nextBtn));
  }
  function vScore(){
    const btn=h('button',{class:'btn pink',text:'Keep going!',onclick:()=>{sfx.unlock();afterScore();}});
    cur.next=()=>btn.click();
    return h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Halfway there!'})),h('div',{style:'margin:1.2rem 0'},leaderboard()),h('div',{class:'bottomrow'},murphy('up',(S().total-S().q-1)+' more questions. The last 2 are double points!'),btn));
  }
  return {start,tick,views:{mIntro:vIntro,mLie:vLie,mPick:vPick,mReveal:vReveal,mScore:vScore,final:()=>vFinal()}};
})();
