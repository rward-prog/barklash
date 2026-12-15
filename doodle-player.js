'use strict';
/* ===== Doodle Telephone: player side (uses globals from player.js at call time) ===== */
const DoodlePlayer=(()=>{
  let timer=null;
  const order=()=>{const o=(DPLAN||{}).order||{};return Object.keys(o).map(k=>({i:+k.slice(1),id:o[k]})).sort((a,b)=>a.i-b.i).map(x=>x.id);};

  function view(){
    clearInterval(timer);
    if(S.phase!=='dStep')return wait('smile','Look at the big screen!','Mr. Ward is picking chains to reveal.');
    if(!DPLAN)return wait('nap','Hang tight!','Getting your turn ready...');
    const o=order(),n=o.length,j=o.indexOf(pid),s=S.step;
    if(j<0)return wait('puppy','You joined mid-game!','Watch the big screen. You will play in the next game.');
    const c=((j-(s-1))%n+n)%n;
    const isDraw=S.kind==='draw';
    const path=`rooms/${code}/doodle/chains/c${c}/s${s}`;
    const root=h('div',{style:'display:flex;flex-direction:column;gap:.9rem'});
    const total=isDraw?T.dDraw:T.dText;
    const head=h('div',{class:'center',text:`Step ${s} of ${DPLAN.steps}`,style:'font-family:var(--font-d);font-size:1.5rem'});
    let sent=false,getData=null,isEmpty=null,lockUI=null;
    const body=h('div',{style:'display:flex;flex-direction:column;gap:.9rem'});
    const status=h('div',{class:'locked',style:'color:#fff'});
    const doneBtn=h('button',{class:'btn mint',text:isDraw?'Done drawing':'Send it'});
    async function send(auto){
      if(sent||!getData)return;
      const data=getData();
      if(!isDraw){
        const t=data.trim().slice(0,ANSWER_MAX);
        if(!t){ if(!auto)status.textContent='Write something first!'; return; }
        if(!isClean(t)){ status.textContent='Keep it classroom-friendly. Try something else!'; return; }
      }
      sent=true; doneBtn.disabled=true;
      try{
        await DB.set(path,{by:pid,type:isDraw?'draw':'text',data:isDraw?data:data.trim().slice(0,ANSWER_MAX)});
        if(lockUI)lockUI();
        root.replaceChildren(head,wait('nap','Sent!','Waiting for everyone else...'));
      }catch(e){ sent=false; doneBtn.disabled=false; status.textContent="Didn't send. Tap again."; }
    }
    doneBtn.addEventListener('click',()=>send(false));
    root.append(head,ptimer(total),body);
    const build=(prevNode,label)=>{
      if(isDraw){
        const ed=Draw.editor(); getData=ed.getData; isEmpty=ed.isEmpty; lockUI=ed.lock;
        body.replaceChildren(h('div',{class:'card'},h('div',{style:'font-size:.95rem;opacity:.7',text:label}),prevNode),ed.el,doneBtn,status);
      } else {
        const ta=h('textarea',{class:'inp',maxlength:ANSWER_MAX,rows:2,placeholder:'Describe it...','aria-label':'Describe the drawing'});
        getData=()=>ta.value;
        const cnt=h('div',{class:'count'}); const upd=()=>{cnt.textContent=`${ta.value.length}/${ANSWER_MAX}`;};upd(); ta.addEventListener('input',upd);
        ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(false);}});
        body.replaceChildren(h('div',{class:'card'},h('div',{style:'font-size:.95rem;opacity:.7',text:label}),prevNode),h('div',{class:'field'},ta,cnt),doneBtn,status);
      }
    };
    // what did the previous player make?
    if(s===1){
      build(h('div',{class:'pprompt',text:(DPLAN.prompts||{})['c'+c]||'Draw anything!'}),'Draw this:');
    } else {
      body.replaceChildren(h('div',{class:'center',text:'Loading...'}));
      let tries=0;
      const load=async()=>{
        try{
          const e=await DB.get(`rooms/${code}/doodle/chains/c${c}/s${s-1}`);
          if(!e&&tries++<8){setTimeout(load,500);return;}
          if(isDraw){
            const t=e&&e.type==='text'&&!e.skip?clean(e.data):'';
            build(h('div',{class:'pprompt',text:t&&isClean(t)?t:'(they ran out of time. Draw anything!)'}),'Draw these words:');
          } else {
            const node=(e&&e.data&&!e.skip)?Draw.viewer(e.data,'pv'):h('div',{class:'dnone',text:'(no drawing)'});
            build(node,'What is this a drawing of? Describe it:');
          }
        }catch(err){ if(tries++<8)setTimeout(load,700); else body.replaceChildren(h('div',{class:'err',text:'Could not load. Ask Mr. Ward.'})); }
      };
      load();
    }
    // auto-send when the timer runs out
    timer=setInterval(()=>{ if(DB.now()>=S.endsAt-300){ clearInterval(timer); send(true); } },200);
    return root;
  }
  return {view};
})();
