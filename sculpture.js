const get = id => document.getElementById(id)
const canvas = get('particle-canvas')
const select = get('shape-select')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const gl = canvas.getContext('webgl',{alpha:true,antialias:false})
const ctx = gl ? null : canvas.getContext('2d')
const count = gl ? (innerWidth < 700 ? 36000 : 72000) : 20000
const {sin,cos,PI} = Math
const tau = 2*PI

// Trefoil with an orthonormal cross section following the tangent.
function shape(type) {
  const data = new Float32Array(count*3)
  let a=.1,b=0,c=0
  for(let i=0;i<count;i++){
    const u=i/count, t=tau*u, v=(i*.61803398875%1)*tau
    const noise=()=>Math.random()-.5
    let x,y,z
    if(type==='torus'){
      const dx=cos(t)+4*cos(2*t),dy=-sin(t)+4*sin(2*t),dz=-3.6*cos(3*t)
      const h=Math.hypot(dx,dy),len=Math.hypot(h,dz)
      const strand=Math.floor(v*40/tau)
      const angle=strand*tau/40+2*t+.24*sin(6*t)+noise()*.016
      const radius=.79+.08*sin(5*angle-12*t)+noise()*(strand%5===0?.48:.012)
      const r=radius*(i%10===0?1+Math.random()*.65:1)
      const p=r*cos(angle),q=r*sin(angle)
      x=sin(t)+2*sin(2*t)-dy/h*p-dx/h*dz/len*q
      y=cos(t)-2*cos(2*t)+dx/h*p-dy/h*dz/len*q-.3
      z=-1.2*sin(3*t)+h/len*q
    } else if(type==='mobius'){
      const w=1.45*sin(v)
      x=(2.45+w*cos(t/2))*cos(t); y=(2.45+w*cos(t/2))*sin(t); z=w*sin(t/2)+.8*sin(2*t)
    } else if(type==='lorenz'){
      const dt=.004
      ;[a,b,c]=[a+dt*10*(b-a),b+dt*(a*(28-c)-b),c+dt*(a*b-8*c/3)]
      x=a*.17;y=(25-c)*.14;z=b*.08
    } else if(type==='dna'){
      const r=i%6===0?noise()*3:i%2?1.5:-1.5
      x=r*cos(t*2.4)+.32*cos(v);y=6.8*u-3.4;z=r*sin(t*2.4)+.32*sin(v)
    } else if(type==='infinity'){
      x=3*sin(t)+.7*cos(v)*cos(2*t);y=1.55*sin(2*t)-.7*cos(v)*cos(t);z=cos(t)+.7*sin(v)
    } else {
      const layer=i%4,lane=Math.floor(i/4)%7, f=i%9<4?0:Math.random()
      x=(layer+f-2)*1.45;y=(lane*(1-f)+f*(Math.floor(i/28)%7)-3)*.85
      z=sin(layer+lane)*.6
      if(!f){x+=.16*cos(v);y+=.16*sin(v)}
    }
    const spread=type==='torus'?.012:.09
    data.set([x+noise()*spread,y+noise()*spread,z+noise()*spread],3*i)
  }
  return data
}

let from=shape('torus'),to=from,mix=1,program
const buffers={}
function upload(name,data,size){
  buffers[name] ??= gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name])
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  const loc=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0)
}
if(gl){
  program=gl.createProgram()
  function shader(type,src){
    const s=gl.createShader(type)
    gl.shaderSource(s,src)
    gl.compileShader(s)
    gl.attachShader(program,s)
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 start,end;
    attribute float seed;
    uniform vec4 pose,view;
    varying vec4 color;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      vec3 p=mix(start,end,pose.w);
      p.xz=rot(pose.x)*p.xz;
      p.yz=rot(pose.y)*p.yz;
      p.xy=rot(pose.z)*p.xy;
      float lens=15./(15.-p.z);
      gl_Position=vec4(p.xy*view.xy*lens,0.,1.);
      float depth=smoothstep(-2.4,2.4,p.z);
      float shine=pow(seed,6.);
      vec3 rgb=mix(vec3(.018,.102,.94),vec3(.06,.44,1.),depth);
      rgb=mix(rgb,vec3(.48,.94,1.),depth*shine);
      color=vec4(rgb,(.19+.59*depth)*(.5+seed));
      gl_PointSize=max(1.,view.z*lens*(1.32+1.55*shine+depth*.55));
    }`)
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec4 color;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(color.rgb,color.a*(1.-smoothstep(.08,.5,r)));
    }`)
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  upload('start',from,3);upload('end',to,3)
  upload('seed',Float32Array.from({length:count},()=>Math.random()),1)
}

let yaw=0,pitch=0,vx=0,vy=0,mx=0,my=0,px=0,py=0,clock=0
let paused=reduced,visible=false,drag=false,frame=0,last=0
function schedule(){
  if(!frame && visible) frame=requestAnimationFrame(draw)
}
function draw(now){
  frame=0
  const dt=Math.min(40,now-last);last=now
  if(!paused) clock+=dt*.00024
  if(!drag && !paused){
    yaw+=vx;pitch+=vy;vx*=.93;vy*=.93
  }
  px+=(mx-px)*.075;py+=(my-py)*.075
  mix=Math.min(1,mix+dt/1050)
  const m=mix*mix*(3-2*mix)
  const a=yaw+px+.24*sin(clock),b=pitch+py+.17*cos(clock),c=.06+clock*.24
  const w=canvas.width,h=canvas.height,scale=Math.min(w,h)/8.55
  if(gl){
    gl.viewport(0,0,w,h)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform4f(gl.getUniformLocation(program,'pose'),a,b,c,m)
    gl.uniform4f(gl.getUniformLocation(program,'view'),2*scale/w,2*scale/h,Math.max(.78,scale/77)*Math.sqrt(72000/count),0)
    gl.drawArrays(gl.POINTS,0,count)
  } else {
    ctx.clearRect(0,0,w,h)
    ctx.globalCompositeOperation='lighter'
    const at=i=>from[i]*(1-m)+to[i]*m
    for(let i=0;i<count*3;i+=3){
      const x=at(i)*cos(a)-at(i+2)*sin(a),z=at(i)*sin(a)+at(i+2)*cos(a)
      const y=at(i+1)*cos(b)-z*sin(b),depth=z*cos(b)+at(i+1)*sin(b)
      const k=scale*15/(15-depth),s=k*(i%7?.02:.035)
      ctx.fillStyle=depth<0?'#124fff66':i%7?'#167affaa':'#73deffdd'
      ctx.fillRect(w/2+k*(x*cos(c)-y*sin(c)),h/2-k*(x*sin(c)+y*cos(c)),s,s)
    }
  }
  if(!paused || mix<1) schedule()
}
new ResizeObserver(()=>{
  const dpr=Math.min(devicePixelRatio,2)
  canvas.width=canvas.clientWidth*dpr;canvas.height=canvas.clientHeight*dpr
  schedule()
}).observe(canvas)
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(canvas)

canvas.onpointerdown=e=>{
  drag=true;vx=vy=0;canvas.setPointerCapture(e.pointerId)
  canvas.classList.add('dragging')
}
canvas.onlostpointercapture=()=>{drag=false;canvas.classList.remove('dragging')}
canvas.onpointermove=e=>{
  if(drag){
    vx=-e.movementX*.007;vy=-e.movementY*.007
    yaw+=vx;pitch+=vy;schedule()
  }else if(!paused){
    mx=(e.offsetX/canvas.clientWidth-.5)*.55;my=(e.offsetY/canvas.clientHeight-.5)*.55
  }
}
canvas.onpointerleave=()=>{mx=my=0}

const menu=get('shapes'),pick=get('pick'),toggle=get('particle-toggle')
function show(open){
  menu.hidden=!open;pick.setAttribute('aria-expanded',open)
  if(open) menu.children[select.selectedIndex].focus()
}
function change(i){
  select.selectedIndex=(i+select.length)%select.length
  const m=mix*mix*(3-2*mix)
  from=from.map((v,j)=>v*(1-m)+to[j]*m)
  to=shape(select.value);mix=reduced?1:0
  if(gl){upload('start',from,3);upload('end',to,3)}
  get('shape-index').textContent='0'+(select.selectedIndex+1)
  get('shape-name').textContent=select.selectedOptions[0].textContent
  show(false);schedule()
}
Array.from(select.options).forEach((opt,i)=>{
  const btn=document.createElement('button')
  btn.textContent=opt.textContent
  btn.onclick=()=>{change(i);pick.focus()}
  menu.append(btn)
})
pick.onclick=()=>show(menu.hidden)
get('next').onclick=()=>change(select.selectedIndex+1)
get('previous').onclick=()=>change(select.selectedIndex-1)
document.addEventListener('click',e=>{if(!e.target.closest('.sculpture-controls'))show(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){show(false);pick.focus()}})
function sync(){
  toggle.setAttribute('aria-pressed',paused)
  toggle.setAttribute('aria-label',paused?'Play':'Pause')
  toggle.querySelector('path').setAttribute('d',paused?'M7 5l11 7-11 7z':'M9 6v12M15 6v12')
}
export function toggleParticles(){paused=!paused;sync();schedule()}
sync()
