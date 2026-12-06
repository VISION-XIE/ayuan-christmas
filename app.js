(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const world = $('#world');
  const canvas = $('#winter-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = () => innerWidth <= 700;
  const random = (min, max) => min + Math.random() * (max - min);
  const choose = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const TAU = Math.PI * 2;
  const state = { w: 0, h: 0, treeHeight: 0, base: 0, top: 0, snow: true, pointer: 0, yaw: 0, cos: 1, sin: 0, flare: 0, time: 0, treeTime: 0, lastFrame: 0, star: null };
  const TREE_CYCLE = Object.freeze({ bounces: Object.freeze([.82,.95,.76]), reveal: 6, hold: 5, vanish: .9, drop: 1.05 });
  const ease = value => value * value * (3 - 2 * value);
  const starSeed = value => { const n=Math.sin(value*127.1+311.7)*43758.5453; return n-Math.floor(n); };

  function getTreeCycle(seconds, staticScene = false) {
    if (staticScene) return { phase: 'hold', progress: 1, opacity: 1, phaseProgress: 0, iteration: 0 };
    const bounceDuration=TREE_CYCLE.bounces.reduce((sum,value)=>sum+value,0);
    const duration=bounceDuration+TREE_CYCLE.reveal+TREE_CYCLE.hold+TREE_CYCLE.vanish+TREE_CYCLE.drop;
    const iteration=Math.floor(Math.max(0,seconds)/duration);
    let elapsed=((seconds%duration)+duration)%duration;
    for(let bounce=0;bounce<TREE_CYCLE.bounces.length;bounce++){
      if(elapsed<TREE_CYCLE.bounces[bounce])return {phase:'bounce',bounce,phaseProgress:elapsed/TREE_CYCLE.bounces[bounce],progress:0,opacity:0,iteration};
      elapsed-=TREE_CYCLE.bounces[bounce];
    }
    for(const phase of ['reveal','hold','vanish','drop']){
      if(elapsed<TREE_CYCLE[phase]){
        const phaseProgress=elapsed/TREE_CYCLE[phase];
        return {phase,phaseProgress,iteration,progress:phase==='reveal'?ease(phaseProgress):phase==='drop'?0:1,opacity:phase==='drop'?0:phase==='vanish'?1-ease(phaseProgress):1};
      }
      elapsed-=TREE_CYCLE[phase];
    }
    return {phase:'bounce',bounce:0,phaseProgress:0,progress:0,opacity:0,iteration:iteration+1};
  }

  function getStarPose(cycle,geometry,gentle=false){
    const {w,treeHeight:H,base,top,yaw}=geometry,cx=w*.5,raw=cycle.phaseProgress||0,p=cycle.phase==='reveal'?cycle.progress:raw;
    const floor=base+H*.025,ground=floor-(w<=700?14:17),spread=Math.min(H*.28,w*.25);
    const groundX=index=>cx+(starSeed(index*11+3)*2-1)*spread*.78;
    const spiral=u=>{
      const height=.025+u*.96,angle=height*Math.PI*8.2+.7,radius=Math.pow(1-height,.88)*.348+.005;
      const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
      return {x:cx+(x*Math.cos(yaw)-z*Math.sin(yaw))*H,y:base-height*H+(x*Math.sin(yaw)+z*Math.cos(yaw))*H*.16};
    };
    const start=spiral(0),end=spiral(1);
    if(cycle.phase==='bounce'){
      const anchors=[groundX(cycle.iteration),cx+(starSeed(cycle.iteration*17+5)*2-1)*spread,cx+(starSeed(cycle.iteration*17+9)*2-1)*spread,cx+(start.x-cx)*(gentle?.28:1)];
      const lift=H*(.115+starSeed(cycle.iteration*7+cycle.bounce+2)*.09)*(gentle?.3:1)*4*p*(1-p);
      const impact=Math.pow(Math.abs(2*p-1),16),stretch=Math.sin(p*Math.PI);
      return {x:anchors[cycle.bounce]+(anchors[cycle.bounce+1]-anchors[cycle.bounce])*p,y:ground-lift,angle:gentle?0:Math.sin(p*Math.PI)*(cycle.bounce%2?-48:48),scaleX:1+.09*impact-.025*stretch,scaleY:1-.12*impact+.045*stretch,shadow:1-clamp(lift/(H*.25),0,.8),floor,impactX:anchors[cycle.bounce],pulse:cycle.iteration===0&&cycle.bounce===0?0:clamp(1-p/.25,0,1)};
    }
    if(cycle.phase==='reveal'){
      const q=spiral(p),envelope=gentle?.28:1;
      const release=clamp(1-raw/.04,0,1);
      return {x:cx+(q.x+(cx-end.x)*p-cx)*envelope,y:q.y+(ground-start.y)*(1-p)+(top-end.y)*p,angle:gentle?0:p*1440,scaleX:1+.09*release,scaleY:1-.12*release,shadow:clamp(1-p*5,0,1),floor,impactX:cx+(start.x-cx)*envelope,pulse:clamp(1-raw/.07,0,1)};
    }
    if(cycle.phase==='drop'){
      return {x:cx+(groundX(cycle.iteration+1)-cx)*ease(p),y:top+(ground-top)*p*p,angle:gentle?0:p*360,scaleX:1,scaleY:1,shadow:p*p*p,floor,pulse:0};
    }
    return {x:cx,y:top,angle:0,scaleX:1,scaleY:1,shadow:0,floor,pulse:0};
  }

  function getTitleWritingFrame(cycle){
    if(cycle.phase==='reveal')return {progress:cycle.progress,opacity:1};
    if(cycle.phase==='hold')return {progress:1,opacity:1};
    if(cycle.phase==='vanish')return {progress:1,opacity:cycle.opacity};
    return {progress:0,opacity:0};
  }

  let treeCycle = getTreeCycle(0);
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

  function treeVisibility(height) {
    if (treeCycle.phase !== 'reveal') return treeCycle.opacity;
    const alpha = clamp((treeCycle.progress * 1.08 - height) / .08, 0, 1);
    return alpha * alpha * (3 - 2 * alpha) * treeCycle.opacity;
  }

  function updateTreeCycle() {
    treeCycle=getTreeCycle(state.treeTime);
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
    gold: glowTexture('rgba(234,193,113,ALPHA)', true),
    ice: glowTexture('rgba(136,192,226,ALPHA)', true),
    white: glowTexture('rgba(255,255,255,ALPHA)', true),
    blue: glowTexture('rgba(120,169,201,ALPHA)')
  };
  function pearlTexture(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 80;
    const g = c.getContext('2d');
    const colors = kind === 'gold' ? ['#fffdf4','#eedcb3','#c0a16e','#d5bc89'] : kind === 'blue' ? ['#fff','#c5dfef','#719bb9','#a4c8df'] : ['#fff','#f5faff','#aac2d5','#d5e5ef'];
    const glow = g.createRadialGradient(40, 43, 10, 40, 43, 37); glow.addColorStop(0,kind === 'gold' ? '#f7eac040' : '#a9d5ef30'); glow.addColorStop(1,'#ffffff00');
    g.fillStyle=glow;g.fillRect(0,0,80,80);
    const sphere = g.createRadialGradient(31,30,1,43,46,25);
    sphere.addColorStop(0,colors[0]);sphere.addColorStop(.3,colors[1]);sphere.addColorStop(.76,colors[2]);sphere.addColorStop(1,colors[3]);
    g.fillStyle=sphere;g.beginPath();g.arc(40,42,23,0,TAU);g.fill();
    g.strokeStyle='#ffffffb0';g.lineWidth=.7;g.stroke();
    g.fillStyle='#ffffffcc';g.beginPath();g.ellipse(32,31,6,3,-.7,0,TAU);g.fill();
    g.fillStyle=kind==='gold'?'#b8a079':'#9eb2c0';g.fillRect(36,16,8,5);
    g.strokeStyle='#b0a58e';g.lineWidth=1.1;g.beginPath();g.arc(40,14,3,Math.PI,TAU);g.stroke();
    return c;
  }
  const pearls={white:pearlTexture('white'),blue:pearlTexture('blue'),gold:pearlTexture('gold')};

  let needles = [], branches = [], ornaments = [], ribbon = [], snowflakes = [], skyLights = [];
  let galaxyLayer, meteor = null, nextMeteor = 2.8;
  function makeTree() {
    needles=[];branches=[];ornaments=[];ribbon=[];
    const density = mobile() ? 6 : 9;
    // Individual sweeping boughs, built in alternating tiers rather than a solid cone.
    for(let tier=0;tier<17;tier++) {
      const y=.045+tier*.052;
      const radius=Math.pow(1-y,.84)*.335;
      const count=Math.round(19-tier*.65);
      for(let j=0;j<count;j++) {
        const angle=j/count*TAU+tier*2.399;
        const reach=radius*random(.83,1.06);
        let previous={x:0,y:y+.026,z:0};
        for(let step=1;step<=11;step++) {
          const t=step/11;
          const r=reach*t;
          const py=y+.033*(1-t)-.045*t*t;
          const center={x:Math.cos(angle)*r,y:py,z:Math.sin(angle)*r};
          branches.push({a:previous,b:center});previous=center;
          for(let n=0;n<density;n++) {
            const side=random(-1,1);
            const spread=(1-t*.55)*.027;
            const needleAngle=angle+Math.PI/2;
            needles.push({
              x:center.x+Math.cos(needleAngle)*side*spread+random(-.006,.006),
              y:py+random(-.008,.025)+Math.abs(side)*.014,
              z:center.z+Math.sin(needleAngle)*side*spread+random(-.006,.006),
              size:random(.45,1.2),shade:Math.floor(random(0,5)),twinkle:random(0,TAU),length:random(1,2.8)
            });
          }
        }
      }
    }
    // Fine crystalline tips between the larger boughs.
    for(let n=0;n<(mobile()?700:1100);n++) {
      const y=random(.04,1),angle=random(0,TAU),r=Math.pow(1-y,.9)*.32*Math.sqrt(Math.random());
      needles.push({x:Math.cos(angle)*r,y,z:Math.sin(angle)*r,size:random(.35,.9),shade:Math.floor(random(0,5)),twinkle:random(0,TAU),length:1});
    }
    for(let n=0;n<34;n++) {
      const y=.09+(n/34)*.79;
      const angle=n*2.399+1.2;
      const r=Math.pow(1-y,.84)*.32;
      ornaments.push({x:Math.cos(angle)*r,y:y-.005,z:Math.sin(angle)*r,size:random(.016,.025),kind:n%6===0?'gold':n%3===0?'blue':'white'});
    }
    for(let n=0;n<=330;n++) {
      const y=.025+n/330*.96,angle=y*Math.PI*8.2+.7;
      const r=Math.pow(1-y,.88)*.348+.005;
      ribbon.push({x:Math.cos(angle)*r,y,z:Math.sin(angle)*r,phase:random(0,TAU)});
    }
  }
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
      gradient.addColorStop(0,color);gradient.addColorStop(.35,color);gradient.addColorStop(1,'rgba(225,236,255,0)');
      g.globalAlpha=alpha;g.fillStyle=gradient;g.fillRect(-1,-1,2,2);g.restore();
    };
    // An asymmetric, softly layered Milky Way running diagonally across the sky.
    g.globalCompositeOperation='screen';
    for(let n=0;n<30;n++){
      const t=n/29,x=W*(1.1-1.13*t)+Math.sin(t*TAU*1.5)*W*.05,y=H*(-.12+t*1.14);
      const r=Math.min(W,H)*(.12+Math.sin(t*Math.PI)*.08);
      cloud(x+random(-r*.2,r*.2),y+random(-r*.1,r*.1),r*1.8,r*.62,n%3===0?'#d9cfff':'#dfedff',random(.06,.13));
      cloud(x+random(-r*.25,r*.25),y,r*.85,r*.22,'#f4f8ff',random(.055,.12));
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
      g.strokeStyle='rgba(241,247,255,.32)';g.lineWidth=.65;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x*W,y*H):g.moveTo(x*W,y*H));g.stroke();
      for(const [x,y] of points){g.fillStyle='#f6faffb0';g.beginPath();g.arc(x*W,y*H,1.6,0,TAU);g.fill();}
    }
  }
  function drawStarfield(){
    if(galaxyLayer)ctx.drawImage(galaxyLayer,0,0,state.w,state.h);
    for(const star of skyLights){
      const twinkle=reducedMotion?.7:.45+.55*(.5+.5*Math.sin(state.time*.7+star.phase));
      const x=star.x*state.w,y=star.y*state.h;
      sprite(lights[star.phase>5.4?'gold':'white'],x,y,star.r*11,twinkle*.65);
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
    const previousMobile=state.w<=700;
    state.w=rect.width;state.h=rect.height;
    const dpr=Math.min(devicePixelRatio||1,mobile()?1.8:2);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    state.base=state.h*.82;
    const introBottom=$('.intro').getBoundingClientRect().bottom-rect.top;
    state.treeHeight=Math.min(state.h*(mobile()?.54:.55),mobile()?560:690,state.w*1.16,state.base-introBottom-(mobile()?39:42));
    state.top=state.base-state.treeHeight;
    world.style.setProperty('--star-top',`${state.top/state.h*100}%`);
    world.style.setProperty('--tree-base',`${state.base/state.h*100}%`);
    if(!needles.length||previousMobile!==mobile())makeTree();
    makeAtmosphere();
    document.querySelectorAll('.floating-wish').forEach(positionWish);
    if(reducedMotion)drawFrame(performance.now(),true);
  }
  function project(point) {
    const x=point.x*state.cos-point.z*state.sin,z=point.x*state.sin+point.z*state.cos;
    return {x:state.w*.5+x*state.treeHeight,y:state.base-point.y*state.treeHeight+z*state.treeHeight*.16,z};
  }
  function sprite(texture,x,y,size,alpha=1) {ctx.globalAlpha=alpha;ctx.drawImage(texture,x-size/2,y-size/2,size,size);ctx.globalAlpha=1;}
  function drawGround() {
    const cx=state.w*.5,cy=state.base+state.treeHeight*.025,r=state.treeHeight*.42;
    ctx.save();ctx.translate(cx,cy);ctx.scale(1,.16);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,r*1.3);
    shadow.addColorStop(0,'#7ba5c13a');shadow.addColorStop(.4,'#9cbbcf24');shadow.addColorStop(.75,'#b1cee60b');shadow.addColorStop(1,'#c0d9ed00');
    ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,r*1.3,0,TAU);ctx.fill();
    ctx.strokeStyle='#a0bccd55';ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(0,0,r*.95,r*.95,0,0,TAU);ctx.stroke();
    ctx.strokeStyle='#ffffffd0';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-4,r*.87,r*.87,0,0,TAU);ctx.stroke();ctx.restore();
    for(let n=0;n<16;n++) {
      const angle=n/16*TAU+state.time*.018;
      const x=cx+Math.cos(angle)*r*.94,y=cy+Math.sin(angle)*r*.15;
      sprite(lights[n%3===0?'gold':'white'],x,y,randomStable(n)*5+4,.5+.3*Math.sin(state.time+n));
    }
    const star=state.star;
    if(star&&star.shadow>.001){
      ctx.fillStyle=`rgba(127,147,165,${star.shadow*.12})`;ctx.beginPath();ctx.ellipse(star.x,star.floor,13+7*(1-star.shadow),3.4,0,0,TAU);ctx.fill();
      sprite(lights.gold,star.x,star.floor,32,star.shadow*.2);
    }
    if(star&&star.pulse>0){
      const radius=10+(1-star.pulse)*33;
      ctx.strokeStyle=`rgba(225,197,134,${star.pulse*.55})`;ctx.lineWidth=.9;
      ctx.beginPath();ctx.ellipse(star.impactX??star.x,star.floor,radius,radius*.24,0,0,TAU);ctx.stroke();
    }
  }
  function drawStarTrail(){
    if(reducedMotion||!['bounce','reveal','drop'].includes(treeCycle.phase))return;
    for(let i=1;i<=7;i++){
      const progress=treeCycle.phaseProgress-i*(treeCycle.phase==='reveal'?.009:.025);
      if(progress<0)continue;
      const sample={...treeCycle,phaseProgress:progress,progress:treeCycle.phase==='reveal'?ease(progress):treeCycle.progress};
      const point=getStarPose(sample,state);
      sprite(lights.gold,point.x,point.y,4+(1-i/8)*7,(1-i/8)*.34);
    }
  }
  function randomStable(n){return(Math.sin(n*127.1)*43758.5453)%1*.5+.5;}
  function drawGift(x,y,size,kind) {
    const h=size*.76,d=size*.27;
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='#7495ac19';ctx.beginPath();ctx.ellipse(size*.55,3,size*.8,size*.12,0,0,TAU);ctx.fill();
    const front=ctx.createLinearGradient(0,-h,size,0);front.addColorStop(0,kind?'#f5f5ef':'#d4e5ef');front.addColorStop(1,kind?'#e7dfcb':'#b5d0e2');ctx.fillStyle=front;ctx.fillRect(0,-h,size,h);
    ctx.fillStyle=kind?'#d9cfb9':'#a0bdd2';ctx.beginPath();ctx.moveTo(size,-h);ctx.lineTo(size+d,-h-d*.6);ctx.lineTo(size+d,-d*.6);ctx.lineTo(size,0);ctx.closePath();ctx.fill();
    ctx.fillStyle=kind?'#fffdf1':'#edf7ff';ctx.beginPath();ctx.moveTo(0,-h);ctx.lineTo(d,-h-d*.6);ctx.lineTo(size+d,-h-d*.6);ctx.lineTo(size,-h);ctx.closePath();ctx.fill();
    ctx.fillStyle=kind?'#c3a674':'#e7d2a1';ctx.fillRect(size*.45,-h,size*.12,h);ctx.fillRect(0,-h*.57,size,h*.09);
    ctx.strokeStyle=kind?'#bd9d68':'#cdb67e';ctx.lineWidth=1.7;
    for(const side of [-1,1]) {ctx.beginPath();ctx.ellipse(size*.51+side*size*.14,-h-3,size*.15,size*.075,side*.5,0,TAU);ctx.stroke();}
    ctx.restore();
  }
  function drawTree() {
    if(treeCycle.opacity<=.001)return;
    const H=state.treeHeight,t=state.time;
    const front=treeCycle.progress*1.08;
    // Soft interior shade gives the frosted needles depth on a light background.
    ctx.save();ctx.globalAlpha=treeCycle.opacity;
    ctx.beginPath();ctx.rect(0,state.base-front*H,state.w,H*(front+.1));ctx.clip();
    ctx.save();ctx.translate(state.w/2,state.base-H*.42);ctx.scale(.63,1);
    const inside=ctx.createRadialGradient(0,0,0,0,0,H*.47);inside.addColorStop(0,'#84b1cc32');inside.addColorStop(.62,'#afccdf12');inside.addColorStop(1,'#afccdf00');ctx.fillStyle=inside;ctx.fillRect(-H*.5,-H*.5,H,H);ctx.restore();
    ctx.restore();
    ctx.globalAlpha=treeCycle.opacity;
    const trunkHeight=Math.min(.16,front)*H;
    const trunk=ctx.createLinearGradient(state.w*.5-4,0,state.w*.5+4,0);trunk.addColorStop(0,'#b0bec4');trunk.addColorStop(.4,'#f0f2ed');trunk.addColorStop(1,'#a8b8c3');ctx.fillStyle=trunk;ctx.fillRect(state.w*.5-3,state.base+H*.01-trunkHeight,6,trunkHeight);
    ctx.lineWidth=mobile()?.55:.7;ctx.strokeStyle='#759db73d';ctx.beginPath();
    for(const b of branches){if(treeVisibility(Math.max(b.a.y,b.b.y))<.5)continue;const a=project(b.a),c=project(b.b);ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y);}ctx.stroke();
    const shades=['#6b99b7','#8cb0c9','#b5d3e6','#d7eaf5','#ffffff'];
    for(const p of needles) {
      const visibility=treeVisibility(p.y);if(visibility<=.001)continue;
      const q=project(p),s=p.size*H/440;
      ctx.globalAlpha=(.48+(q.z+.35)*.4)*(p.shade===4?.85:1)*visibility;
      ctx.fillStyle=shades[p.shade];
      ctx.fillRect(q.x,q.y,s*.85,s*p.length);
    }
    ctx.globalAlpha=1;
    // Follow the spiral's actual bottom-to-top order; the bright head leads the reveal.
    let prev=null;
    const head=treeCycle.progress*(ribbon.length-1);
    for(let n=0;n<ribbon.length;n++) {
      if(treeCycle.phase==='reveal'&&n>head)break;
      const p=ribbon[n],q=project(p);
      const leading=treeCycle.phase==='reveal'?Math.exp(-Math.pow((head-n)/15,2)):0;
      ctx.globalAlpha=treeCycle.opacity;
      if(prev){ctx.lineWidth=.9+leading*1.2;ctx.strokeStyle=q.z>0?'#e4c17dbf':'#d5bf9180';ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
      if(n%3===0) {
        const flicker=.62+.38*Math.pow(.5+.5*Math.sin(t*5+p.phase),3);
        const size=(q.z>0?13:9)*(H/440)*(1+state.flare*.65+leading*1.9);
        sprite(lights.gold,q.x,q.y,size,(q.z>0?.95:.62)*flicker*treeCycle.opacity);
        ctx.globalAlpha=treeCycle.opacity;
        ctx.fillStyle=q.z>0?'#fff5d6':'#e0cca3';ctx.beginPath();ctx.arc(q.x,q.y,Math.max(.6,H/440*.85),0,TAU);ctx.fill();
      }
      prev=q;
    }
    ctx.globalAlpha=1;
    if(treeCycle.phase==='reveal'){
      const index=Math.min(Math.floor(head),ribbon.length-2),fraction=head-index;
      const a=ribbon[index],b=ribbon[index+1];
      const point=project({x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction,z:a.z+(b.z-a.z)*fraction});
      const intensity=clamp(treeCycle.progress*24,0,1),size=H/440;
      sprite(lights.gold,point.x,point.y,42*size,intensity*.95);
      sprite(lights.white,point.x,point.y,15*size,intensity);
      ctx.strokeStyle=`rgba(255,247,216,${intensity*.9})`;ctx.lineWidth=.8;ctx.beginPath();
      ctx.moveTo(point.x-5*size,point.y);ctx.lineTo(point.x+5*size,point.y);
      ctx.moveTo(point.x,point.y-7*size);ctx.lineTo(point.x,point.y+7*size);ctx.stroke();
    }
    const ordered=ornaments.map(o=>({...o,p:project(o)})).sort((a,b)=>a.p.z-b.p.z);
    for(const o of ordered) {
      const visibility=treeVisibility(o.y);if(visibility<=.001)continue;
      const s=o.size*H*2.4;
      ctx.globalAlpha=visibility;
      ctx.strokeStyle='#b5a78680';ctx.lineWidth=.55;ctx.beginPath();ctx.moveTo(o.p.x,o.p.y-s*.6);ctx.lineTo(o.p.x,o.p.y-s*.22);ctx.stroke();
      sprite(pearls[o.kind],o.p.x,o.p.y,s,(o.p.z<-.09?.62:1)*visibility);
    }
    for(let n=0;n<42;n++) {
      const p=needles[(n*163)%needles.length],visibility=treeVisibility(p.y);if(visibility<=.001)continue;
      const q=project(p);
      const flicker=Math.pow(Math.max(0,Math.sin(t*.8+p.twinkle)),6);
      sprite(lights[n%4===0?'gold':'white'],q.x,q.y,(8+flicker*8)*H/440,(.3+flicker*.65)*visibility);
      ctx.globalAlpha=visibility;
      if(flicker>.85){ctx.strokeStyle='#ffffffdd';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(q.x-3,q.y);ctx.lineTo(q.x+3,q.y);ctx.moveTo(q.x,q.y-3);ctx.lineTo(q.x,q.y+3);ctx.stroke();}
    }
    ctx.globalAlpha=1;
    if(state.flare>.01) {
      const y=state.top+H*.46;ctx.save();ctx.globalCompositeOperation='screen';sprite(lights.gold,state.w*.5,y,H*1.15,state.flare*.16*treeCycle.opacity);ctx.restore();
      const waveY=state.flare*1.15-.08;
      if(waveY>0&&waveY<1)for(let n=0;n<64;n++){
        const angle=n/64*TAU,r=Math.pow(1-waveY,.86)*.36;
        const q=project({x:Math.cos(angle)*r,y:waveY,z:Math.sin(angle)*r});
        sprite(lights[n%3?'gold':'white'],q.x,q.y,11*H/440,state.flare*.7*treeVisibility(waveY));
      }
    }
    if(!reducedMotion)for(let n=0;n<(mobile()?14:22);n++){
      const y=(t*.032+n*.073)%1,angle=y*TAU*2.5+t*.17;
      const r=Math.pow(1-y,.85)*.39+.012;
      const q=project({x:Math.cos(angle)*r,y,z:Math.sin(angle)*r});
      const opacity=Math.sin(y*Math.PI)*(.45+Math.sin(t+n)*.15);
      sprite(lights[n%3?'ice':'gold'],q.x,q.y,(8+Math.sin(t+n)*2)*H/440,opacity*treeVisibility(y));
    }
    ctx.globalAlpha=clamp(treeCycle.progress*9,0,1)*treeCycle.opacity;
    drawGift(state.w*.5-H*.26,state.base+H*.014,H*.098,false);
    drawGift(state.w*.5+H*.17,state.base+H*.018,H*.076,true);
    drawGift(state.w*.5+H*.245,state.base+H*.023,H*.053,false);
    ctx.globalAlpha=1;
  }
  function drawAtmosphere(dt) {
    if(!state.snow)return;
    for(const flake of snowflakes) {
      if(!reducedMotion){flake.y+=flake.speed*dt;flake.x+=(flake.drift+Math.sin(state.time*.4+flake.phase)*3)*dt;if(flake.y>state.h+5){flake.y=-5;flake.x=random(0,state.w);}if(flake.x<-10)flake.x=state.w+5;if(flake.x>state.w+10)flake.x=-5;}
      ctx.fillStyle=`rgba(255,255,255,${flake.opacity})`;ctx.beginPath();ctx.arc(flake.x,flake.y,flake.r,0,TAU);ctx.fill();
      if(flake.r>1.7){ctx.strokeStyle=`rgba(151,178,199,${flake.opacity*.17})`;ctx.lineWidth=.5;ctx.stroke();}
    }
  }
  function drawFrame(now,force=false) {
    if(!force)requestAnimationFrame(drawFrame);
    if(document.hidden)return;
    if(!force&&now-state.lastFrame<(reducedMotion?48:mobile()?30:20))return;
    const elapsed=state.lastFrame?Math.max(0,(now-state.lastFrame)/1000):0;
    const dt=Math.min(elapsed,.05);state.lastFrame=now;
    if(!reducedMotion)state.time+=elapsed;
    state.treeTime+=Math.min(elapsed,.1);
    state.yaw+=(state.pointer*.19+Math.sin(state.time*.13)*.2-state.yaw)*.025;
    state.cos=Math.cos(state.yaw);state.sin=Math.sin(state.yaw);
    updateTreeCycle();
    state.flare=Math.max(0,state.flare-dt*.28);
    ctx.clearRect(0,0,state.w,state.h);
    drawStarfield();drawGround();drawTree();drawStarTrail();drawAtmosphere(dt);
  }
  let resizeFrame;
  function scheduleResize(){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize);}
  addEventListener('resize',scheduleResize);
  if('ResizeObserver' in window)new ResizeObserver(scheduleResize).observe(world);
  if(document.fonts)document.fonts.ready.then(scheduleResize);
  world.addEventListener('pointermove',(event)=>{if(event.pointerType==='mouse')state.pointer=(event.clientX/state.w-.5)*2;},{passive:true});
  world.addEventListener('pointerleave',()=>{state.pointer=0;});

  let toastTimer;
  function toast(message) {
    const node=$('#toast');node.textContent=message;node.classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('visible'),4200);
  }
  function burst(originX=state.w*.5,originY=state.top) {
    state.flare=1;
    if(reducedMotion){drawFrame(performance.now(),true);return;}
    const layer=$('#burst-layer');
    for(let n=0;n<(mobile()?30:48);n++) {
      const particle=document.createElement('i');particle.className='burst-piece';
      const angle=random(0,TAU),reach=random(55,mobile()?210:330),duration=random(1800,3000);
      particle.style.cssText=`--sx:${originX}px;--sy:${originY}px;--size:${random(4,11)}px;--color:${choose(['#e3c382','#96bdd7','#fff','#c1d9ea'])};--dx:${Math.cos(angle)*reach}px;--dy:${Math.sin(angle)*reach+100}px;--rotate:${random(-160,160)}deg;--time:${duration}ms`;
      layer.append(particle);setTimeout(()=>particle.remove(),duration+100);
    }
  }
  const wishLanesDesktop=[{x:26,y:43},{x:75,y:57},{x:21,y:68},{x:81,y:41},{x:23,y:57},{x:74,y:74}];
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
    const minY=(intro.offsetTop+intro.offsetHeight+halfHeight+32)/state.h*100;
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
