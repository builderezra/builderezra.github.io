(function(){ 'use strict';
const {clamp,seg,E,photo}=window.FXK;
const BONE='#e7e2d5';
const mod=(t,P)=>((t%P)+P)%P, mix=(a,b,k)=>a+(b-a)*k, sm=(a,b,x)=>{ x=clamp((x-a)/(b-a)); return x*x*(3-2*x); };
const h2=(x,y,s)=>{ let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,2147483589); h=Math.imul(h^(h>>>13),1274126177); h^=h>>>16; h=Math.imul(h,2246822519); return ((h^(h>>>13))>>>0)/4294967296; };
const vn=(x,y,s)=>{ const xi=Math.floor(x), yi=Math.floor(y); let fx=x-xi, fy=y-yi; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); const a=h2(xi,yi,s), b=h2(xi+1,yi,s), c=h2(xi,yi+1,s), e=h2(xi+1,yi+1,s); return a+(b-a)*fx+(c-a)*fy+(a-b-c+e)*fx*fy; };
const vn3=(x,y,z,s)=>{ const zi=Math.floor(z); let f=z-zi; f=f*f*(3-2*f); return mix(vn(x,y,s+zi*101),vn(x,y,s+zi*101+101),f); };
const fbm=(x,y,s,o)=>{ let v=0,a=.5,n=0; for(let i=0;i<o;i++){ v+=a*vn(x,y,s+i*17); n+=a; a*=.5; x=x*2.03+11.3; y=y*2.03+4.7; } return v/n; };
const sheet=(w,h)=>{ const C=document.createElement('canvas'); C.width=w; C.height=h||w; return [C,C.getContext('2d',{willReadFrequently:true})]; };
const PLATES={ mclaren:[['#b4553a',77.6,52.4,15.8,8]], tesla:[['#8ea2a8',72.4,58.2,11.8,5.6]] };
function part(key,x,y,s,N){ const [C,g]=sheet(N), im=photo(key), k=N/s; g.fillStyle='#8b96a8'; g.fillRect(0,0,N,N); g.imageSmoothingQuality='high';
  if(im){ const q=im.naturalWidth/320; g.drawImage(im,x*q,y*q,s*q,s*q,0,0,N,N); } for(const p of PLATES[key]||[]){ g.fillStyle=p[0]; g.fillRect((p[1]*3.2-x)*k,(p[2]*3.2-y)*k,p[3]*3.2*k,p[4]*3.2*k); } return [C,g]; }
const reset=(c,px)=>{ c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.imageSmoothingEnabled=true; };
window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'ledscreen', name:'LED Screen', section:'Stylise', isNew:true, still:2.4,
  line:'The picture on a stadium screen: rows of glowing lamps with dark between them.',
  make(px){
    const N=17, M=6, SLIDE=60, S=230, W=S+SLIDE, w=Math.round(W/S*N*M), h=N*M, U=100/N;
    const [BIG]=wide(px*1.5|0), D=wide(h)[1].getImageData(0,0,w,h).data, [SMALL,s]=sheet(N), I=s.createImageData(N,N);
    function wide(H){ const [C,g]=sheet(Math.round(W/S*H),H), im=photo('mclaren'), X=8, Y=34; g.fillStyle='#8b96a8'; g.fillRect(0,0,C.width,H); g.imageSmoothingQuality='high'; const k=H/S;
      if(im){ const q=im.naturalWidth/320; g.drawImage(im,X*q,Y*q,W*q,S*q,0,0,C.width,H); } for(const p of PLATES.mclaren){ g.fillStyle=p[0]; g.fillRect((p[1]*3.2-X)*k,(p[2]*3.2-Y)*k,p[3]*3.2*k,p[4]*3.2*k); } return [C,g]; }
    const P=5.2;
    return (c,t)=>{
      const u=mod(t,P), at=E.inOut(seg(u,.7,4.9))*(w-h), on=100*E.inOut(seg(u,.8,1.5)), off=100*E.inOut(seg(u,4.2,4.9));
      reset(c,px); const q=BIG.height/h; c.drawImage(BIG,at*q,0,BIG.height,BIG.height,0,0,100,100); if(on<=off) return;
      const x0=Math.round(at); c.save(); c.beginPath(); c.rect(off,0,on-off,100); c.clip(); c.fillStyle='#020202'; c.fillRect(0,0,100,100);
      for(let j=0;j<N;j++) for(let i=0;i<N;i++){
        let r=0,g=0,b=0; for(let y=0;y<M;y++) for(let x=0;x<M;x++){ const o=((j*M+y)*w+Math.min(w-1,x0+i*M+x))*4; r+=D[o]*D[o]; g+=D[o+1]*D[o+1]; b+=D[o+2]*D[o+2]; }
        r=Math.sqrt(r/(M*M)); g=Math.sqrt(g/(M*M)); b=Math.sqrt(b/(M*M)); const R=U*.5*.74*(.72+.28*Math.max(r,g,b)/255), lit=v=>Math.min(255,v*1.35*1.12)|0, z=(j*N+i)*4, far=3.14*R*R/(U*U)*1.35*.63*1.1;
        c.fillStyle='rgb('+lit(r)+','+lit(g)+','+lit(b)+')'; c.beginPath(); c.arc((i+.5)*U,(j+.5)*U,R,0,6.2832); c.fill(); I.data[z]=r*far; I.data[z+1]=g*far; I.data[z+2]=b*far; I.data[z+3]=255;
      }
      s.putImageData(I,0,0); c.globalCompositeOperation='screen'; c.drawImage(SMALL,0,0,100,100); c.restore();
    };
  } },
{ id:'filmburn', name:'Film Burn', section:'Fades / Flashes', isNew:true, still:1.36,
  line:'The hot flash at the end of a film roll: it burns in from one side and eats the picture.',
  make(px){
    const Q=26, [LIGHT,g]=sheet(Q), I=g.createImageData(Q,Q), [A]=part('bush',0,0,320,px), [B]=part('clouds',0,0,320,px), P=6.4;
    function light(am,side,run,f){
      const from=am*1.75-.42+sm(.7,1,am)*1.3, all=sm(0,.1,am), fl=1+(h2(f,3,9)-.5)*.35, heat=.72+1.1*.3, ink=[1,.353,.078], way=side;
      for(let y=0;y<Q;y++) for(let x=0;x<Q;x++){
        const X=x/(Q-1)*2.1, Y=y/(Q-1)*2.1, u=.5+(y/(Q-1)-.5)*way, n=fbm(X+run*.33,Y-run*.21,40,4), m=vn3(X*.6+3,Y*.6-run*.4,run*.7,77);
        const v=(from-u*1.05+(n-.5)*1.15+(m-.5)*.95)*fl, halo=Math.exp(Math.min(0,v)*7)*.55, a=sm(-.05,.5,v), b=sm(.34,.86,v), w=sm(.78,1.3,v*heat), o=(y*Q+x)*4;
        I.data[o]=255*Math.min(1,(halo*ink[0]*.8+a*ink[0]*.75+b*.5+w)*all); I.data[o+1]=255*Math.min(1,(halo*ink[1]*.42+a*ink[1]*.95+b*.5+w)*all); I.data[o+2]=255*Math.min(1,(halo*ink[2]*.3+a*ink[2]*.5+b*.16+w*.92)*all); I.data[o+3]=255;
      }
      g.putImageData(I,0,0);
    }
    return (c,t)=>{
      const u=mod(t,P), half=u<P/2, v=half?u:u-P/2, am=v<1.75?Math.pow(seg(v,.6,1.75),1.15):1-Math.pow(seg(v,1.75,2.6),.8); reset(c,px); c.drawImage(half===(v<1.75)?A:B,0,0,100,100);
      if(am>.002){ light(am,v<1.75?1:-1,v*1.4+(half?0:3),Math.floor(v*14)); c.globalCompositeOperation='screen'; const e=50/(Q-1); c.drawImage(LIGHT,-e,-e,100+2*e,100+2*e); }
    };
  } },
{ id:'dustscratch', name:'Dust and Scratches', section:'Stylise', isNew:true, still:2.6,
  line:'An old print through a projector: specks, hairs, running scratches, a jump and a flicker, new on every picture.',
  make(px){
    const PH=1080, k=100/PH, z=2.6, seed=3, [A]=part('tesla',0,14,306,px), P=5.4, LIGHT='rgb(244,236,228)', DARK='rgb(12,12,12)';
    return (c,t)=>{
      const u=mod(t,P); reset(c,px); if(u<.9||u>=4.9){ c.drawImage(A,0,0,100,100); return; }
      const f=Math.floor(u*14+1e-6), R=(i,n)=>h2(i,f,n+seed*31), jy=((R(1,1)-.5)*16+(R(2,1)>.93?46:0))*.45*k*1.5, fl=1+(R(9,4)-.55)*.35/2;
      c.save(); c.beginPath(); c.rect(0,0,100,100); c.clip(); c.drawImage(A,0,jy,100,100); if(jy>0) c.drawImage(A,0,0,A.width,1,0,0,100,jy+.1); else if(jy<0) c.drawImage(A,0,A.height-1,A.width,1,0,100+jy-.1,100,.1-jy);
      if(fl>1){ c.globalCompositeOperation='lighter'; c.globalAlpha=fl-1; c.drawImage(A,0,jy,100,100); c.globalCompositeOperation='source-over'; } else { c.globalAlpha=1-fl; c.fillStyle='#000'; c.fillRect(0,0,100,100); }
      c.scale(k,k); const ink=v=>{ c.globalAlpha=Math.abs(v); c.fillStyle=c.strokeStyle=v>0?LIGHT:DARK; };
      for(let i=0,n=36*(.6+R(7,2));i<n;i++){ const x=R(i,10)*PH, y=R(i,11)*PH, r=(1.1+Math.pow(R(i,12),7)*9)*z, m=1+(R(i,14)*3.4|0); ink(R(i,13)>.3?.92:-.85); c.beginPath();
        for(let j=0;j<m;j++){ const a=x+(R(i,20+j)-.5)*r*2.2, b=y+(R(i,30+j)-.5)*r*2.2, e=r*(.5+R(i,40+j)*.6); c.moveTo(a+e,b); c.arc(a,b,e,0,6.2832); } c.fill(); }
      c.lineCap=c.lineJoin='round'; c.lineWidth=1.6*z+.6;
      for(let i=0,n=.35*5*R(3,3);i<n;i++){ let x=R(i,50)*PH, y=R(i,51)*PH, a=R(i,52)*6.2832; const b=(R(i,53)-.5)*.16, l=50+R(i,54)*190; ink(R(i,55)>.35?.85:-.75); c.beginPath(); c.moveTo(x,y);
        for(let s=0;s<l;s+=6){ a+=6*(b*.35+(vn(s*.05,i,9+f)-.5)*.143); x+=Math.cos(a)*6; y+=Math.sin(a)*6; c.lineTo(x,y); } c.stroke(); }
      for(let i=0;i<4;i++){ const g=Math.floor(u*1.4+i*.37); if(!(h2(g,i,60+seed)<.45)) continue; const x0=h2(g,i,61+seed)*PH, w=(.6+h2(g,i,62)*1.1)*z+.4, v=h2(g,i,63)>.4?.7:-.6, at=y=>x0+(vn(y*.006,f*.35,64+i)-.5)*22;
        for(let q=0;q<PH;q+=24){ const e=sm(.28,.62,vn((q+12)*.022,f*.8,70+i)); if(e<.02) continue; ink(v*e); const a=at(q), b=at(q+24); c.beginPath(); c.moveTo(a-w,q); c.lineTo(a+w,q); c.lineTo(b+w,q+24); c.lineTo(b-w,q+24); c.closePath(); c.fill(); } }
      c.restore();
    };
  } },
{ id:'letterpicture', name:'Letter Picture', section:'Stylise', isNew:true, still:2.2,
  line:'Writes the picture out of letters: your own words, in the picture’s colours.',
  make(px){
    const WORDS='FREE MOTION ', NX=17, w=100/NX, h=w/.6875, NY=Math.ceil(100/h), [PIC]=part('cat',62,36,250,px), [,g]=part('cat',62,36,250,NX*8), D=g.getImageData(0,0,NX*8,NX*8).data, C=[], lum=[], n=NX*8;
    for(let j=0;j<NY;j++) for(let i=0;i<NX;i++){ let r=0,q=0,b=0,m=0; const y0=j*h/100*n, y1=Math.min(n,(j+1)*h/100*n); for(let y=y0|0;y<y1;y++) for(let x=i*8;x<i*8+8;x++){ const o=(y*n+x)*4; r+=D[o]; q+=D[o+1]; b+=D[o+2]; m++; } m=m||1; C.push([r/m/255,q/m/255,b/m/255]); lum.push((.3*r+.59*q+.11*b)/m/255); }
    const all=lum.slice().sort((a,b)=>a-b), lo=all[all.length*.04|0], hi=Math.max(lo+.08,all[all.length*.97|0]), [TEXT,x]=sheet(px), P=5; let step=-1;
    const cells=C.map((a,i)=>{ const L=.07+.93*clamp((clamp((lum[i]-lo)/(hi-lo))-.45)*(1+.55*1.6)*.75+.5), top=Math.max(.02,a[0],a[1],a[2]); return { s:.66+.44*L, f:'rgb('+a.map(v=>255*mix(1,v/top,.7)*L|0).join(',')+')' }; });
    function write(k){ if(k===step) return; step=k; x.setTransform(1,0,0,1,0,0); x.fillStyle='#0b0a09'; x.fillRect(0,0,px,px); x.font='bold 100px "Courier New", monospace'; x.textAlign='center'; x.textBaseline='alphabetic';
      const m=x.measureText('H'), cap=m.actualBoundingBoxAscent>30?m.actualBoundingBoxAscent/100:.6, F=.78*h/cap/100, e=m.width*F, q=e>w*.98?w*.98/e:1, u=px/100;
      for(let j=0;j<NY;j++) for(let i=0;i<NX;i++){ const o=cells[j*NX+i], ch=WORDS[(i+j*NX+k)%12]; if(ch===' ') continue; x.setTransform(u*F*q*o.s,0,0,u*F*o.s,u*(i+.5)*w,u*((j+.5)*h+.39*h*o.s)); x.fillStyle=o.f; x.fillText(ch,0,0); } }
    return (c,t)=>{
      const u=mod(t,P), X=u<4 ? 100*E.inOut(seg(u,.8,1.6)) : 100*(1-E.inOut(seg(u,4,4.6))); reset(c,px); c.drawImage(PIC,0,0,100,100); if(X<.05) return;
      write(Math.floor(u*6+1e-6)%12); c.drawImage(TEXT,0,0,X*px/100,px,0,0,X,100); if(X<99.9){ c.fillStyle=BONE; c.fillRect(X-.4,0,.8,100); }
    };
  } });
})();
