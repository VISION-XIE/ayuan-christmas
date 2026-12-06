(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const world = $('#world');
  const canvas = $('#winter-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const particleScene = new ChristmasParticles($('#particle-canvas'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const previewScene=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?new URLSearchParams(location.search).get('scene'):null;
  const completePreview=previewScene==='complete';
  const mobile = () => innerWidth <= 700;
  const random = (min, max) => min + Math.random() * (max - min);
  const choose = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const TAU = Math.PI * 2;
  const state = { scatterYaw:0, scatterTime:0, w: 0, h: 0, treeHeight: 0, base: 0, top: 0, snow: true, pointer: 0, yaw: 0, cos: 1, sin: 0, flare: 0, time: 0, treeTime: 0, lastFrame: 0, star: null };
  const TREE_CYCLE = Object.freeze({ bounces: Object.freeze([.82,.95,.76]), gather:4.2, launch:.45, reveal: 4.2, hold: 5, vanish: 3.8, fall: 1.05 });
  const previewBounceDuration=TREE_CYCLE.bounces.reduce((sum,duration)=>sum+duration,0);
  const previewRiseStart=previewBounceDuration+TREE_CYCLE.gather+TREE_CYCLE.launch;
  const previewMoments=Object.freeze({scatter:previewRiseStart+TREE_CYCLE.reveal+TREE_CYCLE.hold+TREE_CYCLE.vanish*.20,floor:previewRiseStart+TREE_CYCLE.reveal+TREE_CYCLE.hold+TREE_CYCLE.vanish*.97,rebound:previewRiseStart+TREE_CYCLE.reveal+TREE_CYCLE.hold+TREE_CYCLE.fall+TREE_CYCLE.bounces[0]*.5,gather:previewBounceDuration+TREE_CYCLE.gather*.60,formed:previewBounceDuration+TREE_CYCLE.gather+TREE_CYCLE.launch*.5,rise:previewRiseStart+TREE_CYCLE.reveal*.50});
  const ease = value => value * value * (3 - 2 * value);
  const starSeed = value => { const n=Math.sin(value*127.1+311.7)*43758.5453; return n-Math.floor(n); };

  function getTreeCycle(seconds, staticScene = false) {
    if (staticScene) return { phase: 'hold', progress: 1, opacity: 1, phaseProgress: 0, iteration: 0 };
    const bounceDuration=TREE_CYCLE.bounces.reduce((sum,value)=>sum+value,0);
    const phases=['gather','launch','reveal','hold','vanish'];
    const duration=phases.reduce((sum,phase)=>sum+TREE_CYCLE[phase],0);
    let elapsed=Math.max(0,seconds);
    // Opening bounces run once. Later bounces happen immediately after impact, inside the burst.
    if(elapsed<bounceDuration){
      for(let bounce=0;bounce<TREE_CYCLE.bounces.length;bounce++){
        if(elapsed<TREE_CYCLE.bounces[bounce])return {phase:'bounce',bounce,phaseProgress:elapsed/TREE_CYCLE.bounces[bounce],progress:0,opacity:0,iteration:0};
        elapsed-=TREE_CYCLE.bounces[bounce];
      }
    }
    elapsed=Math.max(0,seconds)-bounceDuration;
    const iteration=Math.floor(elapsed/duration);
    elapsed=((elapsed%duration)+duration)%duration;
    for(const phase of phases){
      if(elapsed<TREE_CYCLE[phase]){
        const phaseProgress=elapsed/TREE_CYCLE[phase];
        return {phase,phaseProgress,iteration,progress:phase==='reveal'?ease(phaseProgress):['gather','launch'].includes(phase)?0:1,opacity:phase==='vanish'?1-ease(phaseProgress):1};
      }
      elapsed-=TREE_CYCLE[phase];
    }
    return {phase:'gather',phaseProgress:0,progress:0,opacity:1,iteration:iteration+1};
  }

  function getHeartMotion(cycle){
    if(cycle.phase!=='vanish')return cycle;
    let elapsed=cycle.phaseProgress*TREE_CYCLE.vanish;
    if(elapsed<TREE_CYCLE.fall)return {...cycle,phase:'fall',phaseProgress:elapsed/TREE_CYCLE.fall};
    elapsed-=TREE_CYCLE.fall;
    for(let bounce=0;bounce<TREE_CYCLE.bounces.length;bounce++){
      const duration=TREE_CYCLE.bounces[bounce];
      if(elapsed<duration)return {...cycle,phase:'bounce',bounce,phaseProgress:elapsed/duration,iteration:cycle.iteration+1};
      elapsed-=duration;
    }
    return {...cycle,phase:'landed',phaseProgress:clamp(elapsed/.16,0,1),iteration:cycle.iteration+1};
  }

  function getStarPose(cycle,geometry,gentle=false){
    cycle=getHeartMotion(cycle);
    const {w,treeHeight:H,base,top,yaw}=geometry,cx=geometry.cx??w*.5,raw=cycle.phaseProgress||0,p=cycle.phase==='reveal'?cycle.progress:raw;
    const floor=base+H*.025,ground=floor-(w<=700?14:17),spread=Math.min(H*.28,w*.25);
    const groundX=index=>cx+(starSeed(index*11+3)*2-1)*spread*.78;
    const spiral=u=>particleScene.project(particleScene.ribbonPoint(u),geometry,yaw);
    const start=spiral(0),end=spiral(1);
    if(cycle.phase==='bounce'){
      const anchors=[groundX(cycle.iteration),cx+(starSeed(cycle.iteration*17+5)*2-1)*spread,cx+(starSeed(cycle.iteration*17+9)*2-1)*spread,cx+(start.x-cx)*(gentle?.28:1)];
      const lift=H*(.115+starSeed(cycle.iteration*7+cycle.bounce+2)*.09)*(gentle?.3:1)*4*p*(1-p);
      const impact=Math.pow(Math.abs(2*p-1),16),stretch=Math.sin(p*Math.PI);
      const docking=cycle.bounce===2?(start.y-ground)*p:0;
      return {x:anchors[cycle.bounce]+(anchors[cycle.bounce+1]-anchors[cycle.bounce])*p,y:ground+docking-lift,angle:gentle?0:Math.sin(p*Math.PI)*(cycle.bounce%2?-48:48),scaleX:1+.09*impact-.025*stretch,scaleY:1-.12*impact+.045*stretch,shadow:1-clamp(lift/(H*.25),0,.8),floor:floor+docking,impactX:anchors[cycle.bounce],pulse:cycle.iteration===0&&cycle.bounce===0?0:clamp(1-p/.25,0,1)};
    }
    if(cycle.phase==='gather'){
      const release=cycle.iteration===0?clamp(1-raw/.10,0,1):0;
      return {x:start.x,y:start.y,angle:0,scaleX:1+.09*release,scaleY:1-.12*release,shadow:1,floor:floor+start.y-ground,pulse:0};
    }
    if(cycle.phase==='launch'){
      const lift=ease(raw);
      return {x:start.x,y:start.y,angle:0,scaleX:1,scaleY:1,shadow:1-lift,floor:floor+start.y-ground,pulse:0};
    }
    if(cycle.phase==='reveal'){
      const q=spiral(p);
      return {x:q.x,y:q.y,angle:gentle?0:p*1440,scaleX:1,scaleY:1,shadow:0,floor,pulse:0};
    }
    if(cycle.phase==='fall'){
      return {x:cx+(groundX(cycle.iteration+1)-cx)*ease(p),y:top+(ground-top)*p*p,angle:gentle?0:p*360,scaleX:1,scaleY:1,shadow:p*p*p,floor,pulse:0};
    }
    if(cycle.phase==='landed'){
      const impact=1-raw;
      return {x:start.x,y:start.y,angle:0,scaleX:1+.09*impact,scaleY:1-.12*impact,shadow:1,floor:floor+start.y-ground,pulse:impact*.5};
    }
    return {x:cx,y:top,angle:0,scaleX:1,scaleY:1,shadow:0,floor,pulse:0};
  }

  function getTitleWritingFrame(cycle){
    if(cycle.phase==='reveal')return {progress:cycle.progress,opacity:1};
    if(cycle.phase==='hold')return {progress:1,opacity:1};
    if(cycle.phase==='vanish')return {progress:1,opacity:1-ease(clamp(cycle.phaseProgress/.36,0,1))};
    return {progress:0,opacity:0};
  }

  let treeCycle = getTreeCycle(0,reducedMotion||completePreview);
  const treeStar = $('#tree-star');
  const titleWriting=$('#title-writing');
  const titleStrokes=Array.from(titleWriting.querySelectorAll('[data-title-stroke]')).map(brush=>({
    brush,start:Number(brush.dataset.start),end:Number(brush.dataset.end),length:Number(brush.dataset.length),last:-1
  }));
  const titleGlyphs=Array.from(titleWriting.querySelectorAll('[data-title-glyph]')).map(ink=>({ink,mask:ink.dataset.mask,end:Number(ink.dataset.end),complete:null}));
  let lastTitleProgress=-1,lastTitleOpacity=-1;

  function updateTitleWriting(){
    const frame=getTitleWritingFrame(treeCycle);
    if(lastTitleOpacity!==frame.opacity){titleWriting.style.opacity=String(frame.opacity);lastTitleOpacity=frame.opacity;}
    if(lastTitleProgress===frame.progress)return;
    lastTitleProgress=frame.progress;
    titleWriting.dataset.progress=frame.progress.toFixed(4);
    for(const stroke of titleStrokes){
      const progress=clamp((frame.progress-stroke.start)/(stroke.end-stroke.start),0,1);
      if(stroke.last===progress)continue;stroke.last=progress;
      stroke.brush.setAttribute('opacity',progress>0?'1':'0');
      stroke.brush.setAttribute('stroke-dashoffset',(stroke.length*(1-progress)).toFixed(2));
    }
    for(const glyph of titleGlyphs){
      const complete=frame.progress>=glyph.end;
      if(glyph.complete===complete)continue;glyph.complete=complete;
      if(complete)glyph.ink.removeAttribute('mask');
      else glyph.ink.setAttribute('mask',`url(#${glyph.mask})`);
    }
  }

  function updateTreeCycle() {
    const previousPhase=treeCycle.phase;
    treeCycle=getTreeCycle(previewMoments[previewScene]??state.treeTime,reducedMotion||completePreview);
    if(previousPhase==='reveal'&&treeCycle.phase==='hold')state.flare=1;
    if(previousPhase==='hold'&&treeCycle.phase==='vanish'){state.scatterYaw=state.yaw;state.scatterTime=state.time;}
    updateTitleWriting();
    const pose=getStarPose(treeCycle,state,reducedMotion);state.star=pose;
    treeStar.style.transform=`translate3d(${pose.x.toFixed(2)}px,${pose.y.toFixed(2)}px,0) translate(-50%,-50%) rotate(${pose.angle.toFixed(2)}deg) scale(${pose.scaleX.toFixed(3)},${pose.scaleY.toFixed(3)})`;
    treeStar.style.opacity='1';
    treeStar.setAttribute('aria-hidden','false');
    const ready=treeCycle.phase==='hold';
    if (treeStar.disabled === ready) {
      treeStar.disabled = !ready;
    }
  }

  const wishes = [
    '源源，圣诞快乐', '源源，天天开心', '愿你所遇皆温柔', '所有美好都奔你而来',
    '源源，要一直闪闪发光', '愿你平安，也愿你尽兴', '你的心愿，星星都听见了',
    '源源，记得好好爱自己', '愿每个明天都有小惊喜', '愿你眼里有光，心里有爱',
    '源源，好运正在赶来', '愿这个冬天，有人陪你暖'
  ];
  // Small, reusable light textures keep the scene crisp without expensive per-dot gradients.
  function glowTexture(color, core = false) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, core ? '#fffef5' : color.replace('ALPHA', '1'));
    gradient.addColorStop(.13, color.replace('ALPHA', '.95'));
    gradient.addColorStop(.36, color.replace('ALPHA', '.32'));
    gradient.addColorStop(1, color.replace('ALPHA', '0'));
    g.fillStyle = gradient; g.fillRect(0, 0, 64, 64);
    return c;
  }
  const lights = {
    gold: glowTexture('rgba(255,178,214,ALPHA)', true),
    ice: glowTexture('rgba(250,176,220,ALPHA)', true),
    white: glowTexture('rgba(255,255,255,ALPHA)', true),
    blue: glowTexture('rgba(187,131,206,ALPHA)')
  };
  let snowflakes = [], skyLights = [];
  let galaxyLayer, meteor = null, nextMeteor = 2.8;
  function makeAtmosphere() {
    snowflakes=Array.from({length:mobile()?48:90},()=>({x:random(0,state.w),y:random(0,state.h),r:random(.6,2.2),speed:random(6,19),drift:random(-4,4),phase:random(0,TAU),opacity:random(.25,.7)}));
    skyLights=Array.from({length:mobile()?46:74},()=>({x:random(.025,.975),y:random(.04,.94),r:random(.65,2.1),phase:random(0,TAU)}));
    buildGalaxy();
  }
  // Render distant clouds and tiny stars once, leaving only the bright stars animated.
  function buildGalaxy() {
    galaxyLayer=document.createElement('canvas');
    const quality=Math.min(devicePixelRatio||1,1.5);
    galaxyLayer.width=Math.round(state.w*quality);galaxyLayer.height=Math.round(state.h*quality);
    const g=galaxyLayer.getContext('2d');g.scale(quality,quality);
    const W=state.w,H=state.h;
    const cloud=(x,y,rx,ry,color,alpha,rotation=-.65)=>{
      g.save();g.translate(x,y);g.rotate(rotation);g.scale(rx,ry);
      const gradient=g.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,color);gradient.addColorStop(.35,color);gradient.addColorStop(1,'rgba(225,136,189,0)');
      g.globalAlpha=alpha*.22;g.fillStyle=gradient;g.fillRect(-1,-1,2,2);g.restore();
    };
    // An asymmetric, softly layered Milky Way running diagonally across the sky.
    g.globalCompositeOperation='screen';
    for(let n=0;n<30;n++){
      const t=n/29,x=W*(1.1-1.13*t)+Math.sin(t*TAU*1.5)*W*.05,y=H*(-.12+t*1.14);
      const r=Math.min(W,H)*(.12+Math.sin(t*Math.PI)*.08);
      cloud(x+random(-r*.2,r*.2),y+random(-r*.1,r*.1),r*1.8,r*.62,n%3===0?'#c584d0':'#e5a0c4',random(.06,.13));
      cloud(x+random(-r*.25,r*.25),y,r*.85,r*.22,'#ffc5dd',random(.055,.12));
    }
    g.globalCompositeOperation='source-over';
    for(let n=0;n<(mobile()?470:950);n++){
      let x=random(0,W),y=random(0,H*.97);
      if(n%3===0){const t=random(0,1);x=W*(1.1-1.13*t)+random(-W*.15,W*.15);y=H*(-.12+t*1.14)+random(-H*.07,H*.07);}
      const size=.25+Math.pow(Math.random(),3)*1.2;
      const opacity=random(.28,.9)*(y>H*.84?.48:1);
      g.fillStyle=`rgba(255,255,255,${opacity})`;g.beginPath();g.arc(x,y,size,0,TAU);g.fill();
    }
    const constellations=[[[.71,.055],[.83,.09],[.91,.17],[.84,.215]],[[.045,.41],[.11,.49],[.065,.56],[.16,.61]]];
    for(const points of constellations){
      g.strokeStyle='rgba(246,214,237,.12)';g.lineWidth=.65;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x*W,y*H):g.moveTo(x*W,y*H));g.stroke();
      for(const [x,y] of points){g.fillStyle='#f6d6ed65';g.beginPath();g.arc(x*W,y*H,1.6,0,TAU);g.fill();}
    }
  }
  function drawStarfield(){
    if(galaxyLayer)ctx.drawImage(galaxyLayer,0,0,state.w,state.h);
    for(const star of skyLights){
      const twinkle=reducedMotion?.7:.45+.55*(.5+.5*Math.sin(state.time*.7+star.phase));
      const x=star.x*state.w,y=star.y*state.h;
      sprite(lights[star.phase>5.4?'gold':'white'],x,y,star.r*8,twinkle*.27);
      ctx.fillStyle=`rgba(255,255,255,${twinkle})`;ctx.beginPath();ctx.arc(x,y,star.r*.49,0,TAU);ctx.fill();
      if(star.r>1.65){
        const length=star.r*3*twinkle;ctx.strokeStyle=`rgba(251,253,255,${twinkle*.72})`;ctx.lineWidth=.65;
        ctx.beginPath();ctx.moveTo(x-length*.6,y);ctx.lineTo(x+length*.6,y);ctx.moveTo(x,y-length);ctx.lineTo(x,y+length);ctx.stroke();
      }
    }
    if(reducedMotion)return;
    if(!meteor&&state.time>=nextMeteor){
      meteor={born:state.time,x:random(.62,.98)*state.w,y:random(.05,.3)*state.h,distance:Math.min(state.w*.7,500),duration:random(1.6,2.1)};
    }
    if(meteor){
      const progress=(state.time-meteor.born)/meteor.duration;
      if(progress>=1){meteor=null;nextMeteor=state.time+random(7,12);return;}
      const x=meteor.x-progress*meteor.distance,y=meteor.y+progress*meteor.distance*.48;
      const tail=Math.min(state.w*.23,110),opacity=Math.sin(progress*Math.PI)*.9;
      const trail=ctx.createLinearGradient(x,y,x+tail,y-tail*.48);trail.addColorStop(0,`rgba(255,255,255,${opacity})`);trail.addColorStop(1,'rgba(255,255,255,0)');
      ctx.strokeStyle=trail;ctx.lineWidth=1.25;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+tail,y-tail*.48);ctx.stroke();
      sprite(lights.white,x,y,12,opacity);
    }
  }
  function resize() {
    const rect=world.getBoundingClientRect();
    const oldWidth=state.w;
    state.w=rect.width;state.h=rect.height;state.cx=state.w*(state.w>=1024?.60:.5);
    const dpr=Math.min(devicePixelRatio||1,mobile()?1.8:2);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    state.base=state.h*.84;
    const introBottom=$('.intro').getBoundingClientRect().bottom-rect.top;
    state.treeHeight=Math.min(state.h*(mobile()?.60:.65),mobile()?620:750,state.w*(mobile()?1.18:.82),state.base-(state.w>=1024?Math.max(100,state.h*.13):introBottom)-(mobile()?38:26));
    state.top=state.base-state.treeHeight;
    world.style.setProperty('--star-top',`${state.top/state.h*100}%`);
    world.style.setProperty('--tree-base',`${state.base/state.h*100}%`);
    particleScene.resize(state.w,state.h);
    makeAtmosphere();
    if(oldWidth&&Math.abs(oldWidth-state.w)>24){
      for(const effect of wishEffects)effect.node.remove();
      wishEffects.clear();startWishes();
    } else document.querySelectorAll('.floating-wish').forEach(positionWish);
    if(reducedMotion)drawFrame(performance.now(),true);
  }
  function sprite(texture,x,y,size,alpha=1) {ctx.globalAlpha=alpha;ctx.drawImage(texture,x-size/2,y-size/2,size,size);ctx.globalAlpha=1;}
  function drawGround() {
    const H=state.treeHeight,cx=state.cx,cy=state.base+H*.014;
    ctx.save();ctx.translate(cx,cy);ctx.scale(1,.18);
    const glow=ctx.createRadialGradient(0,0,0,0,0,H*.63);
    glow.addColorStop(0,'#f69fc02b');glow.addColorStop(.5,'#a64b9b14');glow.addColorStop(1,'#f79bca00');
    ctx.fillStyle=glow;ctx.fillRect(-H*.65,-H*.65,H*1.3,H*1.3);ctx.restore();
    const star=state.star;
    if(star&&star.pulse>0){
      ctx.strokeStyle=`rgba(255,187,218,${star.pulse*.65})`;ctx.lineWidth=.8;
      ctx.beginPath();ctx.ellipse(star.impactX??star.x,star.floor,12+(1-star.pulse)*52,3+(1-star.pulse)*11,0,0,TAU);ctx.stroke();
    }
  }
  function drawStarTrail(){
    const motion=getHeartMotion(treeCycle);
    if(reducedMotion||!['bounce','launch','reveal','fall'].includes(motion.phase))return;
    for(let i=1;i<=7;i++){
      const progress=motion.phaseProgress-i*(motion.phase==='reveal'?.009:.025);
      if(progress<0)continue;
      const sample={...motion,phaseProgress:progress,progress:motion.phase==='reveal'?ease(progress):motion.progress};
      const point=getStarPose(sample,state);
      sprite(lights.gold,point.x,point.y,4+(1-i/8)*7,(1-i/8)*.34);
    }
  }
  function drawAtmosphere(dt) {
    if(!state.snow)return;
    for(const flake of snowflakes) {
      if(!reducedMotion){flake.y+=flake.speed*dt;flake.x+=(flake.drift+Math.sin(state.time*.4+flake.phase)*3)*dt;if(flake.y>state.h+5){flake.y=-5;flake.x=random(0,state.w);}if(flake.x<-10)flake.x=state.w+5;if(flake.x>state.w+10)flake.x=-5;}
      ctx.fillStyle=`rgba(255,255,255,${flake.opacity})`;ctx.beginPath();ctx.arc(flake.x,flake.y,flake.r,0,TAU);ctx.fill();
      if(flake.r>1.7){ctx.strokeStyle=`rgba(250,174,209,${flake.opacity*.17})`;ctx.lineWidth=.5;ctx.stroke();}
    }
  }
  function drawFrame(now,force=false) {
    if(!force)requestAnimationFrame(drawFrame);
    if(document.hidden)return;
    if(!force&&now-state.lastFrame<(reducedMotion?48:particleScene.gl?16:32))return;
    const elapsed=state.lastFrame?Math.max(0,(now-state.lastFrame)/1000):0;
    const dt=Math.min(elapsed,.05);state.lastFrame=now;
    if(!reducedMotion)state.time+=elapsed;
    state.treeTime+=Math.min(elapsed,.1);
    state.sway=(state.sway||0)+(state.pointer*.30-(state.sway||0))*.035;
    state.yaw=(reducedMotion?0:state.time*.16)+state.sway;
    state.cos=Math.cos(state.yaw);state.sin=Math.sin(state.yaw);
    updateTreeCycle();
    state.flare=Math.max(0,state.flare-dt*.28);
    ctx.clearRect(0,0,state.w,state.h);
    drawStarfield();drawGround();particleScene.draw(state,treeCycle,reducedMotion);drawStarTrail();drawAtmosphere(dt);
  }
  let resizeFrame;
  function scheduleResize(){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize);}
  addEventListener('resize',scheduleResize);
  if('ResizeObserver' in window)new ResizeObserver(scheduleResize).observe(world);
  if(document.fonts)document.fonts.ready.then(scheduleResize);
  world.addEventListener('pointermove',(event)=>{if(event.pointerType==='mouse')state.pointer=(event.clientX/state.w-.5)*2;},{passive:true});
  let touchOrigin=null;
  world.addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse'&&!event.target.closest('button,a'))touchOrigin=event.clientX;},{passive:true});
  world.addEventListener('pointermove',event=>{if(touchOrigin!==null&&event.pointerType!=='mouse')state.pointer=clamp((event.clientX-touchOrigin)/state.w*3,-1,1);},{passive:true});
  const endTouch=()=>{touchOrigin=null;state.pointer=0;};
  world.addEventListener('pointerup',endTouch,{passive:true});
  world.addEventListener('pointercancel',endTouch,{passive:true});
  world.addEventListener('pointerleave',endTouch);

  let toastTimer;
  function toast(message) {
    const node=$('#toast');node.textContent=message;node.classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('visible'),4200);
  }
  function burst(originX=state.cx,originY=state.top) {
    state.flare=1;
    if(reducedMotion){drawFrame(performance.now(),true);return;}
    const layer=$('#burst-layer');
    for(let n=0;n<(mobile()?30:48);n++) {
      const particle=document.createElement('i');particle.className='burst-piece';
      const angle=random(0,TAU),reach=random(55,mobile()?210:330),duration=random(1800,3000);
      particle.style.cssText=`--sx:${originX}px;--sy:${originY}px;--size:${random(4,11)}px;--color:${choose(['#ffd3e4','#ee9ac9','#fff','#d6a3df'])};--dx:${Math.cos(angle)*reach}px;--dy:${Math.sin(angle)*reach+100}px;--rotate:${random(-160,160)}deg;--time:${duration}ms`;
      layer.append(particle);setTimeout(()=>particle.remove(),duration+100);
    }
  }
  const wishLanesDesktop=[{x:44,y:43},{x:82,y:57},{x:43,y:69},{x:85,y:38},{x:44,y:57},{x:81,y:75}];
  const wishLanesMobile=[{x:23,y:45},{x:77,y:63},{x:25,y:74},{x:76,y:42},{x:23,y:60},{x:76,y:74}];
  const WISH_TIMING=Object.freeze({crystal:1800,scatter:1600,reveal:1200,hold:4500,leaving:1700,letter:850});
  const wishEffects=new Set(),pendingWishes=[];
  let wishClock=0,lastWishFrame=null,nextPendingAttempt=0;

  function getWishPhase(elapsed){
    let boundary=0;
    for(const phase of ['crystal','scatter','reveal','hold','leaving']){
      boundary+=WISH_TIMING[phase];if(elapsed<boundary)return phase;
    }
    return 'done';
  }
  function tickWishes(now){
    requestAnimationFrame(tickWishes);
    if(document.hidden){lastWishFrame=null;return;}
    // A stalled frame must not skip an entire snowflake stage.
    if(lastWishFrame!==null)wishClock+=clamp(now-lastWishFrame,0,100);
    lastWishFrame=now;
    for(const effect of wishEffects){
      if(effect.bornAt===null){effect.bornAt=wishClock;effect.node.classList.add('is-playing');}
      const phase=getWishPhase(wishClock-effect.bornAt);
      if(phase==='done'){effect.node.remove();wishEffects.delete(effect);continue;}
      if(phase===effect.phase)continue;
      effect.phase=phase;effect.node.dataset.phase=phase;
      if(phase!=='crystal')effect.node.classList.add('has-scattered');
      if(['reveal','hold','leaving'].includes(phase))effect.node.classList.add('has-text');
    }
    if(pendingWishes.length&&wishClock>=nextPendingAttempt){
      nextPendingAttempt=wishClock+500;
      const next=pendingWishes[0];if(showWish(next.text,next.personal,false))pendingWishes.shift();
    }
  }
  world.classList.toggle('page-hidden',document.hidden);
  requestAnimationFrame(tickWishes);
  let lastWish='',wishTimer,firstWishTimer;
  function positionWish(node){
    const half=node.offsetWidth/2+12;
    node.style.setProperty('--x',`${clamp(Number(node.dataset.laneX)*state.w/100,half+12,state.w-half-12)}px`);
    node.dataset.centerX=String(clamp(Number(node.dataset.laneX)*state.w/100,half+12,state.w-half-12));
    const intro=$('.intro'),halfHeight=Math.max(34,node.offsetHeight/2);
    const minY=(state.w>=1024?state.h*.26:intro.offsetTop+intro.offsetHeight+halfHeight+32)/state.h*100;
    const maxY=Math.max(minY,Math.min(78,(state.base-halfHeight-12)/state.h*100));
    node.dataset.laneY=String(clamp(Number(node.dataset.laneY),minY,maxY));
    node.style.setProperty('--y',`${node.dataset.laneY}%`);
  }
  function wishBounds(node){
    const x=Number(node.dataset.centerX),y=Number(node.dataset.laneY)*state.h/100;
    return {left:x-node.offsetWidth/2-16,right:x+node.offsetWidth/2+16,top:y-Math.max(34,node.offsetHeight/2)-22,bottom:y+Math.max(34,node.offsetHeight/2)+15};
  }
  function createWishCrystal(){
    const crystal=document.createElement('span');crystal.className='wish-crystal';
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');svg.classList.add('wish-crystal-svg');svg.setAttribute('viewBox','-50 -50 100 100');
    const branch='M0 0V-32M0-23L-9-29M0-23L9-29M0-12L-7-18M0-12L7-18';
    for(let i=0;i<6;i++){
      const turn=document.createElementNS(ns,'g');turn.setAttribute('transform',`rotate(${i*60})`);
      const arm=document.createElementNS(ns,'g');arm.classList.add('wish-crystal-arm');
      for(const className of ['crystal-edge','crystal-core']){
        const path=document.createElementNS(ns,'path');path.setAttribute('d',branch);path.setAttribute('class',className);arm.append(path);
      }
      turn.append(arm);svg.append(turn);
    }
    const heart=document.createElementNS(ns,'path');heart.setAttribute('d','M0-5 4.3-2.5 4.3 2.5 0 5-4.3 2.5-4.3-2.5Z');heart.setAttribute('class','crystal-heart');svg.append(heart);
    crystal.append(svg);return crystal;
  }
  function showWish(text,personal=false,allowQueue=true) {
    const sky=$('#wish-sky');
    // Give each snowflake and its message time to finish dissolving before making room.
    if(sky.childElementCount>=(mobile()?2:3)){
      if(personal&&allowQueue&&!pendingWishes.some(item=>item.text===text)&&pendingWishes.length<3)pendingWishes.push({text,personal});
      return false;
    }
    const occupied=[...sky.children];
    const list=mobile()?wishLanesMobile:wishLanesDesktop;
    const usedSlots=new Set(occupied.map(node=>Number(node.dataset.slot)));
    const candidates=list.map((lane,index)=>({...lane,index})).filter(lane=>!usedSlots.has(lane.index));
    const node=document.createElement('div');
    node.className=`floating-wish${personal?' personal':''}`;
    const characters=Array.from(text);
    const fontSize=Math.min(mobile()?16:18,(mobile()?Math.min(276,state.w-48):320)/(characters.length*1.1));
    node.style.cssText=`--scatter-duration:${WISH_TIMING.scatter}ms;--letter-duration:${WISH_TIMING.letter}ms;--leave-duration:${WISH_TIMING.leaving}ms;--drift:${random(-5,5)}px;--wish-size:${fontSize}px;--crystal-angle:${random(-15,15)}deg`;
    const aura=document.createElement('span');aura.className='wish-aura';
    const sparkles=document.createElement('span');sparkles.className='wish-sparkles';
    for(let i=0;i<(mobile()?12:18);i++){
      const mote=document.createElement('i'),angle=i/(mobile()?12:18)*TAU+random(-.15,.15);
      mote.className=`snow-mote${i%3===0?' splinter':''}`;
      mote.style.cssText=`--start-x:${Math.cos(angle)*random(8,15)}px;--start-y:${Math.sin(angle)*random(8,15)}px;--mote-x:${Math.cos(angle)*random(55,105)}px;--mote-y:${Math.sin(angle)*random(30,52)}px;--mote-size:${random(1.5,3.2)}px;--mote-delay:${random(-100,180)}ms`;
      sparkles.append(mote);
    }
    const label=document.createElement('span');label.className='wish-label';
    characters.forEach((char,index)=>{
      const letter=document.createElement('span');letter.className='wish-letter';letter.textContent=char;
      const offset=Math.abs(index-(characters.length-1)/2)*55+random(0,70);
      letter.style.setProperty('--letter-delay',`${Math.min(WISH_TIMING.reveal-WISH_TIMING.letter,offset)}ms`);label.append(letter);
    });
    node.append(aura,sparkles,createWishCrystal(),label);sky.append(node);
    let placed=false;
    while(candidates.length){
      const index=Math.floor(Math.random()*candidates.length),lane=candidates.splice(index,1)[0];
      node.dataset.laneX=String(lane.x+random(-3,3));
      node.dataset.laneY=String(lane.y+random(-2,2));
      node.dataset.slot=String(lane.index);
      node.style.setProperty('--y',`${node.dataset.laneY}%`);positionWish(node);
      const a=wishBounds(node);
      if(occupied.every(other=>{const b=wishBounds(other);return a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom;})){placed=true;break;}
    }
    if(!placed){
      node.remove();
      if(personal&&allowQueue&&!pendingWishes.some(item=>item.text===text)&&pendingWishes.length<3)pendingWishes.push({text,personal});
      return false;
    }
    wishEffects.add({node,bornAt:null,phase:''});return true;
  }
  function nextWish() {
    const text=choose(wishes.filter(w=>w!==lastWish));if(showWish(text))lastWish=text;
  }
  function queueWish(){
    wishTimer=setTimeout(()=>{if(!document.hidden)nextWish();queueWish();},random(3900,5100));
  }
  function startWishes(){
    clearTimeout(wishTimer);clearTimeout(firstWishTimer);
    showWish('源源，圣诞快乐');
    firstWishTimer=setTimeout(()=>{showWish('源源，天天开心');queueWish();},5100);
  }
  $('#tree-star').addEventListener('click',()=>{burst();showWish(choose(['源源，愿所有期待都如约而至','源源，你的每一天都值得被点亮','源源，要一直开心呀']),true);});

  // Start when permitted, then recover inside a real gesture without losing manual pauses.
  function createChristmasMusic(audio, button, label) {
    const page = audio.ownerDocument;
    const hint = button.querySelector('.music-hint');
    let enabled = true, phase = 'idle', requestId = 0, gesturePending = false;
    audio.autoplay = true;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = .4;

    function render() {
      const playing = phase === 'playing';
      const action = playing ? '关闭' : phase === 'error' ? '重试' : '播放';
      const caption = phase === 'loading' ? '音乐加载中' : `${action}背景音乐`;
      button.setAttribute('aria-pressed', String(playing));
      button.setAttribute('aria-busy', String(phase === 'loading'));
      button.setAttribute('aria-label', phase === 'loading' ? '音乐加载中，点击开启背景音乐' : `${action} Last Christmas 背景音乐`);
      button.title = phase === 'blocked' ? '轻触页面，开启背景音乐' : caption;
      button.dataset.musicState = phase;
      button.dataset.closed = String(phase === 'off');
      label.textContent = caption;
      if (hint) hint.textContent = phase === 'error' ? '轻触重试音乐' : '轻触开启音乐';
    }
    async function play(fromGesture = false) {
      if (!enabled || page.hidden) return;
      if (phase === 'playing' && !audio.paused && !audio.ended) return;
      // A gesture must be allowed to supersede an unresolved autoplay attempt.
      // Its subsequent pointer/touch/click events share the same pending request.
      if (phase === 'loading' && (!fromGesture || gesturePending)) return;
      const currentRequest = ++requestId;
      const retry = phase === 'error';
      gesturePending = fromGesture;
      phase = 'loading'; render();
      try {
        if (retry) audio.load();
        const result = audio.play();
        if (result && typeof result.then === 'function') await result;
        if (currentRequest !== requestId) return;
        if (!enabled || page.hidden) { audio.pause(); return; }
        phase = audio.paused ? 'paused' : 'playing'; render();
      } catch (error) {
        if (currentRequest !== requestId || !enabled || page.hidden) return;
        phase = error?.name === 'NotAllowedError' ? 'blocked' : error?.name === 'AbortError' ? 'paused' : 'error';
        render();
      } finally {
        if (currentRequest === requestId) gesturePending = false;
      }
    }
    function stop() {
      enabled = false; audio.autoplay = false; ++requestId;
      gesturePending = false;
      phase = 'off'; audio.pause(); render();
    }
    function onGesture(event) {
      if (button.contains(event.target)) return;
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      if (enabled && (audio.paused || phase !== 'playing')) void play(true);
    }
    button.addEventListener('click', () => {
      if (enabled && phase === 'playing' && !audio.paused) stop();
      else { enabled = true; audio.autoplay = true; void play(true); }
    });
    page.addEventListener('pointerup', onGesture, { capture: true, passive: true });
    page.addEventListener('touchend', onGesture, { capture: true, passive: true });
    page.addEventListener('click', onGesture, { capture: true, passive: true });
    page.addEventListener('keydown', onGesture, { capture: true });
    audio.addEventListener('playing', () => {
      if (!enabled || page.hidden) { audio.pause(); return; }
      phase = 'playing'; render();
    });
    audio.addEventListener('pause', () => {
      if (enabled && !page.hidden && phase === 'playing') { phase = 'paused'; render(); }
    });
    audio.addEventListener('error', () => {
      if (enabled && !page.hidden) { phase = 'error'; render(); }
    });
    render();
    return {
      start() { if (enabled) void play(); },
      visibilityChanged() {
        if (page.hidden) {
          ++requestId;
          gesturePending = false;
          if (enabled) phase = 'background';
          audio.pause(); render();
        } else if (enabled) void play();
      },
      get state() { return phase; }
    };
  }

  const backgroundMusic=createChristmasMusic($('#christmas-music'),$('#sound-toggle'),$('#sound-label'));
  document.addEventListener('visibilitychange',()=>{
    state.lastFrame=0;
    lastWishFrame=null;
    world.classList.toggle('page-hidden',document.hidden);
    backgroundMusic.visibilityChanged();
  });
  backgroundMusic.start();
  resize();startWishes();
  requestAnimationFrame(drawFrame);
})();
