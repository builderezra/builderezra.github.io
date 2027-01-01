(function(){ 'use strict';
const {TAU,clamp,lerp,seg}=window.FXK;
const BONE='#e7e2d5', INK='#16130f', COAL='#0c0c0d', NAVY='#161c28', VERM='#ff4b54', YEL='#ffce4a', TEAL='#29d9bb', GREEN='#1f7f70';
const SANS=s=>'800 '+s+'px "Helvetica Neue",Helvetica,Arial,"Segoe UI",system-ui,sans-serif', SERIF=s=>'700 '+s+'px Georgia,"Times New Roman",serif';
const mod=(t,P)=>((t%P)+P)%P, soft=x=>{ x=clamp(x); return x*x*(3-2*x); };
const reset=(c,px,bg)=>{ c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.lineCap=c.lineJoin='round'; c.textAlign='center'; c.textBaseline='alphabetic'; c.fillStyle=bg; c.fillRect(0,0,100,100); };
const M=document.createElement('canvas').getContext('2d');
const em=(f,s)=>{ M.font=f(100); return M.measureText(s).width/100; };
const fit=(f,list,w,cap)=>Math.min(cap,w/Math.max(...list.map(s=>em(f,s))));
const row=(f,s,fs,x)=>Array.from(s).map(ch=>{ const w=em(f,ch)*fs, o={ch,w,m:x+w/2}; x+=w; return o; });
const hash=(a,b)=>{ let n=Math.imul((a|0)+1009,0x9E3779B1)^Math.imul((b|0)+509,0x85EBCA77); n=Math.imul(n^(n>>>16),0x45d9f3b); n=Math.imul(n^(n>>>16),0x45d9f3b); return ((n^(n>>>16))>>>0)/4294967296; };
const wavy=(x,k)=>{ const i=Math.floor(x), f=x-i, u=f*f*(3-2*f); return 2*lerp(hash(i,k),hash(i+1,k),u)-1; };

window.FX_TILES.push(
{ id:'textcolors', name:'Letter Colours', section:'Text', isNew:true, still:2.1,
  line:'The letters take the colours in turn, and the colours run through them.',
  make(px){
    const P=3.6, L=['PLAY','LIST'], X=7, FS=fit(SANS,L,86,44), CAP=FS*.73, OF=[VERM,YEL,TEAL], A=row(SANS,L[0],FS,X), B=row(SANS,L[1],FS,X), G=(100-2*CAP)/3;
    return (c,t)=>{
      const u=mod(t,P), at=u<1.6?Math.floor(u*5):u<2.6?8:8+Math.floor((u-2.6)*4); reset(c,px,COAL); c.font=SANS(FS);
      A.concat(B).forEach((q,i)=>{ c.fillStyle=OF[mod(i-at,3)]; c.fillText(q.ch,q.m,i<4?G+CAP:2*(G+CAP)); });
    };
  } },
{ id:'textswell', name:'Letter Swell', section:'Text', isNew:true, still:.72,
  line:'Each letter grows and lights up as the swell passes, and the others make room for it.',
  make(px){
    const P=2.9, L=['LOU','DER'], FS=fit(SANS,L,60,30), Q=L.map(l=>row(SANS,l,FS,0)), W=Q.map(q=>q.reduce((a,o)=>a+o.w,0)), LONG=W[0]+W[1], HALF=LONG*.4, BASE=[45,88], mixc=k=>{ const a=[231,226,213], b=[255,206,74]; return 'rgb('+a.map((v,i)=>Math.round(lerp(v,b[i],k))).join(',')+')'; };
    return (c,t)=>{
      const u=mod(t,P), at=lerp(-HALF,LONG+HALF,clamp((u-.05)/2)); reset(c,px,INK);
      Q.forEach((q,li)=>{
        const z=q.map(o=>{ const d=Math.abs(o.m+li*W[0]-at)/HALF; return d<1?.5+.5*Math.cos(Math.PI*d):0; }), w=q.map((o,i)=>o.w*(1+.85*z[i])); let x=50-w.reduce((a,b)=>a+b,0)/2;
        q.forEach((o,i)=>{ c.font=SANS(FS*(1+.85*z[i])); c.fillStyle=mixc(soft(1.5*z[i])); c.fillText(o.ch,x+w[i]/2,BASE[li]-FS*.08*z[i]); x+=w[i]; });
      });
    };
  } },
{ id:'textflip', name:'Letter Flip', section:'Text', isNew:true, still:.92,
  line:'The letters turn over one after another, and the back has a colour of its own.',
  make(px){
    const P=4.2, L=['TURN','OVER'], FS=fit(SANS,L,88,40), CAP=FS*.73, X=l=>50-em(SANS,l)*FS/2, A=row(SANS,L[0],FS,X(L[0])), B=row(SANS,L[1],FS,X(L[1])), G=(100-2*CAP)/3, half=(s,k)=>{ const u=clamp((s-k*.11)/.55); return Math.PI*(u<.5?4*u*u*u:1-Math.pow(2-2*u,3)/2); };
    return (c,t)=>{
      const u=mod(t,P); reset(c,px,VERM); c.font=SANS(FS);
      A.concat(B).forEach((q,k)=>{ const a=u<2.1?half(u-.25,k):Math.PI+half(u-2.35,k), z=Math.cos(a); c.save(); c.translate(q.m,k<4?G+CAP:2*(G+CAP)); c.scale(Math.max(.03,Math.abs(z)),1); c.fillStyle=z>=0?BONE:INK; c.fillText(q.ch,0,0); c.restore(); });
    };
  } },
{ id:'textmarker', name:'Marker', section:'Text', isNew:true, still:1.5,
  line:'A highlighter draws itself behind the words, with the rough ends of a real one.',
  make(px){
    const P=4, L=['Read','the last','line first'], FS=fit(SERIF,L,86,24), LH=FS*1.24, B0=50-LH+FS*.33, X=7, W=em(SERIF,L[1])*FS;
    return (c,t)=>{
      const u=mod(t,P), q0=u>3.3?soft((u-3.3)/.5):0, q1=soft((u-.5)/.75), H=FS*.92, a=X-FS*.16, long=W+FS*.34, x0=a+long*q0, x1=a+long*q1, mid=B0+LH-FS*.3; reset(c,px,BONE);
      if(x1-x0>.4){
        const y=x=>mid-(x-a-long/2)*.022, nib=Math.min(H*.17,(x1-x0)/2), n=22; c.beginPath();
        for(let i=0;i<=n;i++){ const x=lerp(x0,x1,i/n); c.lineTo(x+nib/2,y(x)-H/2+FS*.03*wavy(x/6,1)); }
        for(let i=1;i<6;i++) c.lineTo(x1+nib*(.5-i/6)+FS*.035*wavy(i*.9,3),y(x1)+H*(i/6-.5));
        for(let i=n;i>=0;i--){ const x=lerp(x0,x1,i/n); c.lineTo(x-nib/2,y(x)+H/2+FS*.03*wavy(x/6,2)); }
        for(let i=5;i>0;i--) c.lineTo(x0+nib*(.5-i/6)+FS*.035*wavy(i*.9,4),y(x0)+H*(i/6-.5));
        c.closePath(); c.fillStyle=YEL; c.fill();
      }
      c.font=SERIF(FS); c.fillStyle=INK; c.textAlign='left'; L.forEach((l,i)=>c.fillText(l,X,B0+i*LH));
    };
  } },
{ id:'textpen', name:'Pen Line', section:'Text', isNew:true, still:2.3,
  line:'A line draws itself under the words, round them or through them.',
  make(px){
    const P=4.4, L=['NOT','THIS'], FS=fit(SANS,['THIS'],62,30), CAP=FS*.73, B0=34, B1=B0+FS*1.22, X=15, W0=em(SANS,L[0])*FS, W1=em(SANS,L[1])*FS;
    const under=[], ring=[]; for(let i=0;i<=60;i++){ const s=i/60; under.push([X-3+(W0+6)*s,B0+FS*.2-1.6*Math.sin(Math.PI*s)-1.4*(s-.5)+.7*wavy(s*3.4,1),Math.min(1,.35+6*s,.25+9*(1-s))*(.9+.2*wavy(s*5,4))]); }
    for(let i=0;i<=120;i++){ const s=i/120, a=-2.2-TAU*1.12*s, k=1+.09*(s-.4)+.02*wavy(s*5,2); ring.push([X+W1/2+(W1/2+9)*k*Math.cos(a),B1-CAP/2+(CAP/2+10)*k*Math.sin(a),Math.min(1,.35+6*s,.25+7*(1-s))*(.88+.2*wavy(s*6,5))]); }
    const pen=(c,l,to)=>{ const n=Math.round((l.length-1)*to); for(let i=1;i<=n;i++){ c.lineWidth=3.1*(l[i][2]+l[i-1][2])/2; c.beginPath(); c.moveTo(l[i-1][0],l[i-1][1]); c.lineTo(l[i][0],l[i][1]); c.stroke(); } };
    return (c,t)=>{
      const u=mod(t,P); reset(c,px,NAVY); c.font=SANS(FS); c.fillStyle=BONE; c.textAlign='left'; c.fillText(L[0],X,B0); c.fillText(L[1],X,B1);
      c.strokeStyle=VERM; if(u<4) { pen(c,under,soft((u-.4)/.6)); pen(c,ring,soft((u-1.3)/.9)); }
    };
  } },
{ id:'textstack', name:'Stacked Outlines', section:'Text', isNew:true, still:.4,
  line:'Hollow copies of the words stand above and below them, and climb if you like.',
  make(px){
    const P=3.2, W='SUMMER', FS=fit(SANS,[W],91,30), CAP=FS*.73, STEP=CAP*1.32, MID=50+CAP/2, col=k=>{ const a=[231,226,213], b=[255,75,84]; return 'rgb('+a.map((v,i)=>Math.round(lerp(v,b[i],k))).join(',')+')'; };
    return (c,t)=>{
      const u=mod(t,P), v=u<1?0:u<1.6?soft((u-1)/.6):u<2.6?1:1+soft((u-2.6)/.6), at=v-Math.floor(v); reset(c,px,COAL); c.font=SANS(FS);
      for(let j=-4;j<=5;j++){ const r=j-at, far=Math.abs(r); c.globalAlpha=Math.max(0,1-.2*far); c.strokeStyle=col(clamp(far/3)); c.lineWidth=.85; c.strokeText(W,50,MID+r*STEP); }
      c.globalAlpha=1; c.fillStyle=BONE; c.save(); c.beginPath(); c.rect(0,MID-CAP/2-STEP/2,100,STEP); c.clip(); for(let j=0;j<2;j++) c.fillText(W,50,MID+(j-at)*STEP); c.restore();
    };
  } },
{ id:'textransom', name:'Ransom Note', section:'Text', isNew:true, still:.5,
  line:'Every letter is cut out of a paper of its own.',
  make(px){
    const P=3.9, L=['GIVE','IT','BACK'], PAPER=[['#f4efe2',INK],['#ffffff',INK],[INK,'#f6f1e6'],['#e8dfca','#b3202a'],['#e23b3f','#fff6ea'],['#f5c93d',INK]], FACE=['700 {}px Georgia,serif','800 {}px "Helvetica Neue",Helvetica,Arial,sans-serif','700 {}px "Courier New",Courier,monospace','400 {}px Impact,"Arial Black",sans-serif','italic 700 {}px "Times New Roman",Times,serif'];
    return (c,t)=>{
      const no=Math.floor(mod(t,P)/1.3); reset(c,px,GREEN); c.textBaseline='middle'; let n=0, last=-1;
      L.forEach((l,li)=>{
        const H=Array.from(l).map(ch=>{ const h=k=>hash(no*97+n*13+k,7+k); let p=Math.floor(h(1)*PAPER.length); if(p===last) p=(p+1+Math.floor(h(2)*(PAPER.length-1)))%PAPER.length; last=p; n++; const fs=26*(1+.34*(h(3)-.42)), low=h(9)>.66; c.font=FACE[Math.floor(h(4)*FACE.length)].replace('{}',fs); const s=low?ch.toLowerCase():ch, w=Math.max(c.measureText(s).width+5.5,fs*.52); return {s,w,h,p,fs,font:c.font}; });
        let x=50-H.reduce((a,q)=>a+q.w,0)/2-(H.length-1)*.4;
        H.forEach(q=>{ const {h}=q, tall=q.fs*1.02; c.save(); c.translate(x+q.w/2,19+li*31+4*(h(5)-.5)); c.rotate((h(6)-.5)*.3); x+=q.w+.8;
          const e=k=>1.8*(h(k)-.5), path=(dx,dy)=>{ c.beginPath(); c.moveTo(-q.w/2+e(11)+dx,-tall/2+e(12)+dy); c.lineTo(q.w/2+e(13)+dx,-tall/2+e(14)+dy); c.lineTo(q.w/2+e(15)+dx,tall/2+e(16)+dy); c.lineTo(-q.w/2+e(17)+dx,tall/2+e(18)+dy); c.closePath(); };
          c.fillStyle='rgba(0,0,0,.24)'; path(.7,1.3); c.fill(); c.fillStyle=PAPER[q.p][0]; path(0,0); c.fill(); c.fillStyle=PAPER[q.p][1]; c.font=q.font; c.fillText(q.s,0,q.fs*.05); c.restore(); });
      });
    };
  } }
);
})();
