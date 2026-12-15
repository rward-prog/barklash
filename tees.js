'use strict';
/* ===== Tee-rrible Shirts: shared bits (shirt drawing, prompts, voting rules) ===== */
const Tees=(()=>{
  const COLORS=[['White','#ffffff'],['Yellow','#ffd93d'],['Pink','#ff9ccc'],['Sky','#8fd4ff'],['Mint','#7ff0c8'],['Orange','#ffb061'],['Lilac','#c9aaff'],['Red','#ef5350']];
  const OK=new Set(COLORS.map(c=>c[1]));
  const SLOGAN_MAX=40;
  const DRAW_PROMPTS=[
    "A dog doing something heroic","Your favorite food as a monster","A science thing, but cute","A very confident snail","Something that lives in the ocean",
    "A robot having a bad day","A dinosaur with a hobby","The coolest sneaker ever","A mountain with a personality","A sports mascot nobody asked for",
    "An animal in sunglasses","A rocket going somewhere silly","A tiny dragon","A friendly ghost","A superhero's pet",
    "A planet with feelings","A sandwich with a face","A band of musical animals","A wizard's weird hobby","A bug that is secretly a genius",
    "A very sleepy bear","A cloud, but make it fashionable","A king or queen of snacks","A volcano having fun","A fancy fish",
    "A creature from another planet","A bird with big plans","A cactus with attitude","A giant cat","Something you'd see at a space picnic"
  ];
  const SLOGAN_PROMPTS=[
    "What a nervous scientist would wear","A slogan for a gym for dogs","What a sloth would print on a shirt","A shirt for the world's pickiest eater","A motto for a very tired teacher",
    "What Murphy would put on a shirt","A shirt for a robot's first day","The worst shirt to wear to a fancy dinner","A shirt for someone who loves naps","A team slogan for the slowest sports team",
    "A shirt a squirrel would wear","What a pirate would put on a T-shirt","A shirt for people who can't find their keys","A slogan for a lemonade stand run by an alien","A shirt for the world's biggest snack fan",
    "A band name that sounds like a joke","A shirt only a dinosaur would understand","A slogan for the school cafeteria","A shirt for a very dramatic cat","A superhero's catchphrase, but lame",
    "A shirt for someone who loves homework (nobody)","What a ghost would wear to the library","A shirt for a mad scientist's lunch break","What a wizard puts on a shirt to relax","A slogan for a terrible vacation spot",
    "A shirt for a chicken with big dreams","A fake energy drink slogan","A shirt for the last kid picked for dodgeball","A motto for a snowman in summer","A shirt that makes a baby giggle"
  ];
  const FALLBACK=["Nap Champion","Ask Me About My Dog","Certified Snack Inspector","I Paused My Game For This","Professional Cloud Watcher","Born To Be Slightly Late","Not Today, Gravity","Official Lunch Expert"];

  const TEE='M95 20 L60 32 L12 78 L48 112 L72 94 L72 275 L228 275 L228 94 L252 112 L288 78 L240 32 L205 20 Q150 58 95 20 Z';
  /* w = any CSS length, e.g. '18rem' */
  function shirt({color,data,text,w,gone,cls}){
    const col=OK.has(color)?color:'#ffffff';
    const el=h('div',{class:'shirt '+(cls||''),style:`--w:${w||'16rem'}`});
    el.innerHTML=`<svg viewBox="0 0 300 300" aria-hidden="true"><path d="${TEE}" fill="${col}" stroke="#1f1147" stroke-width="6" stroke-linejoin="round"/><path d="M95 20 Q150 58 205 20" fill="none" stroke="#1f1147" stroke-width="5" stroke-linecap="round"/></svg>`;
    const d=h('div',{class:'sdesign'});
    d.append(gone?h('div',{class:'sgone',text:'removed'}):Draw.viewer(data,'sv',col));
    el.append(d,h('div',{class:'sslogan',text:gone?'':(text||'')}));
    return el;
  }
  const involved=(item,pid)=>!!(item&&item.mk&&Object.values(item.mk).includes(pid));
  /* matchup rule: strict = nobody who helped make either shirt votes; otherwise you just can't vote for your own */
  function canVote(ballot,strict,pid,side){
    const A=ballot.a,B=ballot.b,inA=involved(A,pid),inB=involved(B,pid);
    if(strict)return !inA&&!inB;
    return side==='a'?!inA:!inB;
  }
  return {COLORS,OK,SLOGAN_MAX,DRAW_PROMPTS,SLOGAN_PROMPTS,FALLBACK,shirt,involved,canVote};
})();
