(function(){ 'use strict';
const {clamp,seg,E,photo}=window.FXK;
const mod=(t,P)=>((t%P)+P)%P;
const TWO=[
'213.5 178.8 220.5 179 222.8 180.2 224 182.5 225.5 188.8 225 194 223.8 197.2 224 200 227.2 202 232.5 201.2 236.8 203.2 248.2 224.8 249.2 229.2 251 232.8 251 235.8 249.2 241 250.2 244.8 252 247 254 252.5 254 260.8 255.8 263.5 256 268 254.5 272.2 250.5 274.8 249.8 278 247.2 280.2 245.2 290 245.2 292.8 246.2 294.2 246.2 295.8 244.5 302 241.5 305.2 238.5 305.2 237 307.5 234.2 308 233 305.8 231.8 305.2 228.2 308.2 227.2 310 227.2 312.8 225.2 313.8 224 316.5 223.8 325.8 193.8 326 189.2 325.2 189.8 324.5 188.8 311.8 189.2 305.2 187.8 303.5 187.8 301.8 190.8 292.8 188.2 290.8 188 288.8 189.2 277.2 191 273 190 268.8 191.2 264.5 190.2 262 188.8 251.8 188.8 246.2 190 227.8 192 217.8 192 213 195 205.2 198.5 202 205.8 197.8 209.2 184.2 211.8 180 213.5 179',
'234.5 286 236 286.5 237 288 236.5 290.8 237 294 235 296.2 235.5 299.8 234.2 303.2 232.5 303.5 230.8 302.5 230.8 301.5 232.8 300.5 233.2 298.8 233 297.8 231.2 296.8 232.2 293.5 232.2 288.5 233.2 286.5 234.5 286.2'];
window.FX_TILES.push(
{ id:'cutout', name:'Cut out', section:'Keying', isNew:true, still:2.4,
  line:'Keeps the people in the picture and takes out what is round them.',
  make(px){
    const N=Math.max(1,Math.round(px)), X0=157, Y0=153, S=131, k=N/S, im=photo('pair');
    const sheet=()=>{ const C=document.createElement('canvas'); C.width=C.height=N; return [C,C.getContext('2d')]; };
    const [WHOLE,w]=sheet(), [CUT,c]=sheet(), [MAN,m]=sheet();
    const put=x=>{ if(im){ const q=im.naturalWidth/320; x.drawImage(im,X0*q,Y0*q,S*q,S*q,0,0,N,N); } else { x.fillStyle='#8b96a8'; x.fillRect(0,0,N,N); } };
    put(w);
    const way=()=>{ m.beginPath(); for(const s of TWO){ const a=s.split(' '); for(let i=0;i<a.length;i+=2){ const x=(a[i]-X0)*k, y=(a[i+1]-Y0)*k; if(i) m.lineTo(x,y); else m.moveTo(x,y); } m.closePath(); } };
    way(); m.fillStyle='#000'; m.fill('evenodd'); m.globalCompositeOperation='source-in'; put(m);
    m.globalCompositeOperation='source-atop'; m.strokeStyle='#211816'; m.lineWidth=2.2*k; m.lineJoin='round'; way(); m.stroke();
    const q=N/9; for(let y=0;y<9;y++) for(let x=0;x<9;x++){ c.fillStyle=(x+y)%2?'#c9c2b1':'#e7e2d5'; c.fillRect(Math.round(x*q),Math.round(y*q),Math.ceil(q),Math.ceil(q)); }
    c.drawImage(MAN,0,0);
    const P=4.6, at=t=>{ const u=mod(t,P); return u<3.7 ? 100*E.inOut(seg(u,.9,1.6)) : 100*(1-E.inOut(seg(u,3.7,4.2))); };
    return (g,t)=>{
      const X=clamp(at(t),0,100); g.setTransform(px/100,0,0,px/100,0,0); g.globalAlpha=1; g.globalCompositeOperation='source-over';
      g.drawImage(WHOLE,0,0,100,100);
      if(X>.05){ g.save(); g.beginPath(); g.rect(0,0,X,100); g.clip(); g.drawImage(CUT,0,0,100,100); g.restore(); }
      if(X>.05&&X<99.95){ g.fillStyle='#ff4b54'; g.fillRect(X-.7,0,1.4,100); }
    };
  } }
);
})();
