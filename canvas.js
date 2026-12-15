'use strict';
/* ===== Shared drawing canvas: records strokes (not pixels) so drawings are tiny and replayable ===== */
const Draw=(()=>{
  const W=800,H=600;
  const COLORS=['#161616','#8a8a8a','#e53935','#ff9800','#ffd93d','#43a047','#00bcd4','#1e88e5','#5e35b1','#ec407a','#8d5524','#f5c6a0','#ffffff'];
  const PALETTE=12, WHITE=12;           // index 12 = white (used by the eraser)
  const SIZES=[4,10,22], STAMP_SIZES=[110,180,270];
  const STAMPS=['smile','puppy','shock','judge','sideeye','worried','eyes','bone','snow','up','paws','stick'];
  let BG='#ffffff';
  const imgs={};
  const ready=Promise.all(STAMPS.map(n=>new Promise(res=>{const i=new Image();i.onload=i.onerror=()=>res();i.src=IMG(n);imgs[n]=i;})));
  const hex2rgb=hx=>[parseInt(hx.slice(1,3),16),parseInt(hx.slice(3,5),16),parseInt(hx.slice(5,7),16)];

  function rr(ctx,x,y,w,hh,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+hh,r);ctx.arcTo(x+w,y+hh,x,y+hh,r);ctx.arcTo(x,y+hh,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

  function floodFill(ctx,sx,sy,hex){
    sx=Math.round(sx);sy=Math.round(sy); if(sx<0||sy<0||sx>=W||sy>=H)return;
    const id=ctx.getImageData(0,0,W,H),d=id.data;
    const i0=(sy*W+sx)*4,tr=d[i0],tg=d[i0+1],tb=d[i0+2];
    const [fr,fg,fb]=hex2rgb(hex);
    if(Math.abs(tr-fr)+Math.abs(tg-fg)+Math.abs(tb-fb)<8)return;
    const TOL=120;
    const match=i=>Math.abs(d[i]-tr)+Math.abs(d[i+1]-tg)+Math.abs(d[i+2]-tb)<=TOL;
    const seen=new Uint8Array(W*H), stack=[[sx,sy]];
    while(stack.length){
      const [x,y]=stack.pop(); const row=y*W;
      if(seen[row+x]||!match((row+x)*4))continue;
      let xl=x,xr=x;
      while(xl>0&&!seen[row+xl-1]&&match((row+xl-1)*4))xl--;
      while(xr<W-1&&!seen[row+xr+1]&&match((row+xr+1)*4))xr++;
      for(let k=xl;k<=xr;k++){const j=row+k;seen[j]=1;d[j*4]=fr;d[j*4+1]=fg;d[j*4+2]=fb;d[j*4+3]=255;}
      for(const ny of [y-1,y+1]){
        if(ny<0||ny>=H)continue; let span=false; const nr=ny*W;
        for(let k=xl;k<=xr;k++){
          const ok=!seen[nr+k]&&match((nr+k)*4);
          if(ok&&!span){stack.push([k,ny]);span=true;} else if(!ok)span=false;
        }
      }
    }
    ctx.putImageData(id,0,0);
  }

  function pathSeg(ctx,s,from,to){ /* draw pen points s[from..to] */
    ctx.lineCap='round';ctx.lineJoin='round';
    const col=s[1]===WHITE?BG:COLORS[s[1]]; ctx.strokeStyle=col;ctx.fillStyle=col;
    const w=SIZES[s[2]]*(s[1]===WHITE?2:1); ctx.lineWidth=w;
    ctx.beginPath(); ctx.moveTo(s[from],s[from+1]);
    for(let k=from+2;k<=to;k+=2)ctx.lineTo(s[k],s[k+1]);
    ctx.stroke();
  }
  function drawStroke(ctx,s){
    const t=s[0];
    if(t==='p'){
      const w=SIZES[s[2]]*(s[1]===WHITE?2:1);
      if(s.length<=5){ctx.fillStyle=s[1]===WHITE?BG:COLORS[s[1]];ctx.beginPath();ctx.arc(s[3],s[4],w/2,0,6.2832);ctx.fill();}
      else pathSeg(ctx,s,3,s.length-2);
    } else if(t==='f'){ floodFill(ctx,s[2],s[3],s[1]===WHITE?BG:COLORS[s[1]]); }
    else if(t==='s'){
      const img=imgs[STAMPS[s[1]]]; if(!img||!img.complete||!img.naturalWidth)return;
      const z=STAMP_SIZES[s[2]],x=s[3],y=s[4];
      ctx.save();ctx.translate(x,y);ctx.rotate(-0.07);
      rr(ctx,-z/2-6,-z/2-6,z+12,z+12,z*.16);ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#1f1147';ctx.stroke();
      rr(ctx,-z/2,-z/2,z,z,z*.12);ctx.clip();ctx.drawImage(img,-z/2,-z/2,z,z);
      ctx.restore();
    }
  }
  function paint(ctx,strokes,bg){
    BG=bg||'#ffffff';
    ctx.fillStyle=BG;ctx.fillRect(0,0,W,H);
    for(const s of strokes)drawStroke(ctx,s);
  }
  function parse(data){try{const a=JSON.parse(data||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}

  /* read-only drawing */
  function viewer(data,cls,bg){
    const cv=h('canvas',{class:'dview '+(cls||''),width:W,height:H});
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    const st=parse(data);
    ctx.fillStyle=bg||'#fff';ctx.fillRect(0,0,W,H);
    ready.then(()=>paint(ctx,st,bg));
    return cv;
  }

  /* drawing editor with toolbar */
  function editor(opts){
    opts=opts||{}; let bg=opts.bg||'#ffffff';
    const strokes=[]; let tool='pen',color=0,size=1,stamp=0,cur=null,locked=false;
    const cv=h('canvas',{class:'dcanvas',width:W,height:H,'aria-label':'Drawing area'});
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    BG=bg; ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const pos=e=>{const r=cv.getBoundingClientRect();return [Math.max(0,Math.min(W,Math.round((e.clientX-r.left)*W/r.width))),Math.max(0,Math.min(H,Math.round((e.clientY-r.top)*H/r.height)))];};
    cv.addEventListener('contextmenu',e=>e.preventDefault());
    cv.addEventListener('pointerdown',e=>{
      if(locked||e.button>0)return; e.preventDefault(); BG=bg;
      const [x,y]=pos(e);
      if(tool==='fill'){const s=['f',color,x,y];strokes.push(s);drawStroke(ctx,s);return;}
      if(tool==='stamp'){const s=['s',stamp,size,x,y];strokes.push(s);drawStroke(ctx,s);return;}
      try{cv.setPointerCapture(e.pointerId);}catch(_){}
      cur=['p',tool==='eraser'?WHITE:color,size,x,y];
      drawStroke(ctx,cur);
    });
    cv.addEventListener('pointermove',e=>{
      if(!cur)return; e.preventDefault(); BG=bg;
      const [x,y]=pos(e),n=cur.length;
      if(Math.hypot(x-cur[n-2],y-cur[n-1])<3)return;
      cur.push(x,y); pathSeg(ctx,cur,n-2,n+1);
    });
    const end=()=>{ if(!cur)return; strokes.push(cur); cur=null; };
    cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',end); cv.addEventListener('pointerleave',end);

    const mkBtn=(label,cls,fn,attrs)=>h('button',Object.assign({type:'button',class:'dbtn '+(cls||''),onclick:fn},attrs||{}),label);
    const toolBtns={};
    const tools=h('div',{class:'dtools'});
    [['pen','Pen'],['eraser','Eraser'],['fill','Fill'],['stamp','Murphy']].forEach(([k,l])=>{ toolBtns[k]=mkBtn(l,'',()=>{tool=k;paintUI();}); tools.append(toolBtns[k]); });
    const sizeBtns=[]; const sizes=h('div',{class:'dsizes'});
    [0,1,2].forEach(i=>{ const b=mkBtn(h('i',{style:`width:${6+i*6}px;height:${6+i*6}px`}),'dsize',()=>{size=i;paintUI();},{'aria-label':['Small','Medium','Large'][i]}); sizeBtns.push(b); sizes.append(b); });
    const swBtns=[]; const sw=h('div',{class:'dcolors'});
    for(let i=0;i<PALETTE;i++){ const b=mkBtn('','dsw',()=>{color=i;if(tool==='eraser'||tool==='stamp')tool='pen';paintUI();},{style:`background:${COLORS[i]}`,'aria-label':'Color '+(i+1)}); swBtns.push(b); sw.append(b); }
    const stBtns=[]; const stp=h('div',{class:'dstamps'});
    STAMPS.forEach((n,i)=>{ const b=mkBtn(h('img',{src:IMG(n),alt:'Murphy stamp '+(i+1),width:48,height:48}),'dst',()=>{stamp=i;paintUI();}); stBtns.push(b); stp.append(b); });
    const undo=mkBtn('Undo','',()=>{if(locked)return;strokes.pop();paint(ctx,strokes,bg);});
    const clear=mkBtn('Clear','',()=>{if(locked)return;if(strokes.length&&!clear._arm){clear._arm=1;clear.textContent='Sure?';setTimeout(()=>{clear._arm=0;clear.textContent='Clear';},2000);return;}clear._arm=0;clear.textContent='Clear';strokes.length=0;paint(ctx,strokes,bg);});
    function paintUI(){
      for(const k in toolBtns)toolBtns[k].classList.toggle('on',k===tool);
      sizeBtns.forEach((b,i)=>b.classList.toggle('on',i===size));
      swBtns.forEach((b,i)=>b.classList.toggle('on',i===color&&tool!=='eraser'&&tool!=='stamp'));
      stBtns.forEach((b,i)=>b.classList.toggle('on',i===stamp));
      stp.style.display=tool==='stamp'?'flex':'none'; sw.style.display=tool==='stamp'?'none':'flex';
    }
    paintUI();
    const el=h('div',{class:'deditor'},cv,h('div',{class:'dbar'},tools,sizes,h('div',{class:'dacts'},undo,clear)),sw,stp);
    return {el,getData:()=>JSON.stringify(strokes),isEmpty:()=>!strokes.length,lock:()=>{locked=true;el.classList.add('locked');},setBg:v=>{bg=v;paint(ctx,strokes,bg);}};
  }
  return {W,H,ready,viewer,editor,paint,parse};
})();
