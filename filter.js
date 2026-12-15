'use strict';
// Simple classroom filter. Host can also hide any answer.
const _collapse=s=>s.replace(/(.)\1+/g,'$1');
const _STRONG=['fuck','shit','bitch','bastard','asshole','cunt','whore','slut','nigg','faggot','retard','dickhead','cocksuck','pussy','penis','vagina','porn','rape','killyourself','killmyself','suicide'].map(_collapse);
const _EXACT=new Set(['ass','sex','dick','cock','tits','boob','boobs','fag','fags','kys','kms','nude','nudes','naked','hoe','damn','hell','crap','piss','nazi','wtf','stfu']);
function isClean(text){
  let s=String(text||'').toLowerCase();
  s=s.replace(/0/g,'o').replace(/[1!|]/g,'i').replace(/3/g,'e').replace(/[4@]/g,'a').replace(/[5$]/g,'s').replace(/7/g,'t');
  const toks=s.split(/[^a-z]+/).filter(Boolean);
  // join runs of single letters ("f u c k")
  const joined=[];let run='';
  for(const t of toks){ if(t.length===1){run+=t;} else { if(run.length>=3)joined.push(run); run=''; } }
  if(run.length>=3)joined.push(run);
  for(const t of toks.concat(joined)){
    if(_EXACT.has(t))return false;
    const c=_collapse(t);
    if(_EXACT.has(c))return false;
    for(const w of _STRONG){ if(c.includes(w))return false; }
  }
  return true;
}
function cleanName(s){
  s=String(s||'').replace(/[^\p{L}\p{N} '\-]/gu,'').replace(/\s+/g,' ').trim().slice(0,12);
  return s;
}
function nameProblem(raw){
  const s=cleanName(raw);
  if(!s)return 'Type your first name.';
  if(/\d{4,}/.test(String(raw)))return 'First names only, please.';
  if(String(raw).includes('@'))return 'First names only, please.';
  if(!isClean(s))return 'Pick a different name.';
  return '';
}
