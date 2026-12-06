(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const VERTEX = `
    precision highp float;
    attribute vec3 aPosition;
    attribute vec4 aMeta;
    uniform vec2 uResolution;
    uniform vec4 uScene;
    uniform vec4 uMotion;
    uniform vec2 uQuality;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    void main() {
      float time=uMotion.x, yaw=uMotion.y, dissolve=uMotion.z, flare=uMotion.w;
      float H=uScene.x, base=uScene.y, progress=uScene.z, opacity=uScene.w;
      float kind=aMeta.z, seed=aMeta.y;
      vec3 p=aPosition;
      float alpha=1.0, energy=1.0;
      vSpark=0.0;
      vColor=mix(vec3(1.0,.20,.51),vec3(1.0,.72,.87),fract(seed*73.71));
      if(kind<1.5 || kind>3.5) {
        float front=1.0-smoothstep(0.0,.17,progress-p.y);
        float angle=front*1.65+dissolve*(1.0+seed*3.0);
        p.xz=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p.xz;
        p.xz*=1.0+front*.16+dissolve*.9;
        p.y+=dissolve*(seed-.35)*.35-front*.025;
        p.x+=sin(seed*113.0+time*.7)*.0016;
        p.z+=cos(seed*91.0+time*.6)*.0016;
        alpha=(1.0-smoothstep(progress-.012,progress+.025,aPosition.y))*opacity;
        energy=1.15+.55*pow(.5+.5*sin(time*1.25+seed*173.0),3.0);
        energy+=exp(-pow((progress-aPosition.y)/.04,2.0))*1.5;
        if(kind>.5 && kind<1.5) {
          vColor=mix(vec3(1.0,.38,.68),vec3(1.0,.91,.95),fract(seed*31.0));
          energy=1.08+.28*sin(time*2.0+seed*23.0);
          energy+=exp(-pow((progress-aPosition.y)/.06,2.0))*1.8;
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
      float perspective=3.4/(3.4-q.z);
      vec2 pixel=vec2(uQuality.y,base-H*.5)+vec2(q.x,-(q.y-.5)+q.z*.16)*H*perspective;
      gl_Position=vec4(pixel.x/uResolution.x*2.0-1.0,1.0-pixel.y/uResolution.y*2.0,0.0,1.0);
      float depth=.34+.66*smoothstep(-.35,.35,q.z);
      vAlpha=alpha*energy*depth*(1.0+flare*.65);
      gl_PointSize=clamp(aMeta.x*uQuality.x*H/450.0*perspective,1.0,38.0*uQuality.x);
    }
  `;
  const FRAGMENT = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    void main() {
      vec2 p=gl_PointCoord*2.0-1.0;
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
        const y=.025+(1-Math.sqrt(1-n/ribbonCount))*.96;
        const a=y*Math.PI*8.2+.7;
        const spread=(rand()-.5)*.012;
        const r=Math.pow(1-y,.88)*.348+.005+spread;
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
      this.uniforms={};for(const name of ['uResolution','uScene','uMotion','uQuality'])this.uniforms[name]=gl.getUniformLocation(program,name);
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
    draw(scene,cycle,gentle=false) {
      if(this.lost)return;
      if(!this.gl){this.drawFallback(scene,cycle,gentle);return;}
      const gl=this.gl,u=this.uniforms;
      gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
      gl.uniform2f(u.uResolution,this.width,this.height);
      gl.uniform4f(u.uScene,scene.treeHeight,scene.base,cycle.progress,cycle.opacity);
      gl.uniform4f(u.uMotion,gentle?0:scene.time,scene.yaw,cycle.phase==='vanish'?1-cycle.opacity:0,scene.flare);
      gl.uniform2f(u.uQuality,this.dpr,scene.cx??scene.w*.5);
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
      for(let i=0;i<data.length;i+=7*4) {
        const kind=data[i+5],y=data[i+1];
        if(kind===3||((kind<1.5||kind>3.5)&&(y>cycle.progress||cycle.opacity<.01)))continue;
        const q=this.project({x:data[i],y,z:data[i+2]},scene);
        const size=Math.max(2,data[i+3]*scene.treeHeight/450*1.5);
        c.globalAlpha=kind===2?.25:cycle.opacity*(.35+.4*(.5+.5*Math.sin((gentle?0:scene.time)+data[i+4]*23)));
        c.drawImage(this.texture,q.x-size*.5,q.y-size*.5,size,size);
      }
      c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
  }
  window.ChristmasParticles=ChristmasParticles;
})();
