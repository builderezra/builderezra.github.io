(function(){ 'use strict';
const {clamp,seg,E,photo}=window.FXK;
const BONE='#e7e2d5', COAL='#0c0c0d';
const mod=(t,P)=>((t%P)+P)%P, mix=(a,b,k)=>a+(b-a)*k, sm=(a,b,x)=>{ x=clamp((x-a)/(b-a)); return x*x*(3-2*x); };
const h2=(x,y,s)=>{ let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,2147483589); h=Math.imul(h^(h>>>13),1274126177); h^=h>>>16; h=Math.imul(h,2246822519); return ((h^(h>>>13))>>>0)/4294967296; };
const vn=(x,y,s)=>{ const xi=Math.floor(x), yi=Math.floor(y); let fx=x-xi, fy=y-yi; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); const a=h2(xi,yi,s), b=h2(xi+1,yi,s), c=h2(xi,yi+1,s), e=h2(xi+1,yi+1,s); return a+(b-a)*fx+(c-a)*fy+(a-b-c+e)*fx*fy; };
const vn3=(x,y,z,s)=>{ const zi=Math.floor(z); let f=z-zi; f=f*f*(3-2*f); return mix(vn(x,y,s+zi*101),vn(x,y,s+zi*101+101),f); };
const fbm=(x,y,s,o)=>{ let v=0,a=.5,n=0; for(let i=0;i<o;i++){ v+=a*vn(x,y,s+i*17); n+=a; a*=.5; x=x*2.03+11.3; y=y*2.03+4.7; } return v/n; };
const sheet=(w,h)=>{ const C=document.createElement('canvas'); C.width=w; C.height=h||w; return [C,C.getContext('2d',{willReadFrequently:true})]; };
const PLATES={ revuelto:[['#18181b',19.6,63.1,9.7,3.6],['#7f92a4',78.2,57.2,8.4,2.8]] };
function part(key,x,y,s,N){ const [C,g]=sheet(N), im=photo(key), k=N/s; g.fillStyle='#8b96a8'; g.fillRect(0,0,N,N); g.imageSmoothingQuality='high';
  if(im){ const q=im.naturalWidth/320; g.drawImage(im,x*q,y*q,s*q,s*q,0,0,N,N); } for(const p of PLATES[key]||[]){ g.fillStyle=p[0]; g.fillRect((p[1]*3.2-x)*k,(p[2]*3.2-y)*k,p[3]*3.2*k,p[4]*3.2*k); } return [C,g]; }
const reset=(c,px)=>{ c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.imageSmoothingEnabled=true; };
window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'starglint', name:'Star Glint', section:'Glows / Bloom / Light', isNew:true, still:2,
  line:'Puts a star on the brightest small lights: sun on water, a headlight, chrome.',
  make(px){
    const X0=2, Y0=94, S=164, k=100/S, [PIC]=part('revuelto',X0,Y0,S,px), AT=[[139,185,.98],[26,189,.94]], F=1080/320*S/100;
    const LEN=380, R=LEN*1.2+30, Z=Math.max(24,Math.round(2*R/F*px/100)), [STAR,g]=sheet(Z), I=g.createImageData(Z,Z), turn=14*Math.PI/180, bow=[1.08,1,.85], part4=Math.PI/2;
    for(let y=0;y<Z;y++) for(let x=0;x<Z;x++){ const dx=((x+.5)/Z*2-1)*R, dy=((y+.5)/Z*2-1)*R, r=Math.hypot(dx,dy), o=(y*Z+x)*4; I.data[o+3]=255; if(r>R) continue; const w=Math.atan2(dy,dx)-turn, z=Math.floor(w/part4+.5), a=w-z*part4, u=r*Math.cos(a), v=Math.abs(r*Math.sin(a));
      const core=(Math.exp(-r*r/18)*1.2+Math.exp(-r/25)*.22)*(1-sm(.6,1,r/R)); for(let j=0;j<3;j++){ const f=Math.max(0,1-u/(LEN*bow[j])), e=Math.max(.55+2.6*f,.75*F*100/px); I.data[o+j]=255*Math.min(1,Math.exp(-v*v/(e*e))*f*1.15+core); } }
    g.putImageData(I,0,0); const P=5;
    return (c,t)=>{
      const u=mod(t,P); reset(c,px); c.drawImage(PIC,0,0,100,100); c.globalCompositeOperation='screen';
      AT.forEach((a,n)=>{ const on=E.out(seg(u,.8+n*.16,1.25+n*.16))*(1-E.in(seg(u,4.2,4.6))); if(!(on>0)) return; const X=a[0]*3.375, Y=a[1]*3.375, q=Math.sqrt(a[2]/.98), h=clamp((vn(X/70,Y/70,3)-.5)*1.6+.5), tw=q*(1-.6*sm(.35,.75,vn3(X/60,Y/60,u*2.1,4)))*on, L=(.35+.65*q)*(.55+.6*h)*(.5+.5*tw)*R/F;
        c.globalAlpha=Math.min(1,tw*1.1); c.drawImage(STAR,(a[0]-X0)*k-L,(a[1]-Y0)*k-L,2*L,2*L); });
    };
  } },
{ id:'floormirror', name:'Floor Reflection', section:'Perspective / 3D', isNew:true, still:2.2,
  line:'Stands the layer on a shiny floor: a mirrored copy under it that fades, softens and ripples like wet ground.',
  make(px){
    const CX=10, CW=80, CY=7, CH=52, LOW=CY+CH, n=Math.round(CW*px/100), m=Math.round(CH*px/100), GAP=.6, [PIC,g]=sheet(n,m), im=photo('huracan'), F=10.8;
    g.imageSmoothingQuality='high'; g.fillStyle='#8b96a8'; g.fillRect(0,0,n,m); if(im){ const q=im.naturalWidth/320; g.drawImage(im,0,66*q,320*q,208*q,0,0,n,m); }
    const soft=(from,times)=>{ let A=from; for(let i=0;i<times;i++){ const [B,b]=sheet(Math.max(4,Math.round(A.width/2)),Math.max(4,Math.round(A.height/2))); b.imageSmoothingQuality='high'; b.drawImage(A,0,0,B.width,B.height); A=B; } return A; };
    const pad=10, [ROOM,r]=sheet(Math.round((CW+2*pad)*px/100),Math.round((CH+pad)*px/100)); r.drawImage(PIC,Math.round(pad*px/100),Math.round(pad*px/100)); const LAY=[ROOM,soft(ROOM,2),soft(ROOM,3)], P=5.4, ROW=100/px*2;
    return (c,t)=>{
      const u=mod(t,P), on=E.inOut(seg(u,.8,1.4))*(1-E.inOut(seg(u,4.5,5))); reset(c,px); c.fillStyle=COAL; c.fillRect(0,0,100,100); c.drawImage(PIC,CX,CY,CW,CH); if(!(on>.002)) return;
      const len=CH*.7; c.globalCompositeOperation='lighter';
      for(let y=LOW+GAP;y<100;y+=ROW){
        const q=y+ROW/2-LOW-GAP, kk=q/len; if(kk>=1.35) break; const a=.72*Math.pow(1-kk/1.35,1.7)*on, l=Math.min(2,kk*2.4*.45), Y=y*F, w=.6*(Math.sin(Y*.07+u*3.1)*5+Math.sin(Y*.16-u*4.3)*2.5)*Math.min(1,kk*3+.15)/F*2.2, d=.6*Math.sin(Y*.1+u*2.2)*4*Math.min(1,kk*3)/F, up=(q+d)/.9;
        for(let i=0;i<3;i++){ const v=i===0?1-l:i===1?1-Math.abs(l-1):l-1; if(v<=.01) continue; const L=LAY[i], s=L.height/(CH+pad), sy=(CH+pad-up-ROW/.9)*s; if(sy<0) continue; c.globalAlpha=a*v;
          c.save(); c.translate(0,2*y+ROW); c.scale(1,-1); c.drawImage(L,0,sy,L.width,Math.max(.5,ROW/.9*s),CX-pad-w,y,CW+2*pad,ROW+.05); c.restore(); }
      }
    };
  } },
{ id:'shatter', name:'Shatter', section:'Transitions', isNew:true, still:1.75,
  line:'The picture cracks and falls apart like glass.',
  make(px){
    const W=1080, X=594, Y=432, sd=14, many=34, k=100/W, [PIC]=part('towers',0,0,320,px), [LIT,g]=sheet(px), S=[[X+4,Y]], R=Math.hypot(W,W)*.62, far=Math.hypot(X,W-Y), L=[];
    for(let q=1;S.length<many;q++){ const m=5+Math.round(q*2.6), r=R*Math.pow(q/Math.max(3,Math.sqrt(many/1.5)),1.5); for(let j=0;j<m&&S.length<many;j++){ const a=(j+h2(q,j,sd)*.75+(q&1)*.5)/m*6.283, b=r*(.78+.5*h2(j,q,sd+1)); S.push([X+Math.cos(a)*b,Y+Math.sin(a)*b]); } }
    S.forEach((s,n)=>{ let P=[[0,0],[W,0],[W,W],[0,W]];
      for(let o=0;o<many&&P.length;o++){ if(o===n) continue; const ex=S[o][0]-s[0], ey=S[o][1]-s[1], c=(S[o][0]**2+S[o][1]**2-s[0]**2-s[1]**2)/2, f=p=>p[0]*ex+p[1]*ey-c, Q=[];
        for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length], u=f(a), v=f(b); if(u<=0) Q.push(a); if((u<0&&v>0)||(u>0&&v<0)){ const m=u/(u-v); Q.push([a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m]); } } P=Q; }
      if(P.length<3) return; let A=0, x=0, y=0; P.forEach((a,i)=>{ const b=P[(i+1)%P.length], w=a[0]*b[1]-b[0]*a[1]; A+=w; x+=(a[0]+b[0])*w; y+=(a[1]+b[1])*w; }); if(Math.abs(A)<1) return; x/=3*A; y/=3*A; const dx=x-X, dy=y-Y, l=Math.hypot(dx,dy)||1;
      L.push({ P, x, y, ux:dx/l, uy:dy/l, late:l/far*.32, z:h2(n,1,sd+9), an:h2(n,2,sd)-.5, ti:h2(n,3,sd)-.3, ax:h2(n,4,sd)*3.14 }); });
    L.sort((a,b)=>a.z-b.z);
    const EDGE=[]; L.forEach(o=>o.P.forEach((u,i)=>{ const v=o.P[(i+1)%o.P.length], ex=v[1]-u[1], ey=u[0]-v[0], l=Math.hypot(ex,ey); if(l<.5) return; const s=ex*(u[0]-o.x)+ey*(u[1]-o.y)<0?-1:1, nx=ex/l*s, ny=ey/l*s, q=.42+.58*(-nx*.6-ny*.8); if(q>.05&&!((u[0]<=0&&v[0]<=0)||(u[1]<=0&&v[1]<=0)||(u[0]>=W&&v[0]>=W)||(u[1]>=W&&v[1]>=W))) EDGE.push([u,v,nx,ny,q]); }));
    const way=(c,P)=>{ c.beginPath(); P.forEach((a,i)=>i?c.lineTo(a[0],a[1]):c.moveTo(a[0],a[1])); c.closePath(); }, P=4.2;
    const at=u=>u<.8?0:u<1?mix(0,.2,E.out(seg(u,.8,1))):u<2?mix(.2,.42,seg(u,1,2)):u<3?mix(.42,1,Math.pow(seg(u,2,3),1.3)):1;
    return (c,t)=>{
      const u=mod(t,P), b0=u>=3.5?0:at(u); reset(c,px); if(!(b0>0)){ c.drawImage(PIC,0,0,100,100); return; } c.fillStyle=COAL; c.fillRect(0,0,100,100); if(b0>=1) return;
      const now=L.map(o=>{ const w=clamp((b0-o.late)/.68), e=Math.pow(w,.75); return { o, w, ti:o.ti*2.04*w, an:o.an*3*w, sc:1+(o.z-.35)*.54*w, x:o.ux*.6*(260+420*o.z)*e, y:o.uy*.6*(240+300*o.z)*e+825*w*w*(.7+.6*o.z)+W*1.15*Math.pow(w,6) }; });
      g.setTransform(1,0,0,1,0,0); g.globalAlpha=1; g.drawImage(PIC,0,0); g.setTransform(px/W,0,0,px/W,0,0);
      for(const n of now){ const v=.35*Math.sin(n.ti)*sm(0,.06,n.w); if(Math.abs(v)<.004) continue; g.globalAlpha=Math.abs(v); g.fillStyle=v>0?'#fff':'#000'; way(g,n.o.P); g.fill(); }
      g.strokeStyle='#fff'; const lit=.55*sm(0,.04,b0); for(const [wide,am] of [[9,.42],[5,.5]]) for(const e of EDGE){ g.globalAlpha=Math.min(1,lit*.9*am*e[4]*1.25); g.lineWidth=wide; const x=-e[2]*wide/2, y=-e[3]*wide/2; g.beginPath(); g.moveTo(e[0][0]+x,e[0][1]+y); g.lineTo(e[1][0]+x,e[1][1]+y); g.stroke(); }
      for(const n of now){ if(n.w>=1) continue; const ca=Math.cos(n.an)*n.sc, sa=Math.sin(n.an)*n.sc, cx=Math.cos(n.o.ax), sx=Math.sin(n.o.ax), co=Math.max(.06,Math.abs(Math.cos(n.ti))), k1=cx*cx*co+sx*sx, k2=cx*sx*(co-1), k3=sx*sx*co+cx*cx;
        c.save(); c.globalAlpha=1-sm(.9,1,n.w); c.scale(k,k); c.beginPath(); c.rect(0,0,W,W); c.clip(); c.transform(ca*k1-sa*k2,sa*k1+ca*k2,ca*k2-sa*k3,sa*k2+ca*k3,n.o.x+n.x,n.o.y+n.y); c.translate(-n.o.x,-n.o.y); way(c,n.o.P); c.clip(); c.drawImage(LIT,0,0,W,W); c.restore(); }
    };
  } },
{ id:'flames', name:'Flames', section:'Generative', isNew:true, still:2.4,
  line:'The layer is on fire: flames climb from its outline and its inside glows hot.',
  make(px){
    const N=88, ps=N/1080, HIGH=360*ps, [WORD,w]=sheet(px), [SMALL,q]=sheet(N), [FIRE,f]=sheet(N), [HOT,h]=sheet(N), [BURN,b]=sheet(px), [NEAR,z]=sheet(11), IF=f.createImageData(N,N), IH=h.createImageData(N,N), IZ=z.createImageData(11,11);
    w.setTransform(px/100,0,0,px/100,0,0); w.fillStyle=BONE; w.font='900 60px "Arial Black", Arial, Helvetica, sans-serif'; w.textAlign='left'; w.textBaseline='alphabetic'; const m=w.measureText('HOT'), cap=m.actualBoundingBoxAscent>20?m.actualBoundingBoxAscent:43; w.setTransform(px/100*88/m.width,0,0,px/100*36/cap,px*.06,px*.93); w.fillText('HOT',0,0);
    q.imageSmoothingQuality='high'; q.drawImage(WORD,0,0,N,N); const D0=q.getImageData(0,0,N,N).data, A=new Float32Array(N*N), D=new Float32Array(N*N), T=new Float32Array(N*N); for(let i=0;i<N*N;i++) A[i]=D0[i*4+3]/255;
    for(let x=0;x<N;x++){ let v=1e6; for(let y=N-1;y>=0;y--){ const i=y*N+x; v=A[i]>.5?0:v+1; D[i]=Math.min(v/HIGH,2.5); } }
    for(let n=0;n<3;n++){ for(let y=0;y<N;y++) for(let x=0;x<N;x++) T[y*N+x]=(D[y*N+Math.max(0,x-1)]+D[y*N+x]+D[y*N+Math.min(N-1,x+1)])/3; for(let y=0;y<N;y++) for(let x=0;x<N;x++) D[y*N+x]=(T[Math.max(0,y-1)*N+x]+T[y*N+x]+T[Math.min(N-1,y+1)*N+x])/3; }
    for(let n=0;n<9;n++){ for(let y=0;y<N;y++) for(let x=0;x<N;x++) T[y*N+x]=(D[y*N+Math.max(0,x-1)]+D[y*N+x]+D[y*N+Math.min(N-1,x+1)])/3; D.set(T); }
    const f1=1/62, f2=1/24, P=5.2, far=(x,y)=>{ x=clamp(x,0,N-1.001); const i=x|0, k=x-i; return D[y*N+i]*(1-k)+D[y*N+i+1]*k; };
    return (c,t)=>{
      const u=mod(t,P), am=E.inOut(seg(u,.7,1.5))*(1-E.inOut(seg(u,4.2,4.8))); reset(c,px); c.fillStyle=COAL; c.fillRect(0,0,100,100); if(!(am>.002)){ c.drawImage(WORD,0,0,100,100); return; }
      const run=u, Z=new Float32Array(121), hot=.7*am;
      for(let y=0;y<N;y++) for(let x=0;x<N;x++){
        const i=y*N+x, o=i*4, X=(x+.5)/ps*.62, Y=(y+.5)/ps*.62, U=Y+run*330*.62; IF.data[o+3]=0;
        if(A[i]>.02){ const g=.55+.45*vn(X*f2,U*f2*.5,31), e=1-.55*sm(0,1,A[Math.min(N-1,y+1)*N+x]); IH.data[o]=255; IH.data[o+1]=150+95*g*e; IH.data[o+2]=40+110*g*e*e; IH.data[o+3]=255*hot; } else IH.data[o+3]=0;
        const r0=D[i]; if(r0>1.9||A[i]>.98) continue; const wb=(vn(X*f1*1.3,U*f1*.8,8)-.5)*74*Math.min(1,r0*1.6), d=far(x+wb/.62*ps,y), hx=.32+.95*vn3(X*f1*1.5+wb*f1*.5,U*f1*.16,run*1.5,14), nz=fbm((X+wb*.6)*f2,U*f2*.3,25,3)-.5;
        const v=clamp((1-d/hx+nz*1.175*Math.min(1,d*2.2+.12))*1.35,0,1.25); if(v<.02) continue; const a=sm(0,.3,v), e=sm(.22,.66,v), g=sm(.6,1.12,v);
        IF.data[o]=255*Math.min(1,.75*a+.25*e+.2*e+g*.4); IF.data[o+1]=255*Math.min(1,.353*(.28*a+.75*e)+e*.32+g*.55); IF.data[o+2]=255*Math.min(1,.063*a*.5+e*.05+g*.55); IF.data[o+3]=255*Math.min(1,a*am); Z[(y/8|0)*11+(x/8|0)]+=a*am/64;
      }
      for(let i=0;i<121;i++){ const g=Math.min(1,Z[i])*.5*am*255; IZ.data[i*4]=g; IZ.data[i*4+1]=g*.353*.8; IZ.data[i*4+2]=g*.063*.5; IZ.data[i*4+3]=255; }
      f.putImageData(IF,0,0); h.putImageData(IH,0,0); z.putImageData(IZ,0,0);
      c.globalCompositeOperation='screen'; c.drawImage(NEAR,-5,-5,110,110); c.globalCompositeOperation='source-over'; c.drawImage(FIRE,0,0,100,100);
      b.globalCompositeOperation='copy'; b.drawImage(WORD,0,0); b.globalCompositeOperation='source-atop'; b.drawImage(HOT,0,0,px,px); c.drawImage(BURN,0,0,100,100);
    };
  } });
})();
