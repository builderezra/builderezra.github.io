(function(){ 'use strict';
const {clamp,seg}=window.FXK;
const VERM='#ff4b54', INK='#16130f';
const SANS=s=>'800 '+s+'px "Helvetica Neue",Helvetica,Arial,"Segoe UI",system-ui,sans-serif';
const MONO=s=>'bold '+s+'px "Courier Prime","Courier New",monospace';
const mod=(t,P)=>((t%P)+P)%P;
function wheelsAt(value,count){
  let pos=Math.abs(value); const whole=Math.round(pos); if(Math.abs(pos-whole)<1e-3) pos=whole;
  const out=[]; let started=false;
  for(let j=0;j<count;j++){
    const k=count-1-j, P=Math.pow(10,k), q=Math.floor(pos/P), digit=q%10, r=pos-q*P, turn=r>P-1?Math.min(1,r-(P-1)):0;
    if(!started&&k>0&&digit===0){ if(turn===0) continue; out.push({digit:0,next:1,roll:turn,blank:true}); started=true; }
    else { started=true; out.push({digit,next:(digit+1)%10,roll:turn}); }
  }
  return out;
}

window.FX_TILES=window.FX_TILES||[];
window.FX_TILES.push(
{ id:'counter', name:'Number Roll', section:'Text', isNew:true, redrawn:true, still:1.94,
  line:'Style Rolling digits, From 0 To 10, Ease Out: each digit rolls up into place like a counter wheel, and as the 9 turns to 0 a new wheel rolls the 1 in.',
  make(px){
    const P=4.6, T0=.45, SPAN=2.4, HOLD=4.2, FPS=30, TO=10, COLS=2, XR=96;
    const m=document.createElement('canvas').getContext('2d'); m.font=SANS(100);
    const a=m.measureText('0').width/100;
    const FS=clamp(92/(COLS*a),50,74), A=a*FS, WIN=FS, YY=91.5-WIN/2;
    return (c,t)=>{
      const u=Math.floor(mod(t,P)*FPS+1e-6)/FPS;
      c.setTransform(px/100,0,0,px/100,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over';
      c.fillStyle=VERM; c.fillRect(0,0,100,100);
      const p=u>=HOLD?0:seg(u,T0,T0+SPAN), v=TO*(1-Math.pow(1-p,3));
      const W=wheelsAt(v,COLS), n=W.length;
      c.font=SANS(FS); c.fillStyle=INK; c.textAlign='left'; c.textBaseline='middle';
      for(let i=0;i<n;i++){
        const w=W[i], x=XR-(n-i)*A;
        if(!(w.roll>0)){ c.fillText(String(w.digit),x,YY); continue; }
        c.save(); c.beginPath(); c.rect(x,YY-WIN/2,A,WIN); c.clip();
        if(!w.blank) c.fillText(String(w.digit),x,YY-w.roll*WIN);
        c.fillText(String(w.next),x,YY+(1-w.roll)*WIN);
        c.restore();
      }
      c.font=MONO(4.6); c.fillStyle=INK; c.textBaseline='alphabetic'; c.textAlign='left';
      c.fillText('ROLLING DIGITS',5,10.5);
    };
  } }

);
})();
