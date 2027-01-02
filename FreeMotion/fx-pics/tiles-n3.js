(function(){ 'use strict';
const {clamp,seg,E,photo}=window.FXK;
const mod=(t,P)=>((t%P)+P)%P, mix=(a,b,k)=>a+(b-a)*k, sm=(a,b,x)=>{ x=clamp((x-a)/(b-a)); return x*x*(3-2*x); };
const h2=(x,y,s)=>{ let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,2147483589); h=Math.imul(h^(h>>>13),1274126177); h^=h>>>16; h=Math.imul(h,2246822519); return ((h^(h>>>13))>>>0)/4294967296; };
const vn=(x,y,s)=>{ const xi=Math.floor(x), yi=Math.floor(y); let fx=x-xi, fy=y-yi; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); const a=h2(xi,yi,s), b=h2(xi+1,yi,s), c=h2(xi,yi+1,s), e=h2(xi+1,yi+1,s); return a+(b-a)*fx+(c-a)*fy+(a-b-c+e)*fx*fy; };
const sheet=(w,h)=>{ const C=document.createElement('canvas'); C.width=w; C.height=h||w; return [C,C.getContext('2d',{willReadFrequently:true})]; };
function part(key,x,y,s,N){ const [C,g]=sheet(N), im=photo(key), k=N/s; g.fillStyle='#8b96a8'; g.fillRect(0,0,N,N); g.imageSmoothingQuality='high';
  if(im){ const q=im.naturalWidth/320; g.drawImage(im,x*q,y*q,s*q,s*q,0,0,N,N); } return [C,g]; }
const reset=(c,px)=>{ c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.imageSmoothingEnabled=true; };
function blur(src,N,r){ const a=Float32Array.from(src), b=new Float32Array(src.length), k=1/(2*r+1);
  for(let n=0;n<3;n++){ for(let y=0;y<N;y++){ const o=y*N; let s=a[o]*r; for(let x=0;x<r;x++) s+=a[o+x]; for(let x=0;x<N;x++){ s+=a[o+Math.min(N-1,x+r)]; b[o+x]=s*k; s-=a[o+Math.max(0,x-r)]; } }
    for(let x=0;x<N;x++){ let s=b[x]*r; for(let y=0;y<r;y++) s+=b[x+y*N]; for(let y=0;y<N;y++){ s+=b[x+Math.min(N-1,y+r)*N]; a[x+y*N]=s*k; s-=b[x+Math.max(0,y-r)*N]; } } } return a; }
const planes=(D,n)=>[0,1,2].map(c=>{ const p=new Float32Array(n); for(let i=0;i<n;i++) p[i]=D[i*4+c]; return p; });
const at=(p,N,x,y)=>{ x=clamp(x,0,N-1.001); y=clamp(y,0,N-1.001); const xi=x|0, yi=y|0, fx=x-xi, fy=y-yi, i=yi*N+xi; return (p[i]*(1-fx)+p[i+1]*fx)*(1-fy)+(p[i+N]*(1-fx)+p[i+N+1]*fx)*fy; };
const stage=gen=>{ let done=false; const run=ms=>{ if(done) return true; const t0=performance.now(); for(;;){ if(gen.next().done){ done=true; return true; } if(performance.now()-t0>=ms) return false; } }; return { step:ms=>run(Math.max(0,+ms||0)), finish:()=>run(Infinity) }; };
window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'rainglass', name:'Rain on Glass', section:'Generative', isNew:true, still:2.6,
  line:'Drops on a misty window: they sit, dry and run, and the picture stands upside down in each.',
  make(px){
    const N=Math.min(144,Math.max(48,Math.round(px))), ps=N/1080, z=2.4, sd=52, bend=2.84, [PIC]=part('dusk',0,0,320,px), [,q]=part('dusk',0,0,320,N), CLEAR=planes(q.getImageData(0,0,N,N).data,N*N), [GLASS,g]=sheet(N), I=g.createImageData(N,N), n=N*N, P=6;
    const MIST=CLEAR.map(p=>blur(p,N,Math.max(1,Math.round(N*.016)))), M=new Float32Array(n*5), W=new Float32Array(n); for(let i=0;i<n;i++){ for(let c=0;c<3;c++) MIST[c][i]=mix(CLEAR[c][i],MIST[c][i],.84)*.94+8.4; I.data[i*4+3]=255; }
    const drop=(X,Y,r,tall,k)=>{ const x=X*ps, y=Y*ps, R=r*ps; for(let j=Math.max(0,Math.floor(y-R*tall*1.3));j<=Math.min(N-1,y+R*tall*1.3);j++) for(let i=Math.max(0,Math.floor(x-R*1.2));i<=Math.min(N-1,x+R*1.2);i++){ const dx=(i+.5-x)/R, dy=(j+.5-y)/(R*(j+.5<y?tall:1)), l=dx*dx+dy*dy; if(l>1.4) continue; const a=Math.atan2(dy,dx), v=Math.sqrt(l)/(1+.09*Math.sin(a*2+k)+.06*Math.sin(a*3+k*2.3)); if(v>=1) continue; const o=(j*N+i)*5, h=Math.sqrt(1-v*v)*r; if(h>M[o]){ M[o]=h; M[o+1]=dx; M[o+2]=dy; M[o+3]=R; M[o+4]=clamp((1-v)*R*.8); } } };
    function rain(T){
      M.fill(0); W.fill(0);
      for(let l=0;l<2;l++){ const w=(l?58:27)*z; for(let j=-1;j*w<1080+w;j++) for(let i=-1;i*w<1080+w;i++){ const r0=h2(i,j,1+l*9+sd), life=T*(.1+.12*h2(i,j,7+l+sd))+h2(i,j,8+l+sd), e=Math.floor(life), v=life-e; if(h2(i*7+e,j,2+l*9+sd)>.55*(l?.42:.85)) continue; const r=w*(.13+.27*r0*r0)*sm(0,.12,v)*(1-sm(.82,1,v)); if(r>1) drop((i+.2+.6*h2(i+e,j,3+l+sd))*w,(j+.2+.6*h2(i,j+e,4+l+sd))*w,r,1.08+.2*r0,r0*20); } }
      const cw=74*z, ch=380*z;
      for(let i=-1;i*cw<1080+cw;i++) for(let j=-2;j*ch<1080+ch;j++){
        if(h2(i,j,20+sd)>.55*.75) continue; const ph=T*(.16+.16*h2(i,5,21+sd))+h2(i,6,22+sd), e=Math.floor(ph), v=ph-e, go=(v+.04*Math.sin(v*18.849))*1.9, x0=(i+.5)*cw+(h2(i,j,23+sd)-.5)*cw*.5, y0=(j+go)*ch, left=sm(0,.05,v)*(1-sm(.88,1,v)), r=z*(9+9*h2(i,j,24+sd))*left, tl=Math.min(go,1.1)*ch; if(!(r>.5)) continue;
        const wx=y=>x0+Math.sin(y*.012/z+i*2)*8*z+Math.sin(y*.031/z+j)*3*z;
        for(let y=Math.max(0,Math.floor((y0-tl)*ps));y<Math.min(N,y0*ps);y++){ const Y=(y+.5)/ps, a=(y0-Y)/tl; if(a<0||a>1) continue; const x=wx(Y)*ps, w=r*(.72-.34*a)*ps, k=(1-sm(.55,1,a))*left; for(let m=Math.max(0,Math.floor(x-w-2));m<=Math.min(N-1,x+w+2);m++){ const s=clamp(w-Math.abs(m+.5-x),0,1)*k; if(s>W[y*N+m]) W[y*N+m]=s; } }
        const dd=tl/11, k=Math.min(1,dd/(20*z)); for(let b=1;b<11;b++){ const y=y0-b*dd-h2(i,b,25+e)*10*z*k, br=r*k*(.12+.3*h2(i+b,j,26+e))*(1-b/13); if(br>1) drop(wx(y)+(h2(b,i,27)-.5)*r*.5,y,br,1.1,b); } drop(wx(y0),y0,r,1.55,i);
      }
      for(let i=0;i<n;i++){ const c=W[i]*.92, m=i*5, k=M[m+4], o=i*4; if(!(k>0)){ I.data[o]=mix(MIST[0][i],CLEAR[0][i],c); I.data[o+1]=mix(MIST[1][i],CLEAR[1][i],c); I.data[o+2]=mix(MIST[2][i],CLEAR[2][i],c); continue; }
        const dx=M[m+1], dy=M[m+2], R=M[m+3], e=Math.min(1,Math.hypot(dx,dy)), x=i%N-dx*R*(1+bend)*1.3, y=(i/N|0)-dy*R*(1+bend)*1.3-R*.4, dk=1-.5*Math.pow(e,5)-.16*clamp(-dy), li=255*(Math.exp(-((dx+.34)*(dx+.34)+(dy+.42)*(dy+.42))*26)*.75+clamp(dy)*e*e*e*.2);
        for(let j=0;j<3;j++) I.data[o+j]=mix(mix(MIST[j][i],CLEAR[j][i],c),Math.min(255,at(CLEAR[j],N,x,y)*dk+li),k); }
      g.putImageData(I,0,0);
    }
    return (c,t)=>{ const u=mod(t,P), on=E.inOut(seg(u,.8,1.5))*(1-E.inOut(seg(u,5,5.6))); reset(c,px); c.drawImage(PIC,0,0,100,100); if(on>.002){ rain(u*1.2); c.globalAlpha=on; c.drawImage(GLASS,0,0,100,100); } };
  } },
{ id:'prism', name:'Prism', section:'Glows / Bloom / Light', isNew:true, still:2.4,
  line:'Cut glass at the edge of the lens: soft copies of the picture stand round the middle, each pulled into its colours.',
  make(px){
    const N=64, [PIC]=part('huracan',30,20,270,px), [,q]=part('huracan',30,20,270,N), C=planes(q.getImageData(0,0,N,N).data,N*N), [GHOST,g]=sheet(N), I=g.createImageData(N,N), [RIM,r]=sheet(48), J=r.createImageData(48,48), far=270/1080*N, wide=far*.3*1.25, free=.32, P=6;
    const w=[0,2,4,6,8,10,12,14,16].map(j=>{ const u=j/16; return [Math.exp(-(((u-.16)/.2)**2))+.4*Math.exp(-(((u-1)/.12)**2)),Math.exp(-(((u-.48)/.2)**2)),Math.exp(-(((u-.8)/.19)**2)),(j-8)/8]; }), sum=[0,1,2].map(c=>w.reduce((a,v)=>a+v[c],0));
    for(let y=0;y<48;y++) for(let x=0;x<48;x++) J.data[(y*48+x)*4+3]=255*.52*sm(free,free+.7,Math.hypot((x+.5)/24-1,(y+.5)/24-1)); r.putImageData(J,0,0); for(let i=0;i<N*N;i++) I.data[i*4+3]=255;
    return (c,t)=>{
      const u=mod(t,P), on=E.inOut(seg(u,.8,1.5))*(1-E.inOut(seg(u,4.9,5.5))); reset(c,px); c.drawImage(PIC,0,0,100,100); if(!(on>.002)) return;
      const turn=.35+u*.12*6.283, V=[0,1,2].map(k=>{ const a=turn+k*2.0944; return [Math.cos(a),Math.sin(a),far*(1+.16*Math.sin(k*2.1))]; });
      for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const ux=(x+.5)/N*2-1, uy=(y+.5)/N*2-1, o=(y*N+x)*4; let L0=0, L1=0, L2=0;
        for(const v of V){ const m=sm(free-.25,free+.4,ux*v[0]+uy*v[1]); if(m<=.004) continue; for(const s of w){ const d=v[2]+s[3]*wide, X=clamp(x-v[0]*d,0,N-1)+.5|0, Y=clamp(y-v[1]*d,0,N-1)+.5|0, i=Y*N+X; L0+=m*s[0]/sum[0]*C[0][i]; L1+=m*s[1]/sum[1]*C[1][i]; L2+=m*s[2]/sum[2]*C[2][i]; } }
        I.data[o]=L0*.77; I.data[o+1]=L1*.77; I.data[o+2]=L2*.77; }
      g.putImageData(I,0,0); c.globalAlpha=on; c.drawImage(RIM,0,0,100,100); c.globalCompositeOperation='screen'; c.drawImage(GHOST,0,0,100,100);
    };
  } },
{ id:'printshop', name:'Screen Print', section:'Stylise', isNew:true, still:3.4,
  line:'Three inks, one after the other: dots, a small misprint and worn colour on paper.',
  make(px){
    const N=Math.max(48,Math.round(px)), F=4.6, dot=21, miss=11, seed=5, fine=1, f=N/100/F, [PIC]=part('bay',40,60,250,px), [,q]=part('bay',40,60,250,N), C=planes(q.getImageData(0,0,N,N).data,N*N), INK=['#0b57c9','#ff4b6e','#ffd021'], an=[.26,1.31,0], PLATE=INK.map(()=>sheet(N)), P=6.4;
    function *press(){ for(let k=0;k<3;k++){ const g=PLATE[k][1], I=g.createImageData(N,N), ox=(h2(k,1,seed)-.5)*2*miss*f, oy=(h2(k,2,seed)-.5)*2*miss*f, co=Math.cos(an[k]), si=Math.sin(an[k]), w=Math.min(.5,2.42/(dot*f)), rgb=[1,3,5].map(i=>parseInt(INK[k].slice(i,i+2),16));
      for(let y=0;y<N;y++){ for(let x=0;x<N;x++){ const r=at(C[0],N,x-ox,y-oy)/255, g1=at(C[1],N,x-ox,y-oy)/255, b=at(C[2],N,x-ox,y-oy)/255, K=1-Math.max(r,g1,b), X=(x+.5)/f, Y=(y+.5)/f; let v=clamp((1-(k?k>1?b:g1:r)-K*.3)*1.12); if(k===2) v=clamp(v*1.1-K*.5);
          const d=.5+.25*(Math.cos((X*co+Y*si)/dot*6.2831853)+Math.cos((Y*co-X*si)/dot*6.2831853)); let m=Math.max(sm(1-v-w,1-v+w,d),sm(.95,.98,v))*sm(0,.03,v); if(m) m*=1-.225*mix(.3,sm(.45,.95,h2(Math.floor(X/2),Math.floor(Y/2),90+k)),fine)-.144*sm(.5,.8,vn(X/26,Y/26,50+k));
          const o=(y*N+x)*4; I.data[o]=rgb[0]; I.data[o+1]=rgb[1]; I.data[o+2]=rgb[2]; I.data[o+3]=255*m; } if((y&7)===7) yield; }
      g.putImageData(I,0,0); yield; } }
    const st=stage(press()), draw=(c,t)=>{
      st.finish(); const u=mod(t,P); reset(c,px); if(u<.9||u>=5.7){ c.drawImage(PIC,0,0,100,100); return; } c.fillStyle='#f3efe4'; c.fillRect(0,0,100,100); c.globalCompositeOperation='multiply';
      for(let k=0;k<3;k++){ const a=E.inOut(seg(u,1.1+k*.6,1.55+k*.6)); if(!(a>0)) continue; const S=PLATE[k][0]; c.drawImage(S,0,0,N*a,N,0,0,100*a,100); }
    };
    draw.step=st.step; return draw;
  } },
{ id:'waterlight', name:'Water Light', section:'Glows / Bloom / Light', isNew:true, still:2.4,
  line:'The moving net of light at the bottom of a pool.',
  make(px){
    const N=112, Q=60, [PIC]=part('dog',30,60,250,px), [,q]=part('dog',30,60,250,N), D=q.getImageData(0,0,N,N).data, [WET,g]=sheet(N), I=g.createImageData(N,N), net=3.4, thin=3.4+.42*13, li=.95, wa=.3, ink=[.824,.969,1], P=6, L=new Float32Array(Q*Q), PTS=[new Float32Array(12*12*2),new Float32Array(12*12*2)];
    for(let i=0;i<N*N;i++) I.data[i*4+3]=255;
    const cell=(p,x,y)=>{ const X=Math.floor(x), Y=Math.floor(y); let a=81, b=81; for(let j=-1;j<2;j++) for(let i=-1;i<2;i++){ const o=((Y+j+2)*12+X+i+2)*2, dx=x-p[o], dy=y-p[o+1], v=dx*dx+dy*dy; if(v<a){ b=a; a=v; } else if(v<b) b=v; } return Math.sqrt(b)-Math.sqrt(a); };
    return (c,t)=>{
      const u=mod(t,P), T=u*1.1, on=E.inOut(seg(u,.8,1.6))*(1-E.inOut(seg(u,5,5.6))); reset(c,px); c.drawImage(PIC,0,0,100,100); if(!(on>.002)) return;
      for(let n=0;n<2;n++) for(let y=0;y<12;y++) for(let x=0;x<12;x++){ const h=h2(x-2,y-2,n?11:1), e=h2(x-2,y-2,n?12:2), o=(y*12+x)*2; PTS[n][o]=x-2+.5+.42*Math.sin(T*(.7+h)+h*6.283); PTS[n][o+1]=y-2+.5+.42*Math.cos(T*(.8+e*.8)+e*6.283); }
      for(let y=0;y<Q;y++) for(let x=0;x<Q;x++){ const X=x/(Q-1)*net, Y=y/(Q-1)*net, wx=X+.32*Math.sin(Y*1.7+T*.6)+.44*(vn(X*1.3,Y*1.3+T*.2,5)-.5), wy=Y*1.25+.32*Math.cos(X*1.5-T*.5), a=Math.exp(-cell(PTS[0],wx,wy)*thin), b=Math.exp(-cell(PTS[1],wx*1.63+1.1,wy*1.63+.7+T*.1)*thin*.8); L[y*Q+x]=a*a*.62+b*b*.34+a*b*1.1; }
      const z=(Q-1)/(N-1);
      for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const o=(y*N+x)*4, v=at(L,Q,x*z,y*z)*li, k=.78+v*1.35, l=(.3*D[o]+.59*D[o+1]+.11*D[o+2])*.588, e=v*26; I.data[o]=mix(D[o],l*.55+D[o]*.25,wa)*mix(k,k*ink[0],.8)+e*ink[0]; I.data[o+1]=mix(D[o+1],l*.5+D[o+1]*.62,wa)*mix(k,k*ink[1],.8)+e*ink[1]; I.data[o+2]=mix(D[o+2],l*.5+D[o+2]*.8,wa)*mix(k,k,.8)+e; }
      g.putImageData(I,0,0); c.globalAlpha=on; c.drawImage(WET,0,0,100,100);
    };
  } });
})();
