(function(){
'use strict';
const {clamp,lerp,photo}=window.FXK, TAU=Math.PI*2;
const INK='#16130f', HAIR='#4a4438', BONE='#e7e2d5', DIM='#8f897d', VERM='#ff4b54';
const mod=(t,P)=>((t%P)+P)%P, smooth=v=>{ v=clamp(v); return v*v*(3-2*v); }, zero=()=>({x:0,y:0,r:0,z:0});
const hash=(a,b,c)=>{ let n=Math.imul(a|0,0x9E3779B1)^Math.imul((b|0)+1,0x85EBCA77)^Math.imul((c|0)+1,0xC2B2AE3D); n=Math.imul(n^(n>>>16),0x45d9f3b); n=Math.imul(n^(n>>>16),0x45d9f3b); return ((n^(n>>>16))>>>0)/4294967296; };
const noise=(seed,ch,u,per)=>{ if(!per) u+=hash(seed,ch,771)*64; const i=Math.floor(u), f=u-i, s=f*f*f*(f*(f*6-15)+10), w=n=>per?mod(n,per):n; return 2*lerp((hash(seed,ch,w(i))*2-1)*f,(hash(seed,ch,w(i+1))*2-1)*(f-1),s); };
function blow(p,u,k,n,o){
  const A=p.strength/100*k, len=p.length, w=TAU*p.speed, tau=len/3; if(u<-.14||u>len*2.2) return o;
  const deg=p.angle+(p.way===1?180*(n&1):p.way===2?360*hash(p.seed,5,n):0), a=deg*Math.PI/180, cx=Math.cos(a), cy=Math.sin(a), side=hash(p.seed,6,n)<.5?-1:1, up=p.windup/100*.22*A;
  let main, perp=0, turn=0, push=0, rx=0, ry=0;
  if(u<0) main=-up*smooth(1+u/.14);
  else {
    const e=Math.exp(-u/tau), pk=Math.atan(w*tau)/w, norm=Math.exp(-pk/tau)*Math.sin(w*pk);
    main=A*e*Math.sin(w*u)/norm-up*Math.exp(-u/.022); perp=.3*side*A*e*Math.sin(w*1.31*u)/norm;
    turn=p.twist*k*side*Math.exp(-u/(tau*1.2))*Math.sin(w*.83*u)/norm; push=p.punch/100*k*(1-Math.exp(-u/.011))*Math.exp(-u/(len*.42))*1.12;
    const q=p.rattle/100*A*Math.exp(-u/(tau*.8))*Math.min(1,u/.02)*.9; rx=q*noise(p.seed+n*17,11,u*19); ry=q*noise(p.seed+n*17,12,u*19);
  }
  o.x+=cx*main-cy*perp+rx; o.y+=cy*main+cx*perp+ry; o.r+=turn; o.z+=push; return o;
}
function bed(key,px,x,y,w){
  const m=Math.ceil(px*.36), mk=n=>{ const C=document.createElement('canvas'); C.width=C.height=n; return C; }, S=mk(px), s=S.getContext('2d'), im=photo(key), C=mk(px+2*m), g=C.getContext('2d');
  s.imageSmoothingQuality='high'; if(im) s.drawImage(im,x,y,w,w,0,0,px,px);
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){ g.setTransform(i?-1:1,0,0,j?-1:1,m+(i?(i+1)*px:0),m+(j?(j+1)*px:0)); g.drawImage(S,0,0); }
  return {C,m};
}
function shot(c,px,B,fn,t,blur,zoom){
  const w=blur/30, far=(a,b)=>(Math.hypot(a.x-b.x,a.y-b.y)+(Math.abs(a.r-b.r)*Math.PI/180+Math.abs(a.z-b.z))*.707)*px;
  const a=fn(t-w/2), q=fn(t), b=fn(t+w/2), n=clamp(Math.ceil((far(a,q)+far(q,b))/Math.max(1,px/130)),1,18);
  c.globalCompositeOperation='source-over'; c.imageSmoothingEnabled=true;
  for(let i=0;i<n;i++){ const p=n===1?q:fn(t+((i+.5)/n-.5)*w), h=p.r*Math.PI/180, s=(1+p.z)*(zoom||1), C=Math.cos(h)*s, N=Math.sin(h)*s; c.globalAlpha=1/(i+1); c.setTransform(C,N,-N,C,px/2+p.x*px,px/2+p.y*px); c.drawImage(B.C,-px/2-B.m,-px/2-B.m); }
  c.globalAlpha=1; c.setTransform(px/100,0,0,px/100,0,0);
}

window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'impactshake', name:'Impact Shake', section:'Shakes / Movement', isNew:true, still:.517,
  line:'One hard hit throws the picture; it rings out, settles and stops.',
  make(px){
    const P=2.4, AT=.5, B=bed('mclaren',px,0,0,320), p={strength:18,angle:68,speed:6,length:.7,twist:4,punch:14,rattle:30,windup:0,way:0,seed:1};
    const at=t=>blow(p,t-AT,1,0,zero());
    return (c,t)=>shot(c,px,B,at,mod(t,P),.7);
  } },
{ id:'beatshake', name:'Beat Shake', section:'Shakes / Movement', isNew:true, still:.1,
  line:'A hit on every beat of the tempo you set, the first of four the hardest.',
  make(px){
    const STEP=.5, P=4*STEP, TOP=74, B=bed('huracan',px,0,0,320), p={strength:11,angle:90,speed:6,length:.42,twist:2.4,punch:10,rattle:18,windup:25,way:1,seed:1};
    const at=t=>{ const o=zero(), n=Math.floor((t+.14)/STEP); for(let i=n-2;i<=n;i++) blow(p,t-i*STEP,mod(i,4)?1-.6*.45:1,mod(i,4),o); return o; };
    return (c,t)=>{
      const u=mod(t,P); shot(c,px,B,at,u,.7);
      c.fillStyle=INK; c.fillRect(0,TOP,100,100-TOP); c.fillStyle=HAIR; c.fillRect(0,TOP,100,.7);
      for(let i=0;i<8;i++){ const x=6+i*12.5, h=i%2?2.2:i?4.4:7; c.fillStyle=i%2?HAIR:i?DIM:BONE; c.fillRect(x-.6,TOP,1.2,h); }
      const x=6+u/P*100; [x,x-100].forEach(q=>{ if(q<-4) return; c.fillStyle=VERM; c.fillRect(q-.7,TOP-3,1.4,103-TOP); c.beginPath(); c.moveTo(q-3,TOP-5.5); c.lineTo(q+3,TOP-5.5); c.lineTo(q+3,TOP-2.8); c.lineTo(q,TOP); c.lineTo(q-3,TOP-2.8); c.closePath(); c.fill(); });
    };
  } },
{ id:'handheldshake', name:'Handheld Shake', section:'Shakes / Movement', isNew:true, still:1.97,
  line:'Sways and trembles like a camera held by a person.',
  make(px){
    const P=6, Z=1.15, HOR=65.4, B=bed('pair',px,0,0,320), ST=[2,4,10,26,49], AMPS=[1,.62,.34,.105,.06], TR=.9, A=.06, LEAN=4.5;
    const held=(ch,t)=>{ let s=0; for(let j=0;j<5;j++) s+=AMPS[j]*(j>2?TR:1)*noise(1+j*31,ch,mod(t,P)/P*ST[j],ST[j]); return s/.86; };
    const at=t=>({x:A*held(21,t),y:.8*A*held(22,t),r:LEAN*held(23,t),z:0}), y=50+(HOR-50)*Z;
    return (c,t)=>{
      shot(c,px,B,at,mod(t,P),.5,Z);
      [0,83].forEach(x=>{ c.fillStyle='rgba(22,19,15,.6)'; c.fillRect(x,y-1.3,17,2.6); c.fillStyle=BONE; c.fillRect(x,y-.7,17,1.4); });
    };
  } },
{ id:'rumbleshake', name:'Rumble Shake', section:'Shakes / Movement', isNew:true, still:1.62,
  line:'The ground shakes: it grows, swells, jolts and dies away.',
  make(px){
    const P=4, LAST=2.3, DIE=.8, END=LAST+DIE, TOP=69, MID=75.5, B=bed('towers',px,0,0,320), S=9, SPD=10, TW=1.8, SEED=1;
    const J={strength:S*1.5*.45,angle:90,speed:6.5,length:.42,twist:TW*.9*.45,punch:0,rattle:0,windup:0,way:2,seed:SEED+400};
    const at=t=>{ const o=zero(), A=S/100; if(t<0) return o; let e=smooth(t/.6)*(1-smooth((t-LAST)/DIE)); if(e<=0) return o;
      const s=clamp(.5+1.1*noise(SEED,31,t*.9)+.35*noise(SEED,32,t*2.3)); e*=1-.6*.85*(1-s);
      const fast=ch=>(.75*noise(SEED,ch,t*SPD)+.5*noise(SEED,ch+1,t*SPD*1.83))/.85, slow=(ch,f)=>noise(SEED,ch,t*f);
      o.y=A*e*(fast(33)+.55*slow(43,1.4)); o.x=A*e*(.55*fast(35)+.6*slow(44,1.1)); o.r=TW*e*(.5*fast(37)+.8*slow(45,.9)); o.z=.12*A*e;
      for(let n=Math.floor(t/.62),i=Math.max(0,n-2);i<=n;i++) if(hash(SEED,46,i)<.72) blow(J,t-i*.62-.31*hash(SEED,47,i),e*(.5+.5*hash(SEED,48,i)),i,o);
      return o; };
    const N=Math.round(END*110), tr=[]; let top=1e-6; for(let i=0;i<=N;i++){ const v=at(i/N*END).y; tr.push(v); top=Math.max(top,Math.abs(v)); }
    return (c,t)=>{
      const u=mod(t,P); shot(c,px,B,at,u,.8);
      c.fillStyle=BONE; c.fillRect(0,TOP,100,100-TOP); c.fillStyle='rgba(22,19,15,.2)'; for(let x=10;x<100;x+=20) c.fillRect(x-.25,TOP,.5,100-TOP);
      const n=Math.min(N,Math.floor(u/END*N)), X=i=>4+i/N*92, Y=i=>MID+tr[i]/top*5.5;
      c.strokeStyle=INK; c.lineWidth=1.1; c.lineJoin='round'; c.lineCap='round'; c.beginPath(); c.moveTo(X(0),Y(0)); for(let i=1;i<=n;i++) c.lineTo(X(i),Y(i)); c.stroke();
      c.fillStyle=VERM; c.beginPath(); c.arc(X(n),Y(n),1.8,0,TAU); c.fill();
    };
  } }
);
})();
