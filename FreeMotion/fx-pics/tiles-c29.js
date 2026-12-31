(function(){ 'use strict';
const {TAU}=window.FXK;
const PAPER='#e7e2d5', INK='#16130f', RED='#ff4b54';
const LEN=[.62,.8,1,1.35,1.9], SHARE=[.14,.17,.2,.23,.26], AMOUNT=2.5, SIZE=14.8;
function dice(no){ let a=Math.imul(no+1,0x9E3779B1)^0x85EBCA77; return ()=>{ a=(a+0x6D2B79F5)|0; let h=Math.imul(a^(a>>>15),a|1); h=(h+Math.imul(h^(h>>>7),h|61))^h; return ((h^(h>>>14))>>>0)/4294967296; }; }
function bend(no){
  const d=dice(no), w=[];
  for(let half=0;half<2;half++){ const r=Math.floor(d()*5); for(let j=0;j<5;j++){ const a=Math.PI*((j*2+r)%5+d())/5, k=TAU/(LEN[j]*SIZE); w.push([k*Math.cos(a),k*Math.sin(a),TAU*d()]); } }
  const sum=(h,x,y)=>{ let s=0; for(let j=0;j<5;j++){ const q=w[h+j]; s+=SHARE[j]*Math.sin(q[0]*x+q[1]*y+q[2]); } return s*AMOUNT; };
  return (x,y)=>[x+sum(0,x,y),y+sum(5,x,y)];
}
const curve=(p,q,r,s,n)=>{ const o=[]; for(let i=0;i<=n;i++){ const u=i/n, v=1-u; o.push([v*v*v*p[0]+3*v*v*u*q[0]+3*v*u*u*r[0]+u*u*u*s[0],v*v*v*p[1]+3*v*v*u*q[1]+3*v*u*u*r[1]+u*u*u*s[1]]); } return o; };
const ring=(x,y,r,n)=>{ const o=[]; for(let i=0;i<=n;i++){ const a=TAU*i/n; o.push([x+r*Math.cos(a),y+r*Math.sin(a)]); } return o; };
const A=[7,61], B=[89,53];
const upper=(s,n)=>curve(A,[25,14+74*s],[64,8+75*s],B,n), lower=n=>curve(B,[70,83],[31,90],A,n);

window.FX_TILES.push(
{ id:'cartoonwobble', name:'Cartoon Wobble', section:'Warping', isNew:true, still:.3,
  line:'Every line is drawn anew eight times a second, never twice the same, as in a hand-drawn film.',
  make(px){
    return (c,t)=>{
      const T=((t%3)+3)%3, no=Math.floor(T*8+1e-6), at=bend(no), shut=no===20?1:no===19||no===21?.45:0, look=no<8?0:no<14?11:no<19?-9:0;
      const path=(pts,shutIt)=>{ c.beginPath(); pts.forEach((q,i)=>{ const v=at(q[0],q[1]); i?c.lineTo(v[0],v[1]):c.moveTo(v[0],v[1]); }); if(shutIt) c.closePath(); };
      const line=(pts,w)=>{ path(pts); c.lineWidth=w; c.strokeStyle=INK; c.stroke(); };
      c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.lineCap=c.lineJoin='round';
      c.fillStyle=RED; c.fillRect(0,0,100,100);
      const up=upper(shut,60), low=lower(60);
      if(shut<1){ c.save(); path(up.concat(low),true); c.fillStyle=PAPER; c.fill(); c.clip();
      path(ring(48+look,51,17.5,64),true); c.fillStyle=INK; c.fill();
      path(ring(42+look,45,4.6,24),true); c.fillStyle=PAPER; c.fill();
      c.restore(); line(low,3.4); }
      line(up,6);
      for(let i=0;i<5;i++){ const k=25+i*7, p=up[k], q=up[k+1], l=Math.hypot(q[0]-p[0],q[1]-p[1])||1, nx=(q[1]-p[1])/l, ny=-(q[0]-p[0])/l, f=shut>.9?-1:1, e=9+i*.7; line(curve(p,[p[0]+nx*e*.4*f,p[1]+ny*e*.4*f],[p[0]+(nx*.8+.25)*e*f,p[1]+ny*e*.8*f],[p[0]+(nx+.45)*e*(f<0?.6:1),p[1]+ny*e*f],8),3.2); }
    };
  } }
);
})();
