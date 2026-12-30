(function(){ 'use strict';
const {TAU,clamp,photoCover}=window.FXK;
const BLANK={ huracan:[], mclaren:[['#b4553a',[[77.6,54.4],[92.9,51.4],[94,57.8],[78.9,61]]]] };
function nine(key,S){ const [P,x]=photoCover(key,S); for(const b of BLANK[key]){ x.fillStyle=b[0]; x.beginPath(); b[1].forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1])); x.closePath(); x.fill(); }
  const C=document.createElement('canvas'); C.width=C.height=3*S; const c=C.getContext('2d');
  for(let j=0;j<3;j++) for(let i=0;i<3;i++){ c.setTransform(i===1?1:-1,0,0,j===1?1:-1,(i+(i===1?0:1))*S,(j+(j===1?0:1))*S); c.drawImage(P,0,0,P.width,P.height,0,0,S,S); }
  return C; }

window.FX_TILES.push(
{ id:'hit', name:'Hit', section:'Shakes / Movement', isNew:true, still:1.22,
  line:'A new clip slams in from the side, smeared, and rumbles on until the next one.',
  make(px){
    const S=Math.max(32,Math.min(240,Math.round(px))), BEAT=1.1, clips=[[nine('huracan',S),215],[nine('mclaren',S),-35]];
    return (c,t)=>{
      const m=((t%(2*BEAT))+2*BEAT)%(2*BEAT), k=m<BEAT?0:1, s=m-k*BEAT, x=s/.3, [pic,way]=clips[k], a=way*Math.PI/180;
      const e=.4*(x<1?x*x*(3-2*x):Math.pow(1-clamp((s-.3)/1.2),1.5)), w=(f,g,q)=>e*(.62*Math.sin(TAU*(f*8*s+q))+.38*Math.sin(TAU*(g*8*s+q*3))), rx=7*w(.79,1.34,.2+.4*k), ry=7*w(.89,1.49,.6-.4*k), rt=1.6*w(.66,1.14,.4*k);
      const d=x<1?Math.cos(Math.PI*2.5*x)*Math.pow(.62,2.5*x)*(1-x*x*x*x):0, len=x<1?48*clamp((.64-x)/.5):0, n=len?Math.max(2,Math.min(14,Math.ceil(len*px/100/4))):1;
      c.setTransform(1,0,0,1,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.fillStyle='#000'; c.fillRect(0,0,px,px); c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high';
      c.globalCompositeOperation=n>1?'lighter':'source-over'; c.globalAlpha=1/n;
      for(let i=0;i<n;i++){ const u=48*d+(n>1?(i+.5)/n-.5:0)*len; c.setTransform(px/100,0,0,px/100,0,0); c.translate(50+Math.cos(a)*u+rx,50+Math.sin(a)*u+ry); c.rotate(((k?1:-1)*8*d+rt)*Math.PI/180); const s=x<1?1-.15*(1-x):1; c.scale(s,s); c.drawImage(pic,-150,-150,300,300); }
      c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.setTransform(px/100,0,0,px/100,0,0);
    };
  } }
);
})();
