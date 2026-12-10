/* Background: long flowing lines, like grain in a board. They stay still and only lean
   gently away from the pointer, settling back when it leaves. */
(()=>{
  const c=document.getElementById("flow"); if(!c) return;
  const g=c.getContext("2d"), still=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W=0,H=0,dp=1,lines=[],mx=-1e4,my=-1e4,ex=-1e4,ey=-1e4,dirty=true,amt=0,tgt=0;
  const ang=(x,y)=>{const s=.0011/dp;return Math.sin(x*s)*1.1+Math.cos(y*s*1.4)*0.9+Math.sin((x-y)*s*.6)*.7;};
  function build(){
    dp=Math.min(1.5,devicePixelRatio||1);W=c.width=innerWidth*dp;H=c.height=innerHeight*dp;lines=[];
    const gap=26*dp;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let y=-gap;y<H+gap;y+=gap)for(let x=-gap;x<W+gap;x+=gap*2.2){
      if(rnd()<.45) continue;
      let px=x+rnd()*gap,py=y+rnd()*gap;const pts=[];
      for(let i=0;i<70;i++){pts.push(px,py);const a=ang(px,py);px+=Math.cos(a)*6*dp;py+=Math.sin(a)*6*dp;}
      lines.push({pts,hot:rnd()<.035});
    }
    dirty=true;
  }
  function draw(){
    g.clearRect(0,0,W,H);g.lineWidth=dp;const R=200*dp,R2=R*R,push=22*dp*amt;
    for(const l of lines){
      g.strokeStyle=l.hot?"rgba(226,98,43,.35)":"rgba(26,23,20,.09)";g.beginPath();
      const p=l.pts;
      for(let i=0;i<p.length;i+=2){let x=p[i],y=p[i+1];
        if(push>0){const dx=x-ex,dy=y-ey,d2=dx*dx+dy*dy;if(d2<R2){const d=Math.sqrt(d2)+1,k=(1-d/R);const f=k*k*push;x+=dx/d*f;y+=dy/d*f;}}
        i?g.lineTo(x,y):g.moveTo(x,y);}
      g.stroke();
    }
  }
  function loop(){
    ex+=(mx-ex)*.12;ey+=(my-ey)*.12;amt+=(tgt-amt)*.08;
    const moving=Math.abs(mx-ex)+Math.abs(my-ey)>.5||Math.abs(tgt-amt)>.005;
    if(dirty||moving){draw();dirty=false;}
    requestAnimationFrame(loop);
  }
  addEventListener("resize",build);
  if(!still){
    addEventListener("pointermove",e=>{mx=e.clientX*dp;my=e.clientY*dp;if(ex<-1e3){ex=mx;ey=my;}tgt=1;},{passive:true});
    document.addEventListener("pointerleave",()=>{tgt=0;});
    addEventListener("blur",()=>{tgt=0;});
  }
  build();draw();loop();
})();
