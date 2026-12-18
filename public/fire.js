(function(){
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;

  // Embers rising from the hearth below the cave drawing.
  const wall=document.querySelector('.wall');
  if(wall&&!still){
    const c=document.createElement('canvas');c.className='embers';c.setAttribute('aria-hidden','true');wall.prepend(c);
    const x=c.getContext('2d');let w=0,h=0,on=false;
    const size=()=>{w=c.width=wall.clientWidth;h=c.height=wall.clientHeight};
    const spawn=p=>Object.assign(p,{x:w*(.5+(Math.random()-.5)*.35),y:h*.8+Math.random()*40,v:.35+Math.random()*.9,r:.8+Math.random()*1.8,l:0,m:180+Math.random()*260,s:Math.random()*6.28});
    size();addEventListener('resize',size);
    const ps=Array.from({length:40},()=>{const p=spawn({});p.l=Math.random()*p.m;p.y-=p.l*p.v;return p});
    const frame=()=>{if(!on)return;x.clearRect(0,0,w,h);x.shadowColor='rgba(224,137,59,.9)';x.shadowBlur=8;
      for(const p of ps){p.l++;p.y-=p.v;p.x+=Math.sin(p.s+p.l/30)*.35;const a=Math.max(0,1-p.l/p.m);
        x.beginPath();x.arc(p.x,p.y,p.r,0,6.28);x.fillStyle=`rgba(224,${137+40*a|0},59,${a*.9})`;x.fill();if(p.l>p.m)spawn(p)}
      requestAnimationFrame(frame)};
    new IntersectionObserver(([e])=>{const was=on;on=e.isIntersecting;if(on&&!was)frame()}).observe(wall);
  }

  // A deal you say yes to catches fire.
  const deal=document.querySelector('.deal');
  if(!deal)return;
  const sync=()=>deal.classList.toggle('lit',!!deal.querySelector('.yn [data-v=y][aria-pressed=true]'));
  new MutationObserver(sync).observe(deal,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed']});
  if(still)return;
  const c=document.createElement('canvas');c.className='sparks';c.setAttribute('aria-hidden','true');deal.appendChild(c);
  const x=c.getContext('2d');let ps=[];
  const frame=()=>{x.clearRect(0,0,c.width,c.height);ps=ps.filter(p=>p.l<p.m);x.shadowColor='rgba(224,137,59,.9)';x.shadowBlur=10;
    for(const p of ps){p.l++;p.x+=p.vx;p.y+=p.vy;p.vy+=.04;p.vx*=.98;const a=1-p.l/p.m;
      x.beginPath();x.arc(p.x,p.y,p.r,0,6.28);x.fillStyle=`rgba(224,${137+40*a|0},59,${a})`;x.fill()}
    if(ps.length)requestAnimationFrame(frame)};
  deal.addEventListener('click',e=>{
    const b=e.target.closest('.yn [data-v=y]');if(!b)return;
    c.width=deal.clientWidth+120;c.height=deal.clientHeight+160;
    const r=b.getBoundingClientRect(),d=deal.getBoundingClientRect(),bx=r.left-d.left+r.width/2+60,by=r.top-d.top+80;
    const idle=!ps.length;
    for(let i=0;i<46;i++){const a=-Math.PI/2+(Math.random()-.5)*2.2,v=1.5+Math.random()*4.5;ps.push({x:bx,y:by,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:0,m:50+Math.random()*60,r:.8+Math.random()*2})}
    if(idle)frame();
  });
})();
