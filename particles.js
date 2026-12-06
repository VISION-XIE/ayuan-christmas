(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const hash=n=>{const v=Math.sin(n)*43758.5453;return v-Math.floor(v);};
  const VERTEX = `
    precision highp float;
    attribute vec3 aPosition;
    attribute vec4 aMeta;
    uniform vec2 uResolution;
    uniform vec4 uScene;
    uniform vec4 uMotion;
    uniform vec2 uQuality;
    uniform vec2 uTransition;
    uniform vec2 uOrigin;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    varying float vStreak;
    varying vec2 vAxis;
    float hash(float n) { return fract(sin(n)*43758.5453); }
    vec3 burstOrigin(vec3 p,float seed) {
      p.x+=sin(seed*113.0+uOrigin.y*.7)*.0016;
      p.z+=cos(seed*91.0+uOrigin.y*.6)*.0016;
      float c=cos(uOrigin.x),s=sin(uOrigin.x);
      return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);
    }
    vec3 impulse(float seed,float height) {
      float group=floor(hash(seed*19.13+1.7)*13.0);
      float angle=hash(group*7.31+2.1)*6.2831853+(hash(seed*31.1)-.5)*1.25+uOrigin.x*.37;
      float speed=(.38+1.12*pow(hash(seed*11.7+5.0),.65))*(.70+.35*hash(group*13.7));
      float spread=clamp(uResolution.x/uScene.x*.65,.62,1.25);
      return vec3(cos(angle)*speed*spread,.08+.88*hash(seed*91.7)+(height-.45)*.45,sin(angle)*speed*.66-.08);
    }
    float collisionTime(vec3 origin,vec3 velocity) {
      return (velocity.y+sqrt(velocity.y*velocity.y+6.2*(origin.y+.024)))/3.1;
    }
    vec3 ballistic(vec3 origin,vec3 velocity,float time) {
      float hit=collisionTime(origin,velocity);
      if(time<hit)return origin+velocity*time-vec3(0.0,1.55*time*time,0.0);
      float rest=time-hit,slide=.18*(1.0-exp(-rest*5.0));
      return vec3(origin.x+velocity.x*(hit+slide),-.024+abs(sin(rest*10.0))*exp(-rest*9.0)*.02,origin.z+velocity.z*(hit+slide));
    }
    vec3 landing(vec3 p,float seed) {
      vec3 origin=burstOrigin(p,seed);
      return ballistic(origin,impulse(seed,p.y),2.35);
    }
    void main() {
      float time=uMotion.x, yaw=uMotion.y, flare=uMotion.w;
      float H=uScene.x, base=uScene.y, progress=uScene.z, opacity=uScene.w;
      float kind=aMeta.z, seed=aMeta.y;
      vec3 p=aPosition;
      float alpha=1.0, energy=1.0;
      vSpark=0.0;
      vStreak=0.0;vAxis=vec2(0.0,1.0);
      vColor=mix(vec3(1.0,.20,.51),vec3(1.0,.72,.87),fract(seed*73.71));
      if(kind<1.5 || kind>3.5) {
        p.x+=sin(seed*113.0+time*.7)*.0016;
        p.z+=cos(seed*91.0+time*.6)*.0016;
        energy=1.15+.55*pow(.5+.5*sin(time*1.25+seed*173.0),3.0);
        if(uTransition.x>2.5 && uTransition.x<3.5)energy+=exp(-pow((uTransition.y-.82)/.16,2.0))*.65;
        if(kind>.5 && kind<1.5) {
          vColor=mix(vec3(1.0,.38,.68),vec3(1.0,.91,.95),fract(seed*31.0));
          energy=1.08+.28*sin(time*2.0+seed*23.0);
          if(uTransition.x>2.5 && uTransition.x<3.5)energy+=exp(-pow((uTransition.y-.86)/.14,2.0));
        }
        if(kind>3.5) {
          energy=pow(max(0.0,sin(time*.95+seed*107.0)),12.0)*1.9+.025;
          vColor=vec3(1.0,.93,.96);vSpark=1.0;
        }
      } else if(kind<2.5) {
        float angle=time*.045+seed*.25;
        p.xz=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p.xz;
        alpha=.24+.38*opacity;
        energy=.58+.42*sin(seed*79.0+time*.65);
        vColor=mix(vec3(.69,.33,.64),vec3(1.0,.70,.85),fract(seed*91.0));
        if(uTransition.x>.5 && uTransition.x<1.5){
          float wave=clamp(uTransition.y/.28,0.0,1.0);
          p.xz*=1.0+wave*3.5;
          alpha*=1.0-smoothstep(.08,.28,uTransition.y);
          energy*=2.2;
        }
      } else {
        float y=fract(p.y+time*.026);
        float angle=seed*93.0+time*.12;
        float radius=(1.0-y)*.43+.06+aMeta.w*.10;
        p=vec3(cos(angle)*radius,y,sin(angle)*radius);
        alpha=sin(y*3.14159265)*(.15+.36*opacity);
        vColor=vec3(1.0,.69,.83);
      }
      float c=cos(yaw), s=sin(yaw);
      vec3 q=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);
      float formed=1.0;
      if(kind<1.5 || kind>3.5) {
        vec3 tree=q, origin=burstOrigin(aPosition,seed), velocity=impulse(seed,aPosition.y);
        vec3 groundPoint=landing(aPosition,seed);
        if(uTransition.x>.5 && uTransition.x<1.5) {
          float t=uTransition.y*2.35,hit=collisionTime(origin,velocity);
          q=ballistic(origin,velocity,t);
          formed=1.0-smoothstep(0.0,1.0,uTransition.y);
          vStreak=(1.0-smoothstep(hit,hit+.30,t))*.95;
          vAxis=normalize(vec2(velocity.x,-velocity.y+3.1*min(t,hit))+vec2(.0001));
          energy*=1.0+exp(-uTransition.y*22.0)*1.4;
        } else if(uTransition.x>1.5 && uTransition.x<2.5) {
          q=groundPoint;formed=0.0;
        } else if(uTransition.x>2.5 && uTransition.x<3.5) {
          float delay=hash(seed*21.7+4.0)*.09;
          float t=clamp((uTransition.y-delay)/(1.0-delay),0.0,1.0),s=1.0-t;
          float az=hash(seed*71.9+3.0)*6.2831853,v=hash(seed*41.3+5.0)*2.0-1.0;
          float radius=.30+.40*hash(seed*33.1),horizontal=sqrt(max(0.0,1.0-v*v));
          vec3 approach=vec3(cos(az)*horizontal,v,sin(az)*horizontal)*radius;
          vec2 tangent=normalize(vec2(-groundPoint.z,groundPoint.x)+vec2(.0001))*(hash(seed*67.0)-.5)*.70;
          vec3 controlA=vec3(groundPoint.x*.90+tangent.x,tree.y+.45+.25*hash(seed*9.3),groundPoint.z*.90+tangent.y);
          vec3 controlB=tree+approach;
          q=s*s*s*groundPoint+3.0*s*s*t*controlA+3.0*s*t*t*controlB+t*t*t*tree;
          vec3 direction=3.0*s*s*(controlA-groundPoint)+6.0*s*t*(controlB-controlA)+3.0*t*t*(tree-controlB);
          formed=t*t*(3.0-2.0*t);vStreak=sin(t*3.14159265)*.90;
          vAxis=normalize(vec2(direction.x,-direction.y)+vec2(.0001));
        }
        float groundEnergy=.96+.32*pow(.5+.5*sin(time*1.1+seed*173.0),3.0);
        energy=mix(groundEnergy,energy,formed);
        alpha=mix(.90,1.0,formed);
        float group=floor(hash(seed*19.13+1.7)*13.0);
        float scatteredWeight=(.32+.68*pow(hash(seed*77.3+2.0),1.4))*(.65+.35*hash(group*4.31));
        alpha*=mix(scatteredWeight,1.0,formed);
        vColor=mix(vec3(1.0,.40,.72),vColor,formed);
        if(kind>3.5) {energy*=.4+pow(max(0.0,sin(time*.95+seed*107.0)),12.0);}
        if(kind>.5 && kind<1.5){
          if(uTransition.x>2.5 && uTransition.x<3.5)alpha*=1.0-formed;
          else if(uTransition.x>3.5){
            float head=.025+progress*.975;
            alpha*=1.0-smoothstep(head+.002,head+.012,aPosition.y);
            if(uTransition.x>4.5)alpha*=smoothstep(0.0,1.0,uTransition.y);
            energy+=exp(-pow((aPosition.y-head)/.018,2.0))*1.8;
          }
        }
      }
      float perspective=3.4/(3.4-q.z);
      vec2 pixel=vec2(uQuality.y,base-H*.5)+vec2(q.x,-(q.y-.5)+q.z*.16)*H*perspective;
      gl_Position=vec4(pixel.x/uResolution.x*2.0-1.0,1.0-pixel.y/uResolution.y*2.0,0.0,1.0);
      float depth=.34+.66*smoothstep(-.35,.35,q.z);
      if(kind<1.5 || kind>3.5)depth=mix(.80,depth,formed);
      vAlpha=alpha*energy*depth*(1.0+flare*.65)*(1.0+vStreak*.8);
      gl_PointSize=clamp(aMeta.x*uQuality.x*H/450.0*perspective*mix(1.08,1.0,formed)*(1.0+vStreak*.65),1.0,38.0*uQuality.x);
    }
  `;
  const FRAGMENT = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    varying float vStreak;
    varying vec2 vAxis;
    void main() {
      vec2 p=gl_PointCoord*2.0-1.0;
      vec2 axis=normalize(vAxis);
      p=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x))*mix(1.0,2.2,vStreak));
      float r2=dot(p,p);
      if(r2>1.0)discard;
      float glow=exp(-r2*3.5)*.38+exp(-r2*12.0)*.95;
      float rays=pow(max(0.0,1.0-abs(p.x)),32.0)*pow(max(0.0,1.0-abs(p.y)),1.8);
      rays+=pow(max(0.0,1.0-abs(p.y)),32.0)*pow(max(0.0,1.0-abs(p.x)),1.8);
      glow=mix(glow,glow*.55+rays*.75,vSpark);
      gl_FragColor=vec4(vColor,clamp(glow*vAlpha,0.0,1.0));
    }
  `;

  class ChristmasParticles {
    constructor(canvas) {
      this.canvas=canvas;this.lost=false;this.width=0;this.height=0;
      this.count=this.budget(innerWidth);
      this.data=this.build(this.count);
      try {
        this.gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,powerPreference:'high-performance'});
        if(this.gl)this.initialize();
      } catch(error) { this.gl=null; }
      if(!this.gl){
        this.ctx=canvas.getContext('2d');
        if(!this.ctx){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);this.canvas=canvas=replacement;this.ctx=canvas.getContext('2d');}
        this.texture=this.makeTexture();
      }
      canvas.dataset.renderer=this.gl?'webgl':'canvas';
      canvas.dataset.particles=String(this.data.length/7);
      canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.lost=true;});
      canvas.addEventListener('webglcontextrestored',()=>{this.initialize();this.resize(this.width,this.height);this.lost=false;});
    }
    budget(width) { return width<=700?(navigator.hardwareConcurrency<=4?16000:28000):52000; }
    ribbonPoint(progress) {
      const y=.025+progress*.975,angle=y*Math.PI*8.2+.7;
      const t=Math.max(0,Math.min(1,(y-.955)/.045)),taper=1-t*t*(3-2*t);
      const radius=(Math.pow(Math.max(0,1-y),.88)*.348+.005)*taper;
      return {x:Math.cos(angle)*radius,y,z:Math.sin(angle)*radius};
    }
    build(count) {
      const points=[];
      let seed=4012;
      const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      const push=(x,y,z,size,kind,extra=0)=>points.push(x,y,z,size,rand(),kind,extra);
      for(let n=0;n<count;n++) {
        const y=.018+(1-Math.sqrt(rand()))*.972;
        const scallop=.78+.22*Math.pow(.5+.5*Math.cos(y*TAU*17),2);
        const radius=Math.pow(1-y,.88)*.354*scallop;
        const r=radius*(n%5===0?Math.sqrt(rand())*.88:.86+rand()*.17);
        const a=rand()*TAU;
        push(Math.cos(a)*r,y+(rand()-.5)*.012,Math.sin(a)*r,2.3+Math.pow(rand(),2)*2.6,0);
      }
      const ribbonCount=Math.round(count*.16);
      for(let n=0;n<ribbonCount;n++) {
        const point=this.ribbonPoint(1-Math.sqrt(1-n/ribbonCount)),y=point.y;
        const a=y*Math.PI*8.2+.7;
        const spread=(rand()-.5)*.012;
        const t=Math.max(0,Math.min(1,(y-.955)/.045)),taper=1-t*t*(3-2*t);
        const r=Math.hypot(point.x,point.z)+spread*taper;
        push(Math.cos(a)*r,y+(rand()-.5)*.009,Math.sin(a)*r,2.5+rand()*4.2,1);
      }
      const groundCount=Math.round(count*.12);
      for(let n=0;n<groundCount;n++) {
        const a=rand()*TAU;
        const ring=n%3===0;
        const r=ring?(.43+(n%2)*.07)+(rand()-.5)*.005:Math.pow(rand(),.58)*.62;
        push(Math.cos(a)*r,-.018+(rand()-.5)*.008,Math.sin(a)*r,1.5+rand()*3,2);
      }
      for(let n=0;n<180;n++)push(0,rand(),0,2+rand()*5,3,rand());
      for(let n=0;n<160;n++) {
        const y=.06+rand()*.90,a=rand()*TAU,r=Math.pow(1-y,.88)*.35;
        push(Math.cos(a)*r,y,Math.sin(a)*r,9+rand()*13,4);
      }
      return new Float32Array(points);
    }
    initialize() {
      const gl=this.gl;
      const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));return shader;};
      const program=gl.createProgram();
      gl.attachShader(program,compile(gl.VERTEX_SHADER,VERTEX));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,FRAGMENT));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      this.program=program;gl.useProgram(program);
      this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.data,gl.STATIC_DRAW);
      for(const [name,size,offset] of [['aPosition',3,0],['aMeta',4,12]]) {
        const location=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,28,offset);
      }
      this.uniforms={};for(const name of ['uResolution','uScene','uMotion','uQuality','uTransition','uOrigin'])this.uniforms[name]=gl.getUniformLocation(program,name);
      gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.clearColor(0,0,0,0);
    }
    resize(width,height) {
      this.width=width;this.height=height;
      const budget=this.budget(width);
      if(budget!==this.count){
        this.count=budget;this.data=this.build(budget);
        if(this.gl){this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.buffer);this.gl.bufferData(this.gl.ARRAY_BUFFER,this.data,this.gl.STATIC_DRAW);}
        this.canvas.dataset.particles=String(this.data.length/7);
      }
      this.dpr=Math.min(devicePixelRatio||1,width<=700?1.5:1.8);
      this.canvas.width=Math.round(width*this.dpr);this.canvas.height=Math.round(height*this.dpr);
      if(this.gl)this.gl.viewport(0,0,this.canvas.width,this.canvas.height);
      else this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
    }
    project(point,scene,yaw=scene.yaw) {
      const c=Math.cos(yaw),s=Math.sin(yaw),x=point.x*c-point.z*s,z=point.x*s+point.z*c;
      const perspective=3.4/(3.4-z),H=scene.treeHeight;
      return {x:(scene.cx??scene.w*.5)+x*H*perspective,y:scene.base-H*.5+(-(point.y-.5)+z*.16)*H*perspective,z};
    }
    burstOrigin(point,seed,scene) {
      const time=scene.scatterTime??scene.time,yaw=scene.scatterYaw??scene.yaw;
      const x=point.x+Math.sin(seed*113+time*.7)*.0016,z=point.z+Math.cos(seed*91+time*.6)*.0016;
      return {x:x*Math.cos(yaw)-z*Math.sin(yaw),y:point.y,z:x*Math.sin(yaw)+z*Math.cos(yaw)};
    }
    impulse(seed,height,scene) {
      const group=Math.floor(hash(seed*19.13+1.7)*13),yaw=scene.scatterYaw??scene.yaw;
      const angle=hash(group*7.31+2.1)*TAU+(hash(seed*31.1)-.5)*1.25+yaw*.37;
      const speed=(.38+1.12*Math.pow(hash(seed*11.7+5),.65))*(.70+.35*hash(group*13.7));
      const spread=Math.max(.62,Math.min(1.25,scene.w/scene.treeHeight*.65));
      return {x:Math.cos(angle)*speed*spread,y:.08+.88*hash(seed*91.7)+(height-.45)*.45,z:Math.sin(angle)*speed*.66-.08};
    }
    collisionTime(origin,velocity) { return (velocity.y+Math.sqrt(velocity.y*velocity.y+6.2*(origin.y+.024)))/3.1; }
    ballistic(origin,velocity,time) {
      const hit=this.collisionTime(origin,velocity);
      if(time<hit)return {x:origin.x+velocity.x*time,y:origin.y+velocity.y*time-1.55*time*time,z:origin.z+velocity.z*time};
      const rest=time-hit,slide=.18*(1-Math.exp(-rest*5));
      return {x:origin.x+velocity.x*(hit+slide),y:-.024+Math.abs(Math.sin(rest*10))*Math.exp(-rest*9)*.02,z:origin.z+velocity.z*(hit+slide)};
    }
    landing(point,seed,scene) {
      return this.ballistic(this.burstOrigin(point,seed,scene),this.impulse(seed,point.y,scene),2.35);
    }
    transitionPoint(point,seed,scene,cycle) {
      const clamp=n=>Math.max(0,Math.min(1,n)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
      const tree=this.burstOrigin(point,seed,{...scene,scatterYaw:scene.yaw,scatterTime:scene.time});
      const origin=this.burstOrigin(point,seed,scene),velocity=this.impulse(seed,point.y,scene),ground=this.landing(point,seed,scene);
      let q={...tree},formed=1,flight=0;
      if(cycle.phase==='vanish') {
        const t=cycle.phaseProgress*2.35,hit=this.collisionTime(origin,velocity);
        q=this.ballistic(origin,velocity,t);formed=1-smooth(0,1,cycle.phaseProgress);flight=(1-smooth(hit,hit+.30,t))*.95;
      } else if(['bounce','drop'].includes(cycle.phase)) {
        q=ground;formed=0;
      } else if(cycle.phase==='gather') {
        const delay=hash(seed*21.7+4)*.09,t=clamp(((cycle.phaseProgress??cycle.progress)-delay)/(1-delay)),s=1-t;
        const az=hash(seed*71.9+3)*TAU,v=hash(seed*41.3+5)*2-1,radius=.30+.40*hash(seed*33.1),horizontal=Math.sqrt(Math.max(0,1-v*v));
        const approach={x:Math.cos(az)*horizontal*radius,y:v*radius,z:Math.sin(az)*horizontal*radius};
        const tangentX=-ground.z+.0001,tangentZ=ground.x+.0001,length=Math.hypot(tangentX,tangentZ),turn=(hash(seed*67)-.5)*.70;
        const a={x:ground.x*.9+tangentX/length*turn,y:tree.y+.45+.25*hash(seed*9.3),z:ground.z*.9+tangentZ/length*turn};
        const b={x:tree.x+approach.x,y:tree.y+approach.y,z:tree.z+approach.z};
        for(const key of ['x','y','z'])q[key]=s*s*s*ground[key]+3*s*s*t*a[key]+3*s*t*t*b[key]+t*t*t*tree[key];
        formed=t*t*(3-2*t);flight=Math.sin(t*Math.PI)*.90;
      }
      return {point:q,formed,flight};
    }
    ribbonVisibility(height,formed,cycle) {
      const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
      if(cycle.phase==='gather')return 1-formed;
      if(cycle.phase==='launch'||cycle.phase==='reveal'){
        const head=.025+(cycle.phase==='reveal'?cycle.progress:0)*.975;
        return (1-smooth(head+.002,head+.012,height))*(cycle.phase==='launch'?smooth(0,1,cycle.phaseProgress):1);
      }
      return 1;
    }
    draw(scene,cycle,gentle=false) {
      if(this.lost)return;
      if(this.canvas.dataset.phase!==cycle.phase)this.canvas.dataset.phase=cycle.phase;
      if(!this.gl){this.drawFallback(scene,cycle,gentle);return;}
      const gl=this.gl,u=this.uniforms;
      gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
      gl.uniform2f(u.uResolution,this.width,this.height);
      gl.uniform4f(u.uScene,scene.treeHeight,scene.base,cycle.progress,cycle.opacity);
      gl.uniform4f(u.uMotion,gentle?0:scene.time,scene.yaw,0,scene.flare);
      gl.uniform2f(u.uQuality,this.dpr,scene.cx??scene.w*.5);
      const mode=cycle.phase==='vanish'?1:['drop','bounce'].includes(cycle.phase)?2:cycle.phase==='gather'?3:cycle.phase==='reveal'?4:cycle.phase==='launch'?5:0;
      gl.uniform2f(u.uTransition,mode,cycle.phaseProgress||0);
      gl.uniform2f(u.uOrigin,scene.scatterYaw??0,scene.scatterTime??0);
      gl.drawArrays(gl.POINTS,0,this.data.length/7);
    }
    makeTexture() {
      const c=document.createElement('canvas');c.width=c.height=32;
      const ctx=c.getContext('2d'),g=ctx.createRadialGradient(16,16,0,16,16,16);
      g.addColorStop(0,'#fff5fc');g.addColorStop(.18,'#ffb5d8dd');g.addColorStop(1,'#f57bbc00');ctx.fillStyle=g;ctx.fillRect(0,0,32,32);return c;
    }
    drawFallback(scene,cycle,gentle) {
      const c=this.ctx;c.clearRect(0,0,this.width,this.height);c.globalCompositeOperation='lighter';
      const data=this.data;
      for(let i=0;i<data.length;i+=7*(scene.w<=700?8:6)) {
        const kind=data[i+5],y=data[i+1];
        if(kind===3)continue;
        const body=kind<1.5||kind>3.5;
        const motion=body?this.transitionPoint({x:data[i],y,z:data[i+2]},data[i+4],scene,cycle):null;
        const q=this.project(motion?motion.point:{x:data[i],y,z:data[i+2]},scene,motion?0:scene.yaw);
        const size=Math.max(2,data[i+3]*scene.treeHeight/450*(motion?1.1+motion.formed*.4:1.5));
        c.globalAlpha=kind===2?.25:.45+.25*(.5+.5*Math.sin((gentle?0:scene.time)+data[i+4]*23));
        if(motion){const seed=data[i+4],group=Math.floor(hash(seed*19.13+1.7)*13),weight=(.32+.68*Math.pow(hash(seed*77.3+2),1.4))*(.65+.35*hash(group*4.31));c.globalAlpha*=weight+(1-weight)*motion.formed;}
        if(kind===1)c.globalAlpha*=this.ribbonVisibility(y,motion.formed,cycle);
        c.drawImage(this.texture,q.x-size*.5,q.y-size*.5,size,size);
      }
      c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
  }
  window.ChristmasParticles=ChristmasParticles;
})();
