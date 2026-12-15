'use strict';
/* ===== Barklash: shared code ===== */
const GAME_ID='murphyquip_v1';                       // unique Firebase path prefix for this game
const FIREBASE_CONFIG={databaseURL:'https://psquare-5025d-default-rtdb.firebaseio.com'};
const FB_VER='10.12.2';
const MOCK=new URLSearchParams(location.search).has('mock');   // ?mock = offline test mode (same-browser only)
const MIN_PLAYERS=4, MAX_PLAYERS=20, ANSWER_MAX=70;
const T={answer:30,vote:20,reveal:14,lashAnswer:30,lashVote:40,dDraw:60,dText:30,tDraw:75,tText:60,tVote:17,tOff:20,mLie:45,mPick:20};
const GAMES={
  barklash:{name:'Barklash',desc:'Funny answers. Head-to-head votes.',mood:'smile'},
  doodle:{name:'Doodle Telephone',desc:'Draw it. Describe it. Pass it on.',mood:'paws'},
  tees:{name:'Tee-rrible Shirts',desc:'Design shirts. Vote on the worst.',mood:'carrier',soon:true},
  makeup:{name:"Murphy's Make 'Em Up Challenge",short:"Make 'Em Up",desc:'Fool your friends with fake facts.',mood:'judge'}
};
const LASH_PTS=[60,40,20];
const IMG=n=>'img/'+n+'.jpg';
const pick=a=>a[Math.floor(Math.random()*a.length)];
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const clean=t=>typeof t==='string'&&t.trim()?t.trim().slice(0,ANSWER_MAX):'';

function h(tag,attrs,...kids){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){
    if(v==null||v===false)continue;
    if(k==='class')e.className=v;
    else if(k==='text')e.textContent=v;
    else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else e.setAttribute(k,v===true?'':v);
  }
  for(const c of kids.flat()){ if(c==null||c===false)continue; e.append(c.nodeType?c:document.createTextNode(String(c))); }
  return e;
}
function murphy(mood,line,cls){
  return h('div',{class:'murphy '+(cls||'')},
    h('img',{class:'sticker',src:IMG(mood),alt:'Murphy the dog',width:320,height:320}),
    line?h('div',{class:'bubble',text:line}):null);
}
function loadScript(src,ms=8000){
  return new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=src;
    const t=setTimeout(()=>rej(new Error('timeout '+src)),ms);
    s.onload=()=>{clearTimeout(t);res();};
    s.onerror=()=>{clearTimeout(t);rej(new Error('blocked '+src));};
    document.head.append(s);
  });
}

/* ===== DB adapter: Firebase Realtime DB, or a same-browser mock for testing ===== */
const DB=(()=>{
  let offset=0, fb=null;
  const MK='mockdb_'+GAME_ID;
  const bc=(MOCK&&'BroadcastChannel' in window)?new BroadcastChannel(MK):null;
  const listeners=new Set();
  const seg=p=>String(p).split('/').filter(Boolean);
  const mtree=()=>{try{return JSON.parse(localStorage.getItem(MK))||{};}catch(e){return {};}};
  const msave=t=>localStorage.setItem(MK,JSON.stringify(t));
  function mget(t,p){let c=t;for(const s of seg(p)){if(c==null||typeof c!=='object')return null;c=c[s];}return c===undefined?null:c;}
  function mset(t,p,v){
    const s=seg(p); if(!s.length)return;
    let c=t;
    for(let i=0;i<s.length-1;i++){ if(c[s[i]]==null||typeof c[s[i]]!=='object')c[s[i]]={}; c=c[s[i]]; }
    if(v==null)delete c[s[s.length-1]]; else c[s[s.length-1]]=JSON.parse(JSON.stringify(v));
  }
  function notify(){
    for(const l of [...listeners]){
      const v=mget(mtree(),l.path), j=JSON.stringify(v);
      if(j!==l.last){ l.last=j; l.cb(v==null?null:JSON.parse(j)); }
    }
  }
  if(bc)bc.onmessage=()=>notify();
  const ping=()=>{ if(bc)bc.postMessage(1); notify(); };

  return {
    async init(){
      if(MOCK)return;
      await loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app-compat.js`);
      await loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-database-compat.js`);
      firebase.initializeApp(FIREBASE_CONFIG);
      fb=firebase.database();
      fb.ref('.info/serverTimeOffset').on('value',s=>{offset=s.val()||0;});
    },
    now(){return Date.now()+offset;},
    async get(path){
      if(MOCK)return mget(mtree(),path);
      const s=await fb.ref(GAME_ID+'/'+path).get(); return s.val();
    },
    async set(path,v){
      if(MOCK){const t=mtree();mset(t,path,v);msave(t);ping();return;}
      await fb.ref(GAME_ID+'/'+path).set(v===undefined?null:v);
    },
    async update(path,obj){
      if(MOCK){const t=mtree();for(const [k,v] of Object.entries(obj))mset(t,path+'/'+k,v);msave(t);ping();return;}
      await fb.ref(GAME_ID+'/'+path).update(obj);
    },
    async remove(path){ return this.set(path,null); },
    on(path,cb){
      if(MOCK){ const l={path,cb,last:undefined}; listeners.add(l); setTimeout(notify,0); return ()=>listeners.delete(l); }
      const r=fb.ref(GAME_ID+'/'+path); const f=r.on('value',s=>cb(s.val()));
      return ()=>r.off('value',f);
    }
  };
})();
