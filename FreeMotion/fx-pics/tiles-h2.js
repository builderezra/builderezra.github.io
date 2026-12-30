(function(){ 'use strict';
const {E,seg,photo}=window.FXK;
const mod=(t,P)=>((t%P)+P)%P;
const sheet=(N,read)=>{ const C=document.createElement('canvas'); C.width=C.height=N; return [C,C.getContext('2d',read?{willReadFrequently:true}:undefined)]; };
function cover(key,N,read){ const [C,x]=sheet(N,read); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; const im=photo(key);
  if(im){ const s=Math.max(N/im.naturalWidth,N/im.naturalHeight), w=im.naturalWidth*s, h=im.naturalHeight*s; x.drawImage(im,(N-w)/2,(N-h)/2,w,h); }
  return [C,x]; }
const SET={ sweep:1, grain:12, travel:500, edge:.3, dir:200, mid:.4 };

window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'dispersion', name:'Dispersion', section:'Opacity / Visibility', isNew:true, redrawn:true, still:2.5,
  line:'Sweep From left: as Progress runs 0 to 1, a ragged front crosses the layer and its pieces stream off behind it and fade, leaving the layer below (Grain 12 px, Travel 500 px, Edge 0.3, Direction 200°, Embers 0).',
  make(px){
    const S=Math.min(px,300), N=S*S, K=S/1080;
    const scale=Math.max(2,SET.grain*K), dist=Math.max(0,SET.travel*K), soft=Math.max(.05,SET.edge), ang=SET.dir*Math.PI/180, ux=Math.cos(ang), uy=Math.sin(ang);
    const [,sx]=cover('figures',S,true), src=sx.getImageData(0,0,S,S).data;
    const [BG]=cover('shore',Math.min(px,600));
    const inv=1/scale, gw=Math.ceil(S*inv)+2;
    const cellN=(cx,cy)=>{ let h=((cy*gw+cx)*374761393)|0; h=(h^(h>>13))*1274126177; h=(h^(h>>16)); return (h&0xffff)/65536; };
    const NZ=new Float32Array(N);
    for(let y=0,p=0;y<S;y++){ const fy=y*inv, y0=fy|0, ty=fy-y0, sy2=ty*ty*(3-2*ty);
      for(let x=0;x<S;x++,p++){ const fx=x*inv, x0=fx|0, tx=fx-x0, sx2=tx*tx*(3-2*tx);
        const n00=cellN(x0,y0), n10=cellN(x0+1,y0), n01=cellN(x0,y0+1), n11=cellN(x0+1,y0+1);
        const n0=(n00+(n10-n00)*sx2)+((n01+(n11-n01)*sx2)-(n00+(n10-n00)*sx2))*sy2;
        NZ[p]=SET.sweep?n0*.35+(x/S)*.65:n0; } }
    const frame=pr=>{
      const [C,x]=sheet(S), im=x.createImageData(S,S), d=im.data; d.set(src);
      if(pr>0){ const front=pr*(1+soft);
        for(let y=0,p=0;y<S;y++) for(let xx=0;xx<S;xx++,p++){
          const e=(front-NZ[p])/soft; if(e<=0) continue;
          const i=p<<2; if(e>=1){ d[i+3]=0; continue; }
          const off=e*e*dist; let ax=Math.round(xx-ux*off), ay=Math.round(y-uy*off);
          if(ax<0) ax=0; else if(ax>=S) ax=S-1;
          if(ay<0) ay=0; else if(ay>=S) ay=S-1;
          const si=(ay*S+ax)<<2;
          d[i]=src[si]; d[i+1]=src[si+1]; d[i+2]=src[si+2]; d[i+3]=src[si+3]*(1-e);
        } }
      x.putImageData(im,0,0); return C; };
    const P=5, FPS=12, M=SET.mid;
    const progAt=q=>q<.7?0:q<1.9?M*E.inOut(seg(q,.7,1.9)):q<3.1?M:q<4.1?M+(1-M)*E.inOut(seg(q,3.1,4.1)):q<4.8?1:0;
    const frames=new Map();
    for(let i=0;i<P*FPS;i++){ const pr=progAt(i/FPS), k=pr.toFixed(4); if(pr<1&&!frames.has(k)) frames.set(k,frame(pr)); }
    return (c,t)=>{
      c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high';
      const pr=progAt(Math.floor(mod(t,P)*FPS)/FPS);
      c.drawImage(BG,0,0,100,100);
      const f=frames.get(pr.toFixed(4)); if(f) c.drawImage(f,0,0,100,100);
    };
  } }
);
})();
