/* Background: grain-like lines drifting along a slow flow field. Moving the pointer bends them, a press sends a ripple. */
(()=>{
  const c=document.getElementById("flow"); if(!c) return;
  const g=c.getContext("2d"), still=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W=0,H=0,dp=1,ps=[],t=0,mx=-1e4,my=-1e4,ripples=[],run=true;
  const N=()=>Math.round(Math.min(1100,W*H/(dp*dp)/1400));
  const spawn=p=>{p.x=Math.random()*W;p.y=Math.random()*H;p.life=200+Math.random()*400;p.hot=Math.random()<.04;return p;};
  function size(){dp=Math.min(1.5,devicePixelRatio||1);W=c.width=innerWidth*dp;H=c.height=innerHeight*dp;ps=Array.from({length:N()},()=>spawn({}));g.clearRect(0,0,W,H);if(still)for(let i=0;i<260;i++)step();}
  const ang=(x,y)=>{const s=.0016/dp;return Math.sin(x*s+t*.0006)*1.6+Math.cos(y*s*1.3-t*.0004)*1.4+Math.sin((x+y)*s*.5+t*.0003)*.9;};
  function step(){
    t++;
    g.globalCompositeOperation="destination-out";g.fillStyle="rgba(0,0,0,.035)";g.fillRect(0,0,W,H);
    g.globalCompositeOperation="source-over";g.lineWidth=1*dp;
    for(const p of ps){
      let a=ang(p.x,p.y),vx=Math.cos(a)*.9*dp,vy=Math.sin(a)*.9*dp;
      const dx=p.x-mx,dy=p.y-my,d2=dx*dx+dy*dy,R=160*dp;
      if(d2<R*R){const k=1-Math.sqrt(d2)/R;vx+=(-dy/Math.sqrt(d2+1))*k*2.4*dp+dx/Math.sqrt(d2+1)*k*.8*dp;vy+=(dx/Math.sqrt(d2+1))*k*2.4*dp+dy/Math.sqrt(d2+1)*k*.8*dp;}
      for(const r of ripples){const ex=p.x-r.x,ey=p.y-r.y,d=Math.hypot(ex,ey),w=Math.abs(d-r.r);if(w<40*dp){const k=(1-w/(40*dp))*r.s;vx+=ex/(d+1)*k*3*dp;vy+=ey/(d+1)*k*3*dp;}}
      const ox=p.x,oy=p.y;p.x+=vx;p.y+=vy;p.life--;
      g.strokeStyle=p.hot?"rgba(226,98,43,.55)":"rgba(26,23,20,.2)";
      g.beginPath();g.moveTo(ox,oy);g.lineTo(p.x,p.y);g.stroke();
      if(p.life<0||p.x<-10||p.y<-10||p.x>W+10||p.y>H+10)spawn(p);
    }
    for(const r of ripples){r.r+=6*dp;r.s*=.975;} ripples=ripples.filter(r=>r.s>.05);
  }
  function loop(){if(run&&!still)step();requestAnimationFrame(loop);}
  addEventListener("resize",size);
  addEventListener("pointermove",e=>{mx=e.clientX*dp;my=e.clientY*dp;},{passive:true});
  addEventListener("pointerleave",()=>{mx=my=-1e4;});
  addEventListener("pointerdown",e=>{ripples.push({x:e.clientX*dp,y:e.clientY*dp,r:0,s:1});if(ripples.length>6)ripples.shift();},{passive:true});
  document.addEventListener("visibilitychange",()=>{run=!document.hidden;});
  size();loop();
})();
