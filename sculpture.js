import { advanceScroll, connectScroll, navigateTo, setReadingRanges } from './scroll.js'
import { measureSections, resetSections, SCROLL_CONFIG, updateSections } from './sections.js'
const get = id => document.getElementById(id)
const canvas = get('particle-canvas')
const select = get('shape-select')
const hero = document.querySelector('.hero')
const dragArea = document.querySelector('.sculpture-drag')
const root = document.documentElement
const chapters = Array.from(document.querySelectorAll('.chapter'), article => {
  const find = selector => article.querySelector(selector)
  return {
    article, journey:find('.journey'), landing:find('.landing'), stage:find('.stage'), feature:find('.feature'),
    preview:find('.preview'), image:find('.preview img'), demo:find('[data-viz]'),
    intro:[...find('.intro').children], lines:[...find('.project-copy').children],
    steps:[...article.querySelectorAll('.pipeline-step')], ready:false
  }
})
const motion = matchMedia(`(prefers-reduced-motion: no-preference) and (min-height: ${SCROLL_CONFIG.minimumHeight}px)`)
const mobile = matchMedia(`(max-width: ${SCROLL_CONFIG.mobileWidth}px)`)
const {sin,cos,PI} = Math
const tau = 2*PI
let gl, program, count, from, to
let mix = 1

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

const buffers = {}
const uniforms = {}

function upload(name, data, size) {
  buffers[name] ??= gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name])
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const location = gl.getAttribLocation(program, name)
  gl.enableVertexAttribArray(location)
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0)
}

function paperPoints() {
  const points = new Float32Array(count * 3)
  const perSheet = count / 3
  const edgeCount = Math.floor(perSheet * .03)
  const interiorCount = perSheet - 4 * edgeCount
  const columns = Math.ceil(Math.sqrt(interiorCount * 1.15))
  const rows = Math.ceil(interiorCount / columns)
  for (let i = 0; i < count; i++) {
    const layer = Math.floor(i / perSheet)
    const point = i % perSheet
    let x = 2 * (point % columns + .25 + Math.random() * .5) / columns - 1
    let y = 2 * (Math.floor(point / columns) + .25 + Math.random() * .5) / rows - 1
    // Trace the perimeter without interrupting the grid inside the sheet.
    if (point >= interiorCount) {
      const edge = Math.floor((point - interiorCount) / edgeCount)
      const fraction = 2 * ((point - interiorCount) % edgeCount) / (edgeCount - 1) - 1
      x = edge < 2 ? 2 * edge - 1 : fraction
      y = edge < 2 ? fraction : 2 * (edge - 2) - 1
    }
    points.set([x, y, layer], i * 3)
  }
  return points
}

// The request lanes converge at the proxy, fan out to replicas and rejoin at storage.
function routePoint(i) {
  const lane = i % 3 - 1
  const t = Math.random()
  const angle = Math.random() * tau
  const radius = .015 + .04 * Math.random()
  const branch = sin(PI * t) ** 2
  let x = 1.82 * t - .91
  let y = lane * .63 * branch + radius * cos(angle)
  let z = radius * sin(angle)
  if (i % 5 === 0) {
    x = (i % 2 ? .91 : -.91) + .085 * cos(angle)
    y = .15 * sin(angle)
  }
  return [x, y, z]
}

function lungPoint(i) {
  const side = i % 2 ? 1 : -1
  const t = Math.random()
  const angle = tau * Math.random()
  if (i % 7 === 0) {
    // Trachea, primary bronchi and smaller branching airways.
    const fork = i % 5
    const width = .016 * cos(angle)
    if (!fork) return [width, .98 - t * .55, .2]
    const spread = Math.max(0, t - .45)
    return [side * (.43 * t + width), .43 - .79 * t + spread * (fork - 2.5) * .69, .2]
  }
  const notch = side > 0 ? .11 * Math.exp(-((t - .66) ** 2) / .023) : 0
  const inner = .045 + .09 * (1 - t) ** 3 + notch
  const outer = .17 + .49 * Math.sqrt(1 - (1 - t) ** 2) - .025 * t
  const radius = .5 * (outer - inner) * Math.sqrt(1 - Math.exp(-32 * t))
  const x = (inner + outer) / 2 + radius * cos(angle)
  const y = .85 - 1.51 * t - .25 * t ** 4 * x / .64
  return [side * x, y, .24 * sin(angle) * sin(PI * t)]
}

function destinations(point, used = count) {
  const data = new Float32Array(count * 3)
  for (let i = 0; i < used; i++) data.set(point(i), 3 * i)
  return data
}

const signature = document.querySelector('.signature')
// Sample the original vector mark once instead of hit-testing every particle.
let ink
function logoPoint() {
  if (!ink) {
    const mask = document.createElement('canvas')
    mask.width = mask.height = 256
    const ctx = mask.getContext('2d', {willReadFrequently:true})
    ctx.scale(8, 8)
    ctx.fill(new Path2D(document.querySelector('.monogram path').getAttribute('d')))
    const rgba = ctx.getImageData(0, 0, 256, 256).data
    ink = []
    for (let i = 0; i < 65536; i++) if (rgba[4*i+3] >= 128) ink.push(i)
  }
  const pixel = ink[Math.floor(Math.random() * ink.length)]
  const x = (pixel % 256 + Math.random()) / 8
  const y = (Math.floor(pixel / 256) + Math.random()) / 8
  return [(x - 16) / 16, (16 - y) / 16, Math.random() - .5]
}

function initRenderer() {
  gl = canvas.getContext('webgl', { alpha:true, antialias:false })
  if (!gl) return false

  program = gl.createProgram()
  function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }

  compile(gl.VERTEX_SHADER, `
    attribute vec3 start, end, paper, route, lung, logo;
    uniform vec4 scene;
    attribute float seed;
    uniform vec4 pose, sculptureFrame, imageFrame, chapter;
    uniform vec2 sizes, cursor;
    varying vec4 color;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      float gather = chapter.x;
      float align = chapter.y;
      float handoff = chapter.z;
      if (scene.x > 2.5) {
        float lock = smoothstep(.03, .94, scene.y + .10 * logo.y);
        float angle = seed * 12.566 + scene.z * .42 + lock * 2.8;
        float radius = .44 + .93 * abs(paper.x);
        vec3 orbit = vec3(cos(angle) * radius, sin(angle) * radius, paper.y);
        orbit.yz = rot(.91) * orbit.yz;
        orbit.xy = rot(-.48) * orbit.xy;
        vec3 point = mix(orbit, vec3(logo.xy, logo.z * .14), lock);
        point.xz = rot(pose.x + .08 * sin(scene.z)) * point.xz;
        point.yz = rot(pose.y) * point.yz;
        float glint = pow(max(0.,cos(3. * point.x + 2. * point.y + scene.z * 2.)), 7.);
        float weight = .36 + .32 * seed + .28 * logo.z;
        vec3 light = mix(vec3(.035,.16,.60),vec3(.12,.47,1.),weight);
        light += glint * vec3(.22,.32,.37) * seed;
        float alpha = scene.w * (.16 + .60 * seed) * (.64 + .36 * lock);
        color = vec4(light * alpha, alpha * .57);
        gl_Position = vec4(imageFrame.xy + imageFrame.zw * point.xy * 4. / (4. - point.z),0.,1.);
        gl_PointSize = sizes.x * (1.35 + seed + glint);
        return;
      }
      if (scene.x > .5) {
        bool scan = scene.x > 1.5;
        vec3 target = scan ? lung : route;
        float assembly = smoothstep(.08, .55, scene.y);
        float beam = 1. - smoothstep(.0, .08, abs(target.y - (.83 * cos(scene.z * 2.1))));
        float packet = 1. - smoothstep(.0, .16, abs(target.x - (.95 * sin(scene.z * 5.))));
        float highlight = scan ? beam : packet;
        float strand = floor(seed * 7.);
        float phase = paper.x * 3. + scene.y * 5. + strand * .26;
        vec2 source = vec2(paper.x * 1.37, sin(phase) * .46 + paper.y * .095);
        source.y += .42 * cos(phase * .5) + .19 * (strand - 3.);
        target.xz = rot(.48 * (1. - assembly)) * target.xz;
        vec2 point = mix(source, target.xy, assembly);
        if (scan) point *= 1. + .024 * sin(scene.z * 2.4) * assembly;
        else point.y += .035 * sin(6. * point.x - scene.z * 5.) * (1. - abs(target.x)) * assembly;
        point *= 1. + target.z * .48;
        point += sin(assembly * 3.14159) * .12 * vec2(paper.y, paper.x);
        gl_Position = vec4(imageFrame.xy + imageFrame.zw * point, 0., 1.);
        float alpha = (.12 + .38 * seed + highlight * .4) * scene.w * (1. - handoff);
        vec3 tint = scan ? vec3(.39,.65,.98) : vec3(.21,.81,.68);
        color = vec4(mix(tint, vec3(.92,.98,1.), highlight) * alpha, alpha);
        gl_PointSize = sizes.x * (1.6 + seed + highlight);
        return;
      }
      vec3 p = mix(start, end, pose.w);
      p += .028 * sin(p.yzx * 3. + scene.z * 4. + seed * 2.);
      p.xz = rot(pose.x + .28 * chapter.w) * p.xz;
      p.yz = rot(pose.y) * p.yz;
      p.xy = rot(pose.z) * p.xy;
      vec2 delta = p.xy - cursor;
      float impulse = exp(-dot(delta,delta) * .84) * (1. - gather);
      p.xy += impulse * (.34 * delta + .12 * vec2(-delta.y,delta.x));
      p.z += .38 * impulse;
      float camera = mix(15., 13.3, chapter.w) + .12 * sin(scene.z);
      float lens = 15. / (camera - p.z);
      vec2 sculpturePosition = sculptureFrame.xy + p.xy * sculptureFrame.zw * lens;

      // Camera-facing at the end, so front-sheet pixels meet the DOM image bounds.
      float layer = paper.z;
      float back = 2. - layer;
      float front = step(1.5, layer);
      float tilt = 1. - align * front;
      float imageAspect = 768. / 1514.;
      vec3 sheet = vec3(paper.x * mix(.71, 1., align * front),
                         paper.y * imageAspect * mix(1.16, 1., align * front), 0.);
      sheet.yz = rot((.37 - .14 * layer) * tilt) * sheet.yz;
      sheet.xz = rot((-.39 + .13 * layer) * tilt) * sheet.xz;
      sheet.xy = rot((.25 - .17 * layer) * tilt) * sheet.xy;
      sheet.xy += vec2(-.22 * back + .13 * tilt, (.12 * back + .02 * tilt) * imageAspect);
      sheet.z += -.67 * back - .40 * tilt * front;
      if (front > .5) {
        sheet.xy = rot(-.10 * tilt) * (paper.xy * vec2(1.,imageAspect) * mix(vec2(.68,1.08),vec2(1.),align));
        sheet.x += .13 * tilt;
        sheet.z = 0.;
      }
      sheet.y += (1. - align) * .019 * sin(scene.z * 2.1 + layer);
      sheet.z += (1. - align) * .060 * cos(scene.z * 1.5 + layer);
      vec2 paperPosition = imageFrame.xy + sheet.xy * vec2(1., 1. / imageAspect)
                           * imageFrame.zw * (5. / (5. - sheet.z));
      float release = sin(gather * 3.14159);
      vec2 position = mix(sculpturePosition, paperPosition, gather);
      float phase = layer * 2.094 + p.x * .53 + gather * 3.;
      position += release * imageFrame.zw * vec2(.25 * cos(phase), .49 * sin(phase));
      position.y += release * (seed - .5) * .044;
      gl_Position = vec4(position, 0., 1.);

      float depth = smoothstep(-2.6, 2.8, p.z);
      float rim = .5 + .5 * sin(p.x * 1.8 + p.y + scene.z * 3.);
      float shine = pow(seed, 7.) * (.55 + .65 * rim);
      depth *= .8 + .2 * rim;
      vec3 sculptureLight = mix(vec3(.035,.16,.72), vec3(.16,.54,.94), depth);
      sculptureLight = mix(sculptureLight, vec3(.62,.88,1.), depth * shine);
      float sculptureAlpha = (.12 + .60 * depth) * (.45 + seed);
      vec3 sculptureColor = sculptureLight * sculptureAlpha;

      float edge = step(.997, max(abs(paper.x), abs(paper.y)));
      float ruled = step(.92, fract((paper.y + 1.) * 12.)) * step(abs(paper.x), .84);
      vec3 paperLight = mix(vec3(.20,.34,.53), vec3(.58,.74,.87), layer / 2.);
      paperLight = mix(paperLight, vec3(.89,.87,.79), front * (.36 + .64 * align));
      if (scene.x < .5) {
        paperLight = mix(vec3(.08,.12,.10), vec3(.17,.25,.19), layer / 2.);
        paperLight = mix(paperLight, vec3(.11,.17,.13), front * (.36 + .64 * align));
      }
      paperLight *= 1. - ruled * .34;
      float paperAlpha = mix(.79 + seed * .16, .95, edge) * (1. - handoff);
      paperAlpha *= 1. - align * (1. - front);
      color = mix(vec4(sculptureColor, sculptureAlpha * .15), vec4(paperLight * paperAlpha, paperAlpha), gather);
      float sculptureSize = sizes.x * lens * (1.42 + 1.45 * shine + depth * .50);
      float paperSize = sizes.y * mix(.91, 1.06, seed);
      gl_PointSize = max(1., mix(sculptureSize, paperSize, smoothstep(.36,1.,gather)));
    }`)
  compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec4 color;
    void main(){
      float r = length(gl_PointCoord - .5);
      gl_FragColor = color * (1. - smoothstep(.19, .5, r));
    }`)

  gl.linkProgram(program)
  // Build the first shape while the driver links, before asking for link status.
  prepareShape()
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  for (const name of ['cursor', 'scene', 'pose', 'sculptureFrame', 'imageFrame', 'chapter', 'sizes']) {
    uniforms[name] = gl.getUniformLocation(program, name)
  }
  return true
}

function prepareShape() {
  count = mobile.matches ? (limited ? 12000 : 18000) : (limited ? 36000 : 60000)
  from = shape(select.value)
  to = from
  mix = 1
}

function populateParticles() {
  upload('start', from, 3)
  upload('end', to, 3)
  upload('seed', Float32Array.from({ length:count }, () => Math.random()), 1)
  upload('paper', paperPoints(), 3)
  upload('route', destinations(routePoint, count / 2), 3)
  upload('lung', destinations(lungPoint, count / 2), 3)
  upload('logo', destinations(logoPoint), 3)
}

let yaw=0,pitch=0,vx=0,vy=0,mx=0,my=0,px=0,py=0,clock=0
const limited = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4
let paused = false, drag = false, frame = 0, last = 0
let enabled = false, rendererReady = false, unavailable = false
let dragId, progress = 0, layoutDirty = true
let width, height, dpr, scale, painted = false
let anchor, logoSize, cursorX = 9, cursorY = 9, handX = 9, handY = 9
let finaleX = 0, finaleY = 0, targetX = 0, targetY = 0
let quality = 1, slowFrames = 0
signature.addEventListener('pointermove', event => {
  const box = signature.getBoundingClientRect()
  targetX = ((event.clientX - box.x) / box.width - .5) * .55
  targetY = ((event.clientY - box.y) / box.height - .5) * .45
})
signature.addEventListener('pointerleave', () => { targetX = targetY = 0 })
const clamp = value => Math.max(0, Math.min(1, value))
function ease(start, end, value) {
  const t = clamp((value - start) / (end - start))
  return t * t * (3 - 2 * t)
}

const readingTracks = Array.from(document.querySelectorAll('.reading-track'), track => ({
  track,
  section: track.firstElementChild
}))

function measureHolds() {
  const header = document.querySelector('.site-header').offsetHeight
  const scale = mobile.matches ? SCROLL_CONFIG.mobileScale : 1
  const pixels = vh => height * vh / 100 * scale
  for (const item of chapters) {
    const project = item.article.dataset.project === 'disease' ? 'diseaseDetect' : item.article.dataset.project
    item.phase = SCROLL_CONFIG.phases[item.article.dataset.project]
    item.showcaseRunway = pixels(SCROLL_CONFIG.runwayVh[`${project}Showcase`])
    item.heroRunway = item === chapters[0] ? pixels(SCROLL_CONFIG.runwayVh.heroSculpture) : 0
    item.transformRunway = item === chapters[0] ? pixels(SCROLL_CONFIG.runwayVh.particleTransformation) : 0
    item.runway = item.heroRunway + item.transformRunway + item.showcaseRunway
    item.journey.style.setProperty('--chapter-runway', `${item.runway}px`)
    item.landing.style.top = `${item.heroRunway + item.transformRunway + item.showcaseRunway * item.phase.settle + SCROLL_CONFIG.headerOffset}px`
  }
  for (const {track, section} of readingTracks) {
    const chapter = track.dataset.readingChapter
    const runway = SCROLL_CONFIG.runwayVh[chapter]
    if (!Number.isFinite(runway)) throw new Error(`Missing scroll runway configuration for ${chapter}.`)
    const study = section.classList.contains('study')
    const padding = parseFloat(getComputedStyle(section).paddingTop)
    const toolbar = section.querySelector('.skills-toolbar')
    const fitsTitle = header - padding + section.offsetHeight <= height - 6
    const contentTop = toolbar && !fitsTitle
      ? toolbar.getBoundingClientRect().top - section.getBoundingClientRect().top - 12
      : padding
    const top = study ? SCROLL_CONFIG.headerOffset : header - contentTop
    const bottomSpace = parseFloat(getComputedStyle(section).paddingBottom)
    const fits = top + section.offsetHeight - bottomSpace <= height - 6 && top + contentTop >= header - 8
    const distance = fits ? pixels(runway) : 0
    track.classList.toggle('has-hold', distance > 0)
    track.style.setProperty('--reading-top', `${top}px`)
    track.style.setProperty('--reading-hold', `${distance}px`)
  }
}

function chapterProgress(item, y) {
  if (item.heroRunway) {
    const t = clamp((y - item.start - item.heroRunway) / item.transformRunway)
    const {settle, release} = SCROLL_CONFIG.phases.paper
    if (t < settle) return .62 * t / settle
    if (t <= release) return .62
    return .62 + .38 * (t - release) / (1 - release)
  }
  // Begin the approach in the free space below the previous case study.
  const t = clamp((y - item.entrance) / (item.showcaseStart - item.entrance))
  const {form, transform} = item.phase
  if (t < form) return .56 * t / form
  if (t < transform) return .56
  return .56 + .44 * (t - transform) / (1 - transform)
}

let initialHash = location.hash.slice(1)
let visualY
const contact = document.querySelector('.contact')
function measure() {
  width = root.clientWidth
  height = innerHeight
  measureHolds()
  measureSections()
  const logoRect = signature.getBoundingClientRect()
  anchor = { x:logoRect.left + logoRect.width/2, y:logoRect.top + scrollY + logoRect.height/2 }
  logoSize = (mobile.matches ? .43 : .46) * Math.min(logoRect.width, logoRect.height)
  dpr = Math.min(devicePixelRatio, limited ? 1 : mobile.matches ? 1.25 : 1.5) * quality
  const w = Math.round(width * dpr)
  const h = Math.round(height * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
    gl.viewport(0, 0, w, h)
  }
  const sculpture = dragArea.getBoundingClientRect()
  const stageTop = chapters[0].stage.getBoundingClientRect().top
  scale = Math.min(sculpture.width, sculpture.height) / 8.8
  gl.uniform4f(uniforms.sculptureFrame,
    (2 * sculpture.left + sculpture.width) / width - 1,
    1 - (2 * (sculpture.top - stageTop) + sculpture.height) / height,
    2 * scale / width, 2 * scale / height)
  const ranges = []
  for (const item of chapters) {
    const track = item.journey.getBoundingClientRect()
    const stage = item.stage.getBoundingClientRect()
    const rect = item.preview.getBoundingClientRect()
    const demo = item.demo.getBoundingClientRect()
    const study = item.demo.closest('.study')
    item.start = track.top + scrollY
    item.end = item.start + item.runway
    item.entrance = item.start - (item.heroRunway ? 0 : height * SCROLL_CONFIG.approachVh / 100)
    const transformStart = item.start + item.heroRunway
    const showcaseBase = transformStart + item.transformRunway
    item.showcaseStart = showcaseBase + item.phase.settle * item.showcaseRunway
    if (item.heroRunway) {
      const paper = SCROLL_CONFIG.phases.paper
      ranges.push({id:'top',start:0,end:transformStart})
      ranges.push({start:transformStart + paper.settle * item.transformRunway,
        end:transformStart + paper.release * item.transformRunway})
    }
    if (!item.heroRunway) {
      const approach = item.showcaseStart - item.entrance
      ranges.push({start:item.entrance + item.phase.form * approach, end:item.entrance + item.phase.transform * approach})
    }
    ranges.push({id:item.landing.id,start:item.showcaseStart,end:showcaseBase + item.phase.release * item.showcaseRunway})
    item.rect = { x:rect.x, y:rect.y - stage.y, width:rect.width, height:rect.height }
    const studyTop = study.parentElement.getBoundingClientRect().top + scrollY
    item.demoTop = studyTop + demo.top - study.getBoundingClientRect().top + (demo.height - item.demo.offsetHeight) / 2
    const detailPhase = SCROLL_CONFIG.phases[study.parentElement.dataset.readingChapter]
    const hold = parseFloat(study.parentElement.style.getPropertyValue('--reading-hold'))
    item.detailStart = showcaseBase + item.phase.release * item.showcaseRunway
    item.detailEnd = item.end + hold * detailPhase.settle
    item.dx = demo.x + demo.width / 2 - rect.x - rect.width / 2
    item.dy = item.demoTop + item.demo.offsetHeight / 2 - item.end - item.rect.y - rect.height / 2
    item.ratio = item.demo.offsetWidth / rect.width
    item.progress = null
  }
  for (const {track, section} of readingTracks) {
    const phase = SCROLL_CONFIG.phases[track.dataset.readingChapter]
    const hold = parseFloat(track.style.getPropertyValue('--reading-hold'))
    const top = hold ? parseFloat(track.style.getPropertyValue('--reading-top')) :
      section.classList.contains('study') ? SCROLL_CONFIG.headerOffset : 0
    const start = track.getBoundingClientRect().top + scrollY - top
    ranges.push({id:section.id,start:start + hold * phase.settle,end:start + hold * phase.release})
  }
  const bottom = root.scrollHeight - height
  const arrival = Math.min(bottom, contact.getBoundingClientRect().top + scrollY)
  ranges.push({id:'contact',start:arrival,end:bottom})
  setReadingRanges(ranges)
  if (initialHash) {
    navigateTo(initialHash, true)
    initialHash = ''
  }
  visualY = scrollY
  layoutDirty = false
}

function stop() {
  cancelAnimationFrame(frame)
  frame = last = 0
}
function schedule() {
  if (!frame && enabled && !document.hidden) frame = requestAnimationFrame(draw)
}
connectScroll(schedule)

// Use the same local coordinates for the particle plane and the decoded DOM surface.
function updateChapter(item, index, y) {
  const p = chapterProgress(item, y)
  const detail = clamp((y - item.detailStart) / (item.detailEnd - item.detailStart))
  if (item.progress === p && item.detail === detail) return
  const updateStudy = item.progress === null || item.detail !== detail
  item.progress = p
  item.detail = detail
  const align = ease(.65, .86, p)
  const fade = item.ready ? ease(index ? .62 : .73, .97, p) : 0
  const shift = ease(.04, .94, detail)
  const tilt = index ? 0 : 1 - align
  const rect = item.rect
  const zoom = index ? .87 + .13 * ease(.60, .98, p) : 1
  const x = rect.width * .065 * tilt + shift * item.dx
  const ratio = 1 + shift * (item.ratio - 1)
  item.image.style.transform = `translate(${x}px,${shift * item.dy}px) rotate(${tilt * .10}rad) scale(${zoom * ratio * (1 - .32 * tilt)},${zoom * ratio * (1 + .08 * tilt)})`
  item.image.style.setProperty('--image', fade * (1 - ease(.45, .91, detail)))
  item.intro.forEach((line, i) => {
    const delay = .014 * i
    const reveal = ease((index ? .28 : .655) + delay, .93 + delay, p)
    line.style.setProperty('--reveal', reveal * (1 - ease(.04, .53, detail)))
  })
  const hideFeature = p < .83 || detail > .42
  if (item.feature.inert !== hideFeature) item.feature.inert = hideFeature
  if (updateStudy) revealStudy(item, detail, shift)
  if (!index) {
    progress = p
    const opacity = 1 - ease(.035, .25, p)
    hero.style.setProperty('--hero', opacity)
    if (hero.inert !== (opacity < .2)) hero.inert = opacity < .2
    if (drag && p && dragArea.hasPointerCapture(dragId)) dragArea.releasePointerCapture(dragId)
  }
}

function revealStudy(item, detail, shift) {
  const study = item.demo.closest('.study')
  if (study.inert !== (detail < .55)) study.inert = detail < .55
  item.demo.style.opacity = ease(.42, .85, detail)
  if (item.demo.inert !== (detail < .53)) item.demo.inert = detail < .53
  item.article.style.setProperty('--heading', ease(.50, .91, detail))
  item.demo.style.transform = `scale(${.96 + .04 * shift})`
  item.lines.forEach((line, i) => line.style.setProperty('--line', ease(.46 + i*.029, .75 + i*.029, detail)))
  const flow = ease(.38, .84, detail)
  if (item.steps.length) {
    item.demo.style.setProperty('--flow', flow)
    item.steps.forEach((step, i) => step.classList.toggle('active', i <= flow * 4))
  }
}

function drawSignature(y, dt) {
  const center = anchor.y - y
  const arrival = ease(height * 1.12, mobile.matches ? height * .38 : height * .48, center)
  contact.style.setProperty('--arrival',arrival)
  if (center < -logoSize * 1.6 || !arrival) return false
  if (!paused) clock += dt * .00032
  const lag = 1 - Math.exp(-dt / 190)
  finaleX += (targetX - finaleX) * lag
  finaleY += (targetY - finaleY) * lag
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform4f(uniforms.scene, 3, arrival, clock, ease(0, .32, arrival))
  gl.uniform4f(uniforms.pose, finaleX, finaleY, 0, 0)
  gl.uniform4f(uniforms.imageFrame, 2 * anchor.x / width - 1, 1 - 2 * center / height,
    2 * logoSize / width, 2 * logoSize / height)
  gl.uniform2f(uniforms.sizes, Math.max(.86, logoSize / 166) * dpr * Math.sqrt(60000/count), 0)
  gl.drawArrays(gl.POINTS, 0, count)
  painted = true
  if (!paused) schedule()
  return true
}

function draw(now) {
  frame = 0
  if (!enabled || document.hidden) return
  if (layoutDirty) measure()
  const settledY = advanceScroll(now, visualY)
  const settling = settledY !== undefined
  const dt = last ? Math.min(60, now - last) : 0
  // Filter only GPU/DOM phase progress. Native scrolling owns all sticky positions.
  const delta = scrollY - visualY
  const scrub = !settling && Math.abs(delta) < height * SCROLL_CONFIG.jumpFraction && Math.abs(delta) > .5
  visualY = settledY ?? (scrub ? visualY + delta * (1 - Math.exp(-(dt || 16) / SCROLL_CONFIG.dampingMs)) : scrollY)
  const y = visualY
  if (settling || scrub) schedule()
  last = now
  if (dt > 24) slowFrames++
  else slowFrames = Math.max(0, slowFrames - 1)
  if (slowFrames > 12 && quality > .75) {
    quality = .75
    invalidate()
  }
  updateSections(y, height)
  chapters.forEach((item, i) => updateChapter(item, i, y))
  if (drawSignature(y, dt)) return
  const index = chapters.findIndex((item, i) => (i === 0 || y >= item.entrance) && y <= item.end)
  if (index < 0 || (chapters[index].ready && chapters[index].progress >= .97)) {
    if (painted) gl.clear(gl.COLOR_BUFFER_BIT)
    painted = false
    if (!frame) last = 0
    return
  }
  const item = chapters[index]
  const p = item.progress
  if (!paused) clock += dt * .00024
  if (!index) {
    const decay = Math.exp(-dt / 210)
    if (!drag && !paused) {
      yaw += vx * (1 - decay) * 210
      pitch += vy * (1 - decay) * 210
      vx *= decay
      vy *= decay
    }
    const response = 1 - Math.exp(-dt / 155)
    cursorX += (handX - cursorX) * response
    cursorY += (handY - cursorY) * response
    px += (mx - px) * response
    py += (my - py) * response
    mix = Math.min(1, mix + dt / 1050)
  }
  const rect = item.rect
  const offset = Math.max(0, item.start - y) * .50
  const handoff = item.ready ? ease(index ? .62 : .73, .97, p) : 0
  painted = true
  const size = Math.max(.66, scale / 70) * dpr * Math.sqrt(72000 / count)
  const paperSize = rect.width * dpr * 1.53 / Math.sqrt(count / 3)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform4f(uniforms.imageFrame, (2 * rect.x + rect.width) / width - 1,
    1 - (2 * (rect.y + offset) + rect.height) / height, rect.width / width, rect.height / height)
  gl.uniform2f(uniforms.cursor, cursorX, cursorY)
  gl.uniform2f(uniforms.sizes, size, paperSize)
  gl.uniform4f(uniforms.pose, yaw + px + .24 * sin(clock), pitch + py + .17 * cos(clock),
    .06 + .19 * sin(clock * .7) + .22 * ease(0,.44,p), ease(0, 1, mix))
  gl.uniform4f(uniforms.scene, index, p, clock, ease(0, .22, p))
  gl.uniform4f(uniforms.chapter, ease(.2, .60, p), ease(.65, .86, p), handoff, ease(0, .25, p))
  gl.drawArrays(gl.POINTS, 0, index ? count / 2 : count)
  if (!paused || (!index && mix < 1)) schedule()
  else last = 0
}

function invalidate() {
  layoutDirty = true
  schedule()
}
const resize = new ResizeObserver(invalidate)
for (const item of chapters) {
  for (const target of [item.article, item.preview, item.demo, item.stage]) resize.observe(target)
  item.image.decode().then(() => {
    item.ready = true
    invalidate()
  }).catch(() => {
    unavailable = true
    configureMotion()
  })
}
resize.observe(dragArea)
resize.observe(document.querySelector('main'))
resize.observe(signature)
document.addEventListener('visibilitychange', () => document.hidden ? stop() : invalidate())

function configureMotion() {
  if (motion.matches && !rendererReady && !unavailable) {
    rendererReady = initRenderer()
    unavailable = !rendererReady
    if (rendererReady) populateParticles()
  }
  const wantsMotion = motion.matches && !unavailable
  root.classList.toggle('cinematic', wantsMotion)
  enabled = wantsMotion && [hero, ...chapters.map(item => item.feature)]
    .every(section => section.scrollHeight <= innerHeight + 1)
  root.classList.toggle('cinematic', enabled)
  if (enabled) {
    if (!width) measure()
    invalidate()
  } else {
    stop()
    hero.inert = false
    resetSections()
    setReadingRanges([])
    contact.style.removeProperty('--arrival')
    for (const {track} of readingTracks) {
      track.classList.remove('has-hold')
      track.style.removeProperty('--reading-top')
      track.style.removeProperty('--reading-hold')
    }
    for (const item of chapters) {
      item.journey.style.removeProperty('--chapter-runway')
      item.landing.style.removeProperty('top')
      item.feature.inert = item.demo.inert = false
      item.demo.closest('.study').inert = false
      item.demo.removeAttribute('style')
      item.image.removeAttribute('style')
      item.intro.forEach(line => line.style.removeProperty('--reveal'))
      item.lines.forEach(line => line.style.removeProperty('--line'))
      item.article.style.removeProperty('--heading')
      item.steps.forEach(step => step.classList.add('active'))
    }
  }
}

motion.addEventListener('change', configureMotion)
window.addEventListener('resize', configureMotion)
mobile.addEventListener('change', () => {
  if (!rendererReady || unavailable) return
  prepareShape()
  populateParticles()
  layoutDirty = true
  schedule()
})
canvas.addEventListener('webglcontextlost', () => {
  unavailable = true
  configureMotion()
})

let pointerTime = 0
dragArea.onpointerdown = event => {
  if (progress > 0 || !event.isPrimary || event.button !== 0) return
  pointerTime = event.timeStamp
  drag = true
  dragId = event.pointerId
  vx = vy = 0
  dragArea.setPointerCapture(dragId)
  dragArea.classList.add('dragging')
}
dragArea.onlostpointercapture = () => {
  drag = false
  dragArea.classList.remove('dragging')
}
dragArea.onpointermove = event => {
  if (progress > 0) return
  handX = (event.offsetX - dragArea.clientWidth / 2) / scale
  handY = (dragArea.clientHeight / 2 - event.offsetY) / scale
  if (drag) {
    const elapsed = Math.max(8, event.timeStamp - pointerTime)
    pointerTime = event.timeStamp
    const dx = -event.movementX * .007
    const dy = -event.movementY * .007
    vx = dx / elapsed
    vy = dy / elapsed
    yaw += dx
    pitch += dy
    schedule()
  } else if (!paused && !mobile.matches) {
    mx = (event.offsetX / dragArea.clientWidth - .5) * .55
    my = (event.offsetY / dragArea.clientHeight - .5) * .55
  }
}
dragArea.onpointerleave = () => { mx = my = 0; handX = handY = 9 }

const menu=get('shapes'),pick=get('pick'),toggle=get('particle-toggle')
function show(open){
  menu.hidden=!open;pick.setAttribute('aria-expanded',open)
  if(open) menu.children[select.selectedIndex].focus()
}
function change(i){
  if (!enabled || !rendererReady) return
  select.selectedIndex=(i+select.length)%select.length
  const m=mix*mix*(3-2*mix)
  from=from.map((v,j)=>v*(1-m)+to[j]*m)
  to=shape(select.value);mix=0
  upload('start',from,3);upload('end',to,3)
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
export function toggleParticles(){
  if (!enabled) return
  paused=!paused;sync();schedule()
}
toggle.onclick = toggleParticles
sync()
configureMotion()
