(() => {
  const curveCanvas = document.querySelector('#curveCanvas');
  const glCanvas = document.querySelector('#glCanvas');
  const curveCtx = curveCanvas.getContext('2d');
  const gl = glCanvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) { document.querySelector('.scene-wrap').innerHTML = '<p style="padding:30px;color:#666">此浏览器不支持 WebGL 2.0。</p>'; return; }

  // Three cubic Bezier spans form a vase profile. Adjacent spans share endpoints.
  let points = [
    [0.16,0.04],[0.35,0.04],[0.49,0.12],[0.47,0.28],
    [0.45,0.44],[0.27,0.48],[0.30,0.65],
    [0.33,0.82],[0.25,0.96],[0.16,0.97]
  ];
  let method = 'bernstein', curveMode = 'bezier', subdivisions = 48, selected = 4, addMode = false, wire = false;
  let yaw = -0.55, pitch = 0.14, zoom = 3.25, dragPoint = -1, orbiting = false, lastX = 0, lastY = 0;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

  function resizeCanvas(canvas, ctx) {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width*dpr)), h = Math.max(1, Math.round(r.height*dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; if(ctx) ctx.setTransform(dpr,0,0,dpr,0,0); }
    return [r.width,r.height,dpr];
  }
  function curveSegments() {
    // Store shared endpoints only once: segments are [0..3], [3..6], [6..9]...
    const result=[]; for(let i=0;i+3<points.length;i+=3) result.push(points.slice(i,i+4)); return result;
  }
  function bernstein(cp,t) {
    const n=cp.length-1; let x=0,y=0;
    for(let i=0;i<=n;i++) { let c=1; for(let j=1;j<=i;j++) c=c*(n-j+1)/j; const b=c*Math.pow(1-t,n-i)*Math.pow(t,i); x+=cp[i][0]*b; y+=cp[i][1]*b; }
    return [x,y];
  }
  function casteljau(cp,t) { let q=cp.map(p=>p.slice()); for(let k=q.length-1;k>0;k--) for(let i=0;i<k;i++) q[i]=[q[i][0]*(1-t)+q[i+1][0]*t,q[i][1]*(1-t)+q[i+1][1]*t]; return q[0]; }
  function evalCurve(cp,t) { return method==='bernstein'?bernstein(cp,t):casteljau(cp,t); }
  function catmullRom(p0,p1,p2,p3,t) {
    const t2=t*t,t3=t2*t;
    return [0,1].map(k=>0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3));
  }
  function profileSamples() {
    const out=[];
    if(curveMode==='catmull') {
      for(let i=0;i<points.length-1;i++) {
        const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];
        for(let j=0;j<=subdivisions;j++) { if(i&&j===0)continue; const p=catmullRom(p0,p1,p2,p3,j/subdivisions);out.push([Math.max(.025,p[0]),p[1]]); }
      }
      return out;
    }
    curveSegments().forEach((cp,s)=>{for(let j=0;j<=subdivisions;j++){if(s&&j===0)continue;const p=evalCurve(cp,j/subdivisions);out.push([Math.max(.025,p[0]),p[1]]);}}); return out;
  }
  function drawCurve() {
    const [w,h]=resizeCanvas(curveCanvas,curveCtx), ctx=curveCtx; ctx.clearRect(0,0,w,h);
    const pad={l:38,r:20,t:31,b:30}, sx=w-pad.l-pad.r, sy=h-pad.t-pad.b;
    const X=x=>pad.l+x*sx, Y=y=>h-pad.b-y*sy;
    ctx.strokeStyle='#e8eeeb';ctx.lineWidth=1;
    for(let i=0;i<=4;i++){const x=pad.l+sx*i/4,y=pad.t+sy*i/4;ctx.beginPath();ctx.moveTo(x,pad.t);ctx.lineTo(x,h-pad.b);ctx.stroke();ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();}
    ctx.strokeStyle='#cbd7d1';ctx.beginPath();ctx.moveTo(X(0),Y(0));ctx.lineTo(X(.58),Y(0));ctx.moveTo(X(0),Y(0));ctx.lineTo(X(0),Y(1));ctx.stroke();
    // Control polygon per cubic span.
    curveSegments().forEach(cp=>{ctx.beginPath();cp.forEach((p,i)=>i?ctx.lineTo(X(p[0]),Y(p[1])):ctx.moveTo(X(p[0]),Y(p[1])));ctx.strokeStyle='#b8c9c0';ctx.setLineDash([4,4]);ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);});
    ctx.beginPath();profileSamples().forEach((p,i)=>i?ctx.lineTo(X(p[0]),Y(p[1])):ctx.moveTo(X(p[0]),Y(p[1])));ctx.strokeStyle='#277a60';ctx.lineWidth=3;ctx.lineJoin='round';ctx.stroke();
    points.forEach((p,i)=>{ctx.beginPath();ctx.arc(X(p[0]),Y(p[1]),i===selected?6:4.2,0,Math.PI*2);ctx.fillStyle=i===selected?'#c29450':(i%3===0?'#3f9674':'#fff');ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=i===selected?'#fff':'#529479';ctx.stroke();});
    ctx.fillStyle='#9ca9a3';ctx.font='9px DM Mono, monospace';ctx.fillText('r / 半径',pad.l+sx*.74,h-8);ctx.save();ctx.translate(12,pad.t+sy*.52);ctx.rotate(-Math.PI/2);ctx.fillText('y / 高度',0,0);ctx.restore();
  }

  const vertSrc=`#version 300 es
  in vec3 aPosition; in vec3 aNormal; uniform mat4 uMVP; uniform mat4 uModel; out vec3 vNormal; out vec3 vPosition;
  void main(){vec4 world=uModel*vec4(aPosition,1.0);vPosition=world.xyz;vNormal=mat3(uModel)*aNormal;gl_Position=uMVP*vec4(aPosition,1.0);}`;
  const fragSrc=`#version 300 es
  precision highp float; in vec3 vNormal; in vec3 vPosition; uniform vec3 uLight; out vec4 color;
  void main(){vec3 N=normalize(vNormal),L=normalize(uLight-vPosition),V=normalize(vec3(0.0,1.8,3.0)-vPosition),H=normalize(L+V);float d=max(dot(N,L),0.0);float s=pow(max(dot(N,H),0.0),42.0);vec3 base=vec3(0.62,0.43,0.25);vec3 c=base*(0.28+0.72*d)+vec3(0.48,0.39,0.25)*s; color=vec4(c,1.0);}`;
  function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertSrc));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragSrc));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
  const loc={pos:gl.getAttribLocation(program,'aPosition'),normal:gl.getAttribLocation(program,'aNormal'),mvp:gl.getUniformLocation(program,'uMVP'),model:gl.getUniformLocation(program,'uModel'),light:gl.getUniformLocation(program,'uLight')};
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer(), ib=gl.createBuffer();
  function norm(v){const l=Math.hypot(...v)||1;return v.map(x=>x/l)}
  function meshData(){const profile=profileSamples(), radial=64, pos=[], nor=[], ind=[];
    profile.forEach((p,i)=>{const prev=profile[Math.max(0,i-1)],next=profile[Math.min(profile.length-1,i+1)],dr=next[0]-prev[0],dy=next[1]-prev[1];const nr=dy,nY=-dr, nl=Math.hypot(nr,nY)||1;
      for(let j=0;j<=radial;j++){const a=j/radial*Math.PI*2,c=Math.cos(a),s=Math.sin(a);pos.push(p[0]*c,p[1]-.5,p[0]*s);nor.push(nr/nl*c,nY/nl,nr/nl*s);}
    });
    for(let i=0;i<profile.length-1;i++)for(let j=0;j<radial;j++){let a=i*(radial+1)+j,b=a+radial+1;ind.push(a,b,a+1,b,b+1,a+1);}
    return {pos,nor,ind};
  }
  let indexCount=0;
  function uploadMesh(){const m=meshData(), inter=new Float32Array(m.pos.length+m.nor.length);for(let i=0;i<m.pos.length/3;i++){inter.set(m.pos.slice(i*3,i*3+3),i*6);inter.set(m.nor.slice(i*3,i*3+3),i*6+3);}gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,inter,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(loc.normal);gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(m.ind),gl.STATIC_DRAW);indexCount=m.ind.length;document.querySelector('#vertexCount').textContent=(m.pos.length/3).toLocaleString('zh-CN');}
  const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function multiply(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
  function perspective(f,asp,n,far){const q=1/Math.tan(f/2),nf=1/(n-far);return[q/asp,0,0,0,0,q,0,0,0,0,(far+n)*nf,-1,0,0,2*far*n*nf,0];}
  function lookAt(eye,center,up){const z=norm(eye.map((v,i)=>v-center[i])),x=norm([up[1]*z[2]-up[2]*z[1],up[2]*z[0]-up[0]*z[2],up[0]*z[1]-up[1]*z[0]]),y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*eye[0]+x[1]*eye[1]+x[2]*eye[2]),-(y[0]*eye[0]+y[1]*eye[1]+y[2]*eye[2]),-(z[0]*eye[0]+z[1]*eye[1]+z[2]*eye[2]),1];}
  function rotationY(a){return[Math.cos(a),0,-Math.sin(a),0,0,1,0,0,Math.sin(a),0,Math.cos(a),0,0,0,0,1]}
  function rotationX(a){return[1,0,0,0,0,Math.cos(a),Math.sin(a),0,0,-Math.sin(a),Math.cos(a),0,0,0,0,1]}
  function render3D(){const [w,h]=resizeCanvas(glCanvas);gl.viewport(0,0,glCanvas.width,glCanvas.height);gl.clearColor(.955,.969,.96,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.useProgram(program);gl.bindVertexArray(vao);
    const eye=[zoom*Math.sin(yaw)*Math.cos(pitch),zoom*Math.sin(pitch),zoom*Math.cos(yaw)*Math.cos(pitch)];const model=multiply(rotationY(0),rotationX(0.0));const vp=multiply(perspective(Math.PI/4,w/h,.1,30),lookAt(eye,[0,.02,0],[0,1,0]));gl.uniformMatrix4fv(loc.mvp,false,new Float32Array(multiply(vp,model)));gl.uniformMatrix4fv(loc.model,false,new Float32Array(model));gl.uniform3f(loc.light,-2.5,3.5,3.0);
    if(wire){gl.drawElements(gl.LINES,indexCount,gl.UNSIGNED_INT,0);}else gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_INT,0);
  }
  function redraw(){drawCurve();uploadMesh();render3D();}
  function curveCoord(ev){const r=curveCanvas.getBoundingClientRect(),pad={l:38,r:20,t:31,b:30},sx=r.width-pad.l-pad.r,sy=r.height-pad.t-pad.b;return[(ev.clientX-r.left-pad.l)/sx,(r.height-pad.b-(ev.clientY-r.top))/sy];}
  curveCanvas.addEventListener('pointerdown',e=>{const [x,y]=curveCoord(e);let near=-1,dist=Infinity;points.forEach((p,i)=>{const d=Math.hypot((p[0]-x)*curveCanvas.clientWidth,(p[1]-y)*curveCanvas.clientHeight);if(d<dist){near=i;dist=d;}});if(addMode&&dist>16){let insert=Math.min(points.length,Math.max(0,Math.round(x/.58*(points.length-1))));points.splice(insert,0,[clamp(x,.04,.56),clamp(y,.02,.98)]);while((points.length-1)%3!==0)points.push(points[points.length-1].slice());selected=insert;addMode=false;document.querySelector('#addPoint').classList.remove('is-active');redraw();return;}if(dist<18){selected=near;dragPoint=near;curveCanvas.setPointerCapture(e.pointerId);redraw();}});
  curveCanvas.addEventListener('pointermove',e=>{if(dragPoint<0)return;const [x,y]=curveCoord(e);points[dragPoint]=[clamp(x,.025,.58),clamp(y,.02,.98)];redraw();});
  curveCanvas.addEventListener('pointerup',()=>dragPoint=-1);curveCanvas.addEventListener('pointercancel',()=>dragPoint=-1);
  document.querySelector('#addPoint').addEventListener('click',e=>{addMode=!addMode;e.currentTarget.classList.toggle('is-active',addMode);});
  document.querySelector('#deletePoint').addEventListener('click',()=>{if(points.length<=7)return;let i=selected;if(i%3===0&&i>0)i--;points.splice(i,1);while((points.length-1)%3!==0)points.pop();selected=clamp(i,0,points.length-1);redraw();});
  document.querySelectorAll('[data-method]').forEach(b=>b.addEventListener('click',()=>{method=b.dataset.method;document.querySelectorAll('[data-method]').forEach(x=>x.classList.toggle('active',x===b));document.querySelector('#methodTitle').textContent=method==='bernstein'?'Bernstein 多项式':'de Casteljau 几何作图法';document.querySelector('#methodNote').textContent=method==='bernstein'?'使用 Bernstein 基函数直接计算曲线上每个参数点，适合高效批量求值。':'反复对相邻控制点做线性插值，直观体现曲线构造过程，数值稳定。';redraw();}));
  document.querySelector('#catmullToggle').addEventListener('click',e=>{curveMode=curveMode==='bezier'?'catmull':'bezier';e.currentTarget.textContent=`切换 Catmull–Rom：${curveMode==='catmull'?'开':'关'}`;e.currentTarget.classList.toggle('is-active',curveMode==='catmull');document.querySelector('#methodNote').textContent=curveMode==='catmull'?'选做：Catmull–Rom 将控制点作为插值点，使用相邻点估计切线并生成 C1 连续曲线。':'当前为分段三次 Bézier；Bernstein 与 de Casteljau 是等价的两种求值算法。';redraw();});
  document.querySelector('#segments').addEventListener('input',e=>{subdivisions=Number(e.target.value);document.querySelector('#segmentsValue').value=subdivisions;redraw();});
  glCanvas.addEventListener('pointerdown',e=>{orbiting=true;lastX=e.clientX;lastY=e.clientY;glCanvas.setPointerCapture(e.pointerId);});glCanvas.addEventListener('pointermove',e=>{if(!orbiting)return;yaw+=(e.clientX-lastX)*.008;pitch=clamp(pitch+(e.clientY-lastY)*.008,-1.15,1.15);lastX=e.clientX;lastY=e.clientY;render3D();});glCanvas.addEventListener('pointerup',()=>orbiting=false);glCanvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom+e.deltaY*.003,1.8,6);render3D();},{passive:false});
  document.querySelector('#resetView').addEventListener('click',()=>{yaw=-.55;pitch=.14;zoom=3.25;render3D();});document.querySelector('#wireToggle').addEventListener('click',e=>{wire=!wire;e.currentTarget.textContent=`线框：${wire?'开':'关'}`;render3D();});
  new ResizeObserver(()=>{drawCurve();render3D();}).observe(curveCanvas);new ResizeObserver(()=>render3D()).observe(glCanvas);redraw();
})();




