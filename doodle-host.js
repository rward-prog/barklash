'use strict';
/* ===== Doodle Telephone: host side (uses globals from host.js at call time) ===== */
const DoodleHost=(()=>{
  const D=()=>R.doodle||{};
  const plan=()=>D().plan||{};
  const order=()=>{const o=plan().order||{};return Object.keys(o).map(k=>({i:+k.slice(1),id:o[k]})).sort((a,b)=>a.i-b.i).map(x=>x.id);};
  const N=()=>plan().steps||0;
  const kindOf=s=>s%2===1?'draw':'text';
  const performer=(c,s)=>{const o=order();return o[(c+s-1)%o.length];};
  const entry=(c,s)=>((D().chains||{})['c'+c]||{})['s'+s]||null;
  const isHidden=(c,s)=>!!((D().hidden||{})[`c${c}_s${s}`]);
  const SG=()=>({game:'doodle'});

  async function start(){
    const ps=plist(); if(ps.length<MIN_PLAYERS)return;
    await guard(async()=>{
      const o=shuffle(ps.map(p=>p.id)), n=o.length;
      const want=+((R.settings||{}).steps)||5; const steps=Math.max(2,Math.min(want,n));
      const ord={},prompts={}; const sp=shuffle(DOODLE_PROMPTS);
      o.forEach((id,i)=>{ord['o'+i]=id;prompts['c'+i]=sp[i];});
      await commit({doodle:{plan:{steps,order:ord,prompts}},
        state:{game:'doodle',phase:'dStep',step:1,kind:'draw',seq:seqNext(),endsAt:DB.now()+T.dDraw*1000}});
      sfx.start();
    });
  }
  function doneSet(s){
    const d=new Set(), n=order().length;
    for(let c=0;c<n;c++){ if(entry(c,s))d.add(performer(c,s)); }
    return d;
  }
  async function endStep(){
    await guard(async()=>{
      const st=S(),s=st.step,n=order().length,u={};
      for(let c=0;c<n;c++){
        if(!entry(c,s))u[`doodle/chains/c${c}/s${s}`]={by:performer(c,s),type:kindOf(s),data:'',skip:true};
      }
      if(s<N()) u.state={game:'doodle',phase:'dStep',step:s+1,kind:kindOf(s+1),seq:seqNext(),endsAt:DB.now()+(kindOf(s+1)==='draw'?T.dDraw:T.dText)*1000};
      else u.state={game:'doodle',phase:'dPick',seq:seqNext()};
      await commit(u);
    });
  }
  function tick(s){
    if(lock===s.seq)return;
    if(s.phase==='dStep'){
      const t=DB.now(), n=order().length;
      if(t>=s.endsAt+1800)endStep();
      else readyThen(doneSet(s.step).size>=n&&n>0,endStep);
    }
  }

  /* ---------- views ---------- */
  function vStep(){
    const st=S(),s=st.step,total=N(),isDraw=st.kind==='draw';
    const grid=h('div',{class:'chipgrid'});
    plist().filter(p=>order().includes(p.id)).forEach(p=>grid.append(h('span',{class:'chip','data-id':p.id,text:p.name})));
    cur.patch=()=>{const d=doneSet(s);[...grid.children].forEach(c=>c.classList.toggle('done',d.has(c.dataset.id)));};
    setTimeout(cur.patch,0);
    const title=s===1?'Draw your starting prompt!':(isDraw?'Draw what the words say!':'Describe the drawing!');
    return h('div',{},
      h('div',{class:'roundhead'},h('div',{},h('h1',{text:`Step ${s} of ${total}`}),h('div',{class:'sub',text:title+' Chips turn green when you finish.'})),timerEl(isDraw?T.dDraw:T.dText)),
      grid,
      h('div',{class:'bottomrow'},murphy(isDraw?'paws':'sideeye',pick(isDraw?['Draw like nobody is watching. (Everybody is watching.)','Stick figures welcome.','Use the Murphy stamps!']:['What do you SEE?','Describe it. Make it weird.','Short and silly wins.']))));
  }

  function vPick(){
    const n=order().length, viewed=D().viewed||{};
    const grid=h('div',{class:'dchains'});
    for(let c=0;c<n;c++){
      const starter=order()[c];
      const b=h('button',{class:'dchain'+(viewed['c'+c]?' seen':''),onclick:()=>{sfx.unlock();commit({state:{game:'doodle',phase:'dShow',chain:c,k:0,seq:seqNext()}});}},
        h('div',{class:'dn',text:pname(starter)+"'s chain"}),h('div',{class:'dsm',text:viewed['c'+c]?'Seen':'Tap to reveal'}));
      grid.append(b);
    }
    const back=h('button',{class:'btn small',text:'Back to game menu',onclick:()=>toLobby()});
    return h('div',{},h('div',{class:'roundhead'},h('h1',{text:'Pick a chain to reveal'})),grid,h('div',{class:'bottomrow'},murphy('up','Which chain got the weirdest? You choose!'),back));
  }

  function entryView(c,s,big){
    const nm=n=>pname(n);
    const sz=big===true?' big':(big==='med'?' med':'');
    if(s===0){
      return {who:nm(order()[c])+"'s starting prompt",node:h('div',{class:'dtext'+sz,text:(plan().prompts||{})['c'+c]||''}),type:'text'};
    }
    const e=entry(c,s)||{},kind=kindOf(s),by=e.by||performer(c,s);
    if(kind==='draw'){
      const bad=isHidden(c,s)||e.skip||!e.data;
      const node=bad?h('div',{class:'dnone'+sz,text:isHidden(c,s)?'(drawing removed)':'(no drawing)'}):Draw.viewer(e.data,sz?sz.trim():'mini');
      return {who:nm(by)+' drew',node,type:'draw',bad};
    }
    const t=clean(e.data); const okT=t&&isClean(t);
    return {who:nm(by)+' wrote',node:h('div',{class:'dtext'+sz,text:e.skip?'(ran out of time)':(okT?t:'(removed)')}),type:'text'};
  }
  function vShow(){
    const st=S(),c=st.chain,total=N();
    const curBox=h('div',{class:'dcur'}),prev=h('div',{class:'dprev'});
    const nextBtn=h('button',{class:'btn mint',text:'Next',onclick:()=>advance()});
    cur.next=()=>advance();
    let shown=-1,hidSig='';
    function advance(){
      const k=S().k;
      if(k<total)DB.update('rooms/'+code,{'state/k':k+1});
      else { DB.update('rooms/'+code,{['doodle/viewed/c'+c]:true,state:{game:'doodle',phase:'dPick',seq:seqNext()}}); }
    }
    cur.patch=()=>{
      const k=S().k||0; const sig=[...Array(k+1).keys()].map(s=>isHidden(c,s)?1:0).join('');
      if(k===shown&&sig===hidSig)return;
      const isNew=k!==shown; shown=k; hidSig=sig;
      const combo=k>=2&&kindOf(k)==='text';           // describing step: show the drawing it describes, big
      const upto=combo?k-1:k;
      prev.replaceChildren(...(combo?[]:[...Array(upto).keys()]).map(s=>{const v=entryView(c,s,false);return h('div',{class:'dmini'},h('div',{class:'dwho',text:v.who}),v.node);}));
      const card=h('div',{class:'dbig'+(isNew?' pop2':'')});
      if(combo){
        const dv=entryView(c,k-1,'med'),tv=entryView(c,k,'med');
        card.append(h('div',{class:'dwho big',text:dv.who}),dv.node,h('div',{class:'dwho big',text:tv.who}),tv.node);
        card.append(h('button',{class:'hide',text:'Hide drawing',onclick:()=>DB.set(`rooms/${code}/doodle/hidden/c${c}_s${k-1}`,true)}));
      } else {
        const v=entryView(c,k,true);
        card.append(h('div',{class:'dwho big',text:v.who}),v.node);
        if(k>0&&kindOf(k)==='draw')card.append(h('button',{class:'hide',text:'Hide',onclick:()=>DB.set(`rooms/${code}/doodle/hidden/c${c}_s${k}`,true)}));
      }
      curBox.replaceChildren(card);
      nextBtn.textContent=k<total?(k===0?'Show the first drawing':'Next'):'Back to chains';
      if(isNew)sfx.reveal();
    };
    setTimeout(cur.patch,0);
    const back=h('button',{class:'ghost',text:'Back to chains',onclick:()=>commit({state:{game:'doodle',phase:'dPick',seq:seqNext()}})});
    return h('div',{},
      h('div',{class:'roundhead'},h('h1',{text:pname(order()[c])+"'s chain"}),back),
      curBox,prev,
      h('div',{class:'bottomrow'},murphy('shock','Whoa. How did that happen?'),nextBtn));
  }
  return {start,tick,views:{dStep:vStep,dPick:vPick,dShow:vShow}};
})();
