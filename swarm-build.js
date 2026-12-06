(() => {
  'use strict';
  const root = document.querySelector('#app');
  if (!root || !window.CanvasRenderingContext2D || !window.IntersectionObserver) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 700px), (pointer: coarse)');
  const palette = ['#76baff','#f8a6c8','#f8d76c','#68e8c1','#bba8ff','#ffad75'];
  const store = {get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch{}}};
  const hero = root.querySelector('.hero');
  if (hero) {
    const art = document.createElement('div');
    art.className = 'swarm-art';
    art.setAttribute('aria-hidden','true');
    art.innerHTML = '<svg viewBox="0 0 360 360" fill="none"><defs><radialGradient id="swGlow"><stop stop-color="#b5ec7b" stop-opacity=".19"/><stop offset="1" stop-color="#b5ec7b" stop-opacity="0"/></radialGradient></defs><circle cx="180" cy="180" r="175" fill="url(#swGlow)"/><g stroke="#bce88c" stroke-opacity=".22"><circle cx="180" cy="180" r="132" stroke-dasharray="2 7"/><circle cx="180" cy="180" r="103"/><path d="M22 180H338M180 22V338"/></g><g stroke="#c9ed83" stroke-width="1.5"><path d="M180 69 276 125 276 235 180 291 84 235 84 125Z" opacity=".8"/><path d="M180 69V180L276 235M84 125 180 180 276 125M84 235 180 180V291" opacity=".45"/><path d="M180 111 240 145 240 215 180 249 120 215 120 145Z" fill="#c9ed83" fill-opacity=".08"/></g><g fill="#c9ed83"><circle cx="180" cy="69" r="4"/><circle cx="276" cy="125" r="4"/><circle cx="276" cy="235" r="4"/><circle cx="180" cy="291" r="4"/><circle cx="84" cy="235" r="4"/><circle cx="84" cy="125" r="4"/><circle cx="180" cy="180" r="8"/></g><g font-family="monospace" font-size="9" fill="#a5ad9b"><text x="12" y="18">SYSTEM / 01</text><text x="245" y="349">HUMAN IN LOOP</text></g></svg>';
    hero.append(art);
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'swarm-canvas'; canvas.setAttribute('aria-hidden','true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {canvas.remove();return;}
  const dock = document.createElement('aside');
  dock.className = 'swarm-dock'; dock.setAttribute('aria-label','Website construction animation');
  dock.innerHTML = '<button type="button" class="swarm-toggle" aria-expanded="false"><span class="swarm-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Build mode</span></button><div class="swarm-controls" hidden><span class="swarm-demo-label">SIMULATION</span><span class="swarm-count"></span><span class="swarm-track" aria-hidden="true"><i></i></span><button type="button" data-action="replay" aria-label="Replay construction">Replay</button><button type="button" data-action="speed" aria-label="Change animation speed">1×</button><button type="button" data-action="close" aria-label="Stop and close construction animation">×</button></div>';
  document.body.append(dock);
  const toggle = dock.querySelector('.swarm-toggle'), controls = dock.querySelector('.swarm-controls');
  const count = dock.querySelector('.swarm-count'), progress = dock.querySelector('.swarm-track i');
  let groups = [...root.querySelectorAll('.topbar, main > .hero, main > .page-head, main > .section, .footer')];
  let targets = [], active = [], agents = [], observer, raf = 0, last = 0, enabled = false, speed = 1, total = 0, completed = 0, width = 0, height = 0, idle = 0;
  let previousScroll = scrollY;
  const selected = new Set(), revealed = new Set();
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const ease = t => t*t*(3-2*t);
  function resize(){
    width = innerWidth; height = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1,2);
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  resize(); addEventListener('resize',resize,{passive:true});
  const selector = '.brand,.nav-link,.nav-cta,.mobile-toggle,.eyebrow,h1,h2,h3,p,.hero-actions .btn,.microline span,.card,.terminal,.work,.step,.event,.empty,.swarm-art,.footlinks a,.bottom';
  function scan(){
    targets = groups.map(group => {
      const nodes = [...group.querySelectorAll(selector)].filter(el => {
        if (el.closest('.swarm-art') && !el.matches('.swarm-art')) return false;
        const parent = el.parentElement.closest('.card,.work,.terminal,.step,.event,.empty');
        return !parent || !group.contains(parent);
      });
      return {group,nodes:nodes.filter(el=>el.getClientRects().length && el.getBoundingClientRect().width>0)};
    });
    total = targets.reduce((n,g)=>n+g.nodes.length,0);
  }
  function status(){
    count.textContent = (active.length ? agents.length+' agents · ' : '')+completed+' / '+total+' layers';
    progress.style.width = (total?completed/total*100:100)+'%';
  }
  function reset(){
    for(const el of selected){el.classList.remove('swarm-draft');el.style.removeProperty('--swarm-reveal');}
    selected.clear(); active=[]; agents=[]; revealed.clear(); completed=0; idle=0;
    ctx.clearRect(0,0,width,height);
  }
  function stop(){
    enabled=false; observer?.disconnect(); cancelAnimationFrame(raf);raf=0;reset();
    controls.hidden=true; toggle.setAttribute('aria-expanded','false');
    dock.classList.remove('is-running'); store.set('dbx-swarm-off','1');
  }
  function complete(item){
    item.el.classList.remove('swarm-draft'); item.el.style.removeProperty('--swarm-reveal'); selected.delete(item.el);
    if(!revealed.has(item.el)){revealed.add(item.el);completed++;}
  }
  function queue(group){
    if (!enabled) return;
    const data=targets.find(x=>x.group===group);
    if(!data)return;
    for(const el of data.nodes){
      if(revealed.has(el)||selected.has(el))continue;
      const r=el.getBoundingClientRect();
      if(r.bottom<70 || r.top>height+60 || r.width<2 || r.height<2)continue;
      selected.add(el);el.classList.add('swarm-draft');
      el.style.removeProperty('--swarm-reveal');
      const n=active.length;
      active.push({el,t:-Math.floor(n/(mobile.matches?3:5))*.22,duration:.72+Math.random()*.42,seed:Math.random(),kind:el.matches('h1,h2,h3,p,.eyebrow')?'text':'shape'});
    }
    if(!raf && active.length){dock.classList.add('is-running');last=0;raf=requestAnimationFrame(frame);}
  }
  function scanVisible(){if(enabled)for(const {group} of targets){const r=group.getBoundingClientRect();if(r.bottom>0&&r.top<height)queue(group);}}
  function start(manual=false){
    if(motion.matches && !manual)return;
    if(enabled){observer?.disconnect();cancelAnimationFrame(raf);raf=0;}
    reset(); scan(); enabled=true; controls.hidden=false;toggle.setAttribute('aria-expanded','true');dock.classList.add('is-running');
    if(manual)store.set('dbx-swarm-off','0');
    agents=Array.from({length:mobile.matches?10:28},(_,i)=>({x:width*(.12+Math.random()*.76),y:height*(.18+Math.random()*.65),color:palette[i%palette.length],trail:[],phase:Math.random()*6.28,task:null}));
    observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)queue(entry.target);},{rootMargin:'0px',threshold:0});
    for(const {group} of targets)observer.observe(group);
    scanVisible();status();
  }
  function line(x1,y1,x2,y2,c){ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
  function outline(item,r,t){
    const x=r.left,y=r.top,w=r.width,h=r.height, p=ease(clamp(t,0,1));
    ctx.save();ctx.globalAlpha=.85*Math.sin(Math.PI*clamp(t+.08,0,1))+.12;
    ctx.lineWidth=1;ctx.strokeStyle='#4b9bff';ctx.fillStyle='rgba(64,148,255,.07)';
    if(item.kind==='shape'){ctx.fillRect(x,y,w,h*p);ctx.strokeRect(x,y,w,h*p);}
    else {ctx.fillRect(x,y,w*p,h);ctx.strokeRect(x,y,w*p,h);}
    ctx.strokeStyle='#58a5ff';ctx.strokeRect(x,y,w,h);
    for(const [a,b] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]){ctx.fillStyle='#e2f0ff';ctx.fillRect(a-2,b-2,4,4);}
    if(item.seed>.55){ctx.setLineDash([3,5]);line(x,0,x,height,'#478dff70');line(0,y,width,y,'#478dff60');ctx.setLineDash([]);}
    if(!mobile.matches){const label=Math.round(w)+' × '+Math.round(h);ctx.font='9px monospace';const lw=ctx.measureText(label).width+8;const lx=clamp(x+(w-lw)/2,0,width-lw),ly=clamp(y+h+3,0,height-14);ctx.fillStyle='#297ee9';ctx.fillRect(lx,ly,lw,13);ctx.fillStyle='#fff';ctx.fillText(label,lx+4,ly+9);}
    ctx.restore();
  }
  function pointer(a){
    ctx.save();ctx.strokeStyle=a.color;ctx.lineWidth=1.5;
    for(let i=1;i<a.trail.length;i++){ctx.globalAlpha=.18*i/a.trail.length;line(a.trail[i-1][0],a.trail[i-1][1],a.trail[i][0],a.trail[i][1],a.color);}
    ctx.globalAlpha=1;ctx.translate(a.x,a.y);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1,14);ctx.lineTo(5,10);ctx.lineTo(9,16);ctx.lineTo(12,14);ctx.lineTo(8,8);ctx.lineTo(14,8);ctx.closePath();ctx.fillStyle=a.color;ctx.strokeStyle='#101216';ctx.fill();ctx.stroke();ctx.restore();
  }
  function frame(now){
    if(!enabled){raf=0;return;}
    const dt=last?Math.min((now-last)/1000,.05)*speed:0;last=now;
    ctx.clearRect(0,0,width,height);
    const working=[];
    for(const item of active){
      const r=item.el.getBoundingClientRect();
      if(r.bottom<0||r.top>height){complete(item);continue;}
      item.t+=dt;
      if(item.t>=item.duration){complete(item);continue;}
      if(item.t>=0){
        const p=clamp(item.t/item.duration,0,1);
        item.el.style.removeProperty('--swarm-reveal');
        item.el.style.setProperty('--swarm-reveal',String(.18+.82*ease(p)));
        outline(item,r,p);working.push({item,r,p});
      }
    }
    active=active.filter(i=>selected.has(i.el));
    if(working.length){
      idle=0;
      const num=Math.min(agents.length,Math.max(4,working.length*(mobile.matches?2:5)));
      agents.slice(0,num).forEach((a,i)=>{
        const job=working[i%working.length], r=job.r, p=job.p;
        const corner=i%4, x=clamp(r.left+(corner%2?r.width:0),4,width-17), y=clamp(r.top+(corner>1?r.height:0),4,height-22);
        const drift=(1-p)*24+3;
        const tx=x+Math.sin(now*.004+a.phase)*drift,ty=y+Math.cos(now*.003+a.phase)*drift;
        const k=1-Math.exp(-dt*9);a.x+=(tx-a.x)*k;a.y+=(ty-a.y)*k;
        a.trail.push([a.x,a.y]);if(a.trail.length>5)a.trail.shift();pointer(a);
      });
    }else idle+=dt;
    status();
    if(active.length||idle<.18){raf=requestAnimationFrame(frame);}else{ctx.clearRect(0,0,width,height);raf=0;last=0;dock.classList.remove('is-running');}
  }
  // Never hide the final site or intercept a real click. Focus and interaction
  // immediately settle the affected element, and user scrolling stays native.
  root.addEventListener('pointerdown',e=>{for(const item of active)if(item.el.contains(e.target))complete(item);},{capture:true,passive:true});
  root.addEventListener('focusin',e=>{for(const item of active)if(item.el.contains(e.target))complete(item);});
  addEventListener('scroll',()=>{if(Math.abs(scrollY-previousScroll)>20){previousScroll=scrollY;scanVisible();}},{passive:true});
  toggle.addEventListener('click',()=>enabled?stop():start(true));
  dock.addEventListener('click',e=>{const action=e.target.closest('button')?.dataset.action;if(action==='close')stop();if(action==='replay'){scrollTo({top:0,behavior:'instant'});start(true);}if(action==='speed'){speed=speed===1?2:speed===2?.5:1;e.target.textContent=speed+'×';}});
  motion.addEventListener('change',e=>{if(e.matches)stop();});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&enabled)stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&enabled){for(const item of active)complete(item);active=[];ctx.clearRect(0,0,width,height);status();}});
  if(!motion.matches && !mobile.matches && !store.get('dbx-swarm-seen') && store.get('dbx-swarm-off')!=='1'){
    store.set('dbx-swarm-seen','1');start();
  }
})();
