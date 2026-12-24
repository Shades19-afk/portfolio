export const SCROLL_CONFIG = Object.freeze({
  headerOffset: 96,
  mobileScale: .5,
  mobileWidth: 820,
  minimumHeight: 660,
  motionPreference: '(prefers-reduced-motion: reduce)',
  dampingMs: 58,
  approachVh: 51,
  jumpFraction: .62,
  snap: { quietMs: 105, durationMs: 340, proximity: .19, velocityLimit: 2.6, mobileScale: .62 },
  phases: {
    paper: { settle: .43, release: .68 },
    documind: { settle: 0, release: .82 },
    shawty: { settle: .22, release: .82, form: .39, transform: .68 },
    disease: { settle: .22, release: .82, form: .39, transform: .68 },
    documindEngineering: { settle: .16, release: 1 },
    shawtyEngineering: { settle: .16, release: 1 },
    diseaseDetectEngineering: { settle: .16, release: 1 },
    about: { settle: .08, release: 1 },
    skills: { settle: 0, release: 1 },
    experience: { settle: .24, release: 1 }
  },
  runwayVh: Object.freeze({
    heroSculpture: 70,
    particleTransformation: 100,
    documindShowcase: 120,
    documindEngineering: 140,
    shawtyShowcase: 120,
    shawtyEngineering: 140,
    diseaseDetectShowcase: 120,
    diseaseDetectEngineering: 140,
    about: 100,
    skills: 110,
    experience: 110
  })
})

const lead = document.querySelector('.about-lead')
const words = lead.textContent.split(' ').map(text => {
  const word = document.createElement('span')
  word.textContent = text
  return word
})
lead.replaceChildren(...words.flatMap(word => [word, ' ']))
const headings = [...document.querySelectorAll('.section-heading')]
const timeline = document.querySelector('.timeline')
const milestones = [...timeline.children]
const map = document.querySelector('.technology-map')
const inspector = document.querySelector('#tech-inspector')
const connections = map.querySelector('.map-lines')
const nodes = [...map.querySelectorAll('.tech-group button')]

// Positions are grouped by language, ML, frontend, backend and infrastructure.
const positions = [
  [29,32],[46,22],[65,30],
  [12,46],[17,68],[29,81],[9,23],[30,56],
  [79,17],[89,39],
  [71,53],[87,67],[70,80],[55,72],
  [44,87],[51,50],[82,88],[58,8],[32,9]
]
const links = [
  [0,3],[0,6],[0,7],[0,1],[1,2],[1,10],[2,8],[8,9],[9,10],[2,9],
  [3,4],[3,6],[4,5],[5,7],[7,15],[10,11],[10,12],[11,17],[12,13],
  [12,16],[13,14],[14,16],[14,5],[14,15],[15,1],[15,10],[15,13],
  [17,1],[17,8],[18,0],[18,17],[6,18]
]
nodes.forEach((node, index) => {
  const [x,y] = positions[index]
  node.style.setProperty('--x', x + '%')
  node.style.setProperty('--y', y + '%')
})
const paths = links.map(([from,to], i) => {
  const path = document.createElementNS(connections.namespaceURI,'path')
  path.setAttribute('pathLength','100')
  path.style.animationDelay = -i * .63 + 's'
  const track = path.cloneNode()
  track.classList.add('orbit')
  if (i % 3 === 0) path.classList.add('pulse')
  connections.append(track,path)
  return { path, track, from:nodes[from], to:nodes[to] }
})
function mapRoutes() {
  if (map.classList.contains('list-view')) return
  const points = new Map(nodes.map(node => [node, [node.offsetLeft, node.offsetTop]]))
  for (const {path, track, from, to} of paths) {
    const [x,y] = points.get(from)
    const [u,v] = points.get(to)
    path.setAttribute('d', `M${x} ${y} Q${(x+u)/2+(y-v)*.09} ${(y+v)/2+(u-x)*.09} ${u} ${v}`)
    track.setAttribute('d', path.getAttribute('d'))
  }
}
new ResizeObserver(mapRoutes).observe(map)
new IntersectionObserver(([entry]) => map.classList.toggle('running',entry.isIntersecting)).observe(map)
const ambient = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting)
})
for (const section of document.querySelectorAll('.study, .about')) ambient.observe(section)
let selected
function highlight(node) {
  for (const item of nodes) item.classList.toggle('selected', item === node)
  for (const {path,from,to} of paths) {
    path.classList.toggle('lit', from === node || to === node)
    path.classList.toggle('muted', Boolean(node && from !== node && to !== node))
  }
  inspector.textContent = node
    ? node.textContent + '  /  ' + node.dataset.projects
    : 'Select a technology to inspect where it was used.'
}
for (const node of nodes) {
  node.addEventListener('pointerenter', () => highlight(node))
  node.addEventListener('pointerleave', () => highlight(selected))
  node.addEventListener('focus', () => highlight(node))
  node.addEventListener('blur', () => highlight(selected))
  node.addEventListener('click', () => {
    selected = node
    highlight(node)
  })
}
document.querySelector('.domain-filters').addEventListener('click', event => {
  if (!event.target.matches('button')) return
  selected = null
  highlight(null)
  for (const {path,from,to} of paths) {
    path.classList.toggle('filtered', !!from.closest('.dimmed') && !!to.closest('.dimmed'))
  }
})

const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x))
let about, experience, skills, lastWord, lastTrack, lastGraph
export function measureSections() {
  for (const heading of headings) heading.origin = readingTop(heading)
  about = readingGeometry(lead)
  experience = readingGeometry(timeline)
  skills = readingGeometry(map)
  const trackLength = milestones.at(-1).offsetTop
  timeline.style.setProperty('--length', trackLength + 'px')
  lastWord = lastTrack = lastGraph = null
}

function readingGeometry(element) {
  const section = element.closest('.reading-track > section')
  const track = section.parentElement
  const top = parseFloat(track.style.getPropertyValue('--reading-top')) || 0
  const distance = parseFloat(track.style.getPropertyValue('--reading-hold')) || 0
  const start = track.getBoundingClientRect().top + scrollY - top
  const phase = SCROLL_CONFIG.phases[track.dataset.readingChapter]
  const end = distance ? start + distance * phase.settle : readingTop(element) - innerHeight * .44
  return { start: end - innerHeight * .5, end }
}

function readingTop(element) {
  const section = element.closest('.reading-track > section')
  return element.getBoundingClientRect().top - section.getBoundingClientRect().top
    + section.parentElement.getBoundingClientRect().top + scrollY
}

export function updateSections(y, height) {
  for (const heading of headings) {
    const reveal = smooth((y + height - heading.origin) / (height * .29))
    if (heading.reveal === reveal) continue
    heading.reveal = reveal
    heading.style.setProperty('--unfold',reveal)
  }
  const graph = smooth((y - skills.start) / (skills.end - skills.start))
  if (graph !== lastGraph) {
    map.style.setProperty('--connected', graph)
    lastGraph = graph
  }
  const reading = clamp((y - about.start) / (about.end - about.start))
  if (reading !== lastWord) {
    words.forEach((word, i) => {
      const amount = smooth((reading * (words.length + 3) - i) / 4)
      word.style.setProperty('--spoken', amount)
    })
    lastWord = reading
  }
  const t = clamp((y - experience.start) / (experience.end - experience.start))
  const travel = .5 * (smooth(t / .4) + smooth((t - .6) / .4))
  if (travel !== lastTrack) {
    timeline.style.setProperty('--travel',travel)
    milestones.forEach((entry,i) => {
      const distance = travel * (milestones.length - 1) - i
      entry.style.setProperty('--lit',smooth((distance + .48) / .48))
      entry.style.setProperty('--focus',smooth(1 - Math.abs(distance)))
    })
    lastTrack = travel
  }
}

export function resetSections() {
  headings.forEach(heading => heading.style.removeProperty('--unfold'))
  words.forEach(word => word.style.removeProperty('--spoken'))
  milestones.forEach(entry => {
    entry.style.removeProperty('--lit')
    entry.style.removeProperty('--focus')
  })
  timeline.style.removeProperty('--length')
  timeline.style.removeProperty('--travel')
  map.style.removeProperty('--connected')
}
