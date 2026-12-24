import { toggleParticles } from "./sculpture.js";
import { navigateTo, onScrollPosition } from "./scroll.js";
import { SCROLL_CONFIG } from "./sections.js";
import resumeUrl from "./Shabd_Srivastava_Resume.pdf?url";
document.querySelectorAll("a[download]").forEach(link => link.href = resumeUrl);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

document.documentElement.style.setProperty("--scroll-header-offset", `${SCROLL_CONFIG.headerOffset}px`);
const header = $(".site-header");
const progress = $("#scroll-progress");

const navSections = ["projects", "about", "skills", "experience", "contact"].map(id => ({ id, el: document.getElementById(id) }));
let activeSection;
function updateScroll(y, ranges, max) {

  let active = null;
  for (const item of navSections) {
    const start = ranges.find(range => range.id === item.id)?.start;
    const distance = start === undefined ? item.el.getBoundingClientRect().top : start - y;
    if (distance < window.innerHeight * .42) active = item.id;
  }
  header.classList.toggle("scrolled", y > 24);
  progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  if (active === activeSection) return;
  activeSection = active;
  $$(".nav-links a").forEach(link => {
    link.classList.toggle("active", active && link.getAttribute("href") === `#${active}`);
  });
  const activeLink = $(`.nav-links a[href="#${active || ""}"]`);
  const indicator = $("#nav-indicator");
  if (activeLink) {
    indicator.style.opacity = "1";
    indicator.style.left = `${activeLink.offsetLeft}px`;
    indicator.style.width = `${activeLink.offsetWidth}px`;
  } else {
    indicator.style.opacity = "0";
  }
}

onScrollPosition(updateScroll);
document.addEventListener("click", event => {
  const link = event.target.closest("a[href^='#']");
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const id = link.hash.slice(1);
  if (!document.getElementById(id)) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  navigateTo(id);
});

$("#command-key").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

$("#menu-trigger").addEventListener("click", event => {
  const open = event.currentTarget.getAttribute("aria-expanded") === "true";
  event.currentTarget.setAttribute("aria-expanded", String(!open));
  $("#nav-links").classList.toggle("open", !open);
});
$$(".nav-links a").forEach(link => link.addEventListener("click", () => {
  $("#nav-links").classList.remove("open");
  $("#menu-trigger").setAttribute("aria-expanded", "false");
}));

const statsObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    const el = entry.target;
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix || "";
    if (reducedMotion) {
      el.textContent = `${target}${suffix}`;
    } else {
      const start = performance.now();
      const duration = 900;
      function tick(now) {
        const progressValue = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progressValue, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (progressValue < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
    statsObserver.unobserve(el);
  });
}, { threshold: 0.5 });
$$("[data-count]").forEach(el => statsObserver.observe(el));

if (window.matchMedia("(pointer: fine)").matches && !reducedMotion) {
  $$(".magnetic").forEach(button => {
    button.addEventListener("pointermove", event => {
      const rect = button.getBoundingClientRect();
      button.style.transform = `translate(${(event.clientX - rect.left - rect.width / 2) * 0.12}px, ${(event.clientY - rect.top - rect.height / 2) * 0.12}px)`;
    });
    button.addEventListener("pointerleave", () => { button.style.transform = ""; });
  });
}

// Shawty packet simulation
const packetTargets = {
  send: ['client','lb','app','cache','app','analytics'],
  hit: ['app','cache','app'],
  miss: ['app','cache','db','app'],
  redis: ['app','cache','app','db'],
  db: ['app','db','app']
};
$$("[data-viz='shawty'] .simulation-controls button").forEach(button => {
  button.addEventListener("click", () => {
    const panel = button.closest("[data-viz='shawty']");
    const status = $(".simulation-status", panel);
    const mode = button.dataset.mode;
    const labels = {
      send: "Request accepted — packet routed through the load balancer.",
      hit: "Illustrative cache hit — returned before the database.",
      miss: "Illustrative cache miss — request sent to the database.",
      redis: "Illustrative Redis failure — application continues via database fallback.",
      db: "Illustrative database fallback — bounded retry behavior active."
    };
    status.textContent = `Illustrative simulation — ${labels[mode]}`;
    const layer = $(".packet-layer", panel);
    layer.replaceChildren();
    const packet = document.createElement("span");
    packet.className = "packet";
    layer.append(packet);
    const points = packetTargets[mode].map(name => {
      const node = $("." + name, panel);
      return {left: node.offsetLeft + "px", top: node.offsetTop + "px"};
    });
    packet.animate(points, reducedMotion ? 1 : points.length * 420).onfinish = () => packet.remove();
  });
});

$(".grad-stage").onclick = ({currentTarget: stage}) => {
  stage.setAttribute("aria-pressed", stage.getAttribute("aria-pressed") !== "true");
};

// DocuMind demo
const docContent = {
  summary: ["Demonstration summary", "Chunked document content is grouped by meaning, sent through a structured generation workflow, and returned as reusable study material."],
  flashcards: ["Demonstration flashcards", "Q: Why is chunking used?  A: To preserve context while fitting model input limits.<br><br>Q: What happens after extraction?  A: Text is grouped and prepared for structured generation."],
  notes: ["Demonstration study notes", "Key idea: extraction → chunking → structured generation. Preserve source context, validate model output shape, and keep generation separate from document storage."]
};
$$("[data-doc-tab]").forEach(button => {
  button.setAttribute("aria-pressed", button.classList.contains("active"));
  button.addEventListener("click", () => {
    $$("[data-doc-tab]").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    $$("[data-doc-tab]").forEach(tab => tab.setAttribute("aria-pressed", tab === button));
    const [title, body] = docContent[button.dataset.docTab];
    $("#doc-output").innerHTML = `<b>${title}</b><p>${body}</p>`;
  });
});

// Terminal
const terminalOutput = $("#terminal-output");
const terminalInput = $("#terminal-input");
const terminalHistory = [];
$("#terminal").addEventListener("click", event => {
  if (!event.target.closest("button") && !window.getSelection().toString()) terminalInput.focus({ preventScroll: true });
});
let historyIndex = 0;
const terminalCommands = {
  hello: "Hey, I’m Shabd. Try projects, skills or matrix.",
  help: "Available: hello, help, whoami, about, education, projects, skills, experience, contact, github, linkedin, resume, clear, date, theme, sudo hire me, matrix",
  whoami: "Shabd Srivastava — Information Technology student and builder",
  about: "I build intelligent systems and full-stack products, learning through implementation and iteration.",
  education: "B.Tech in Information Technology — IIEST Shibpur — 2024 to Present",
  projects: "Shawty — distributed backend\nDocuMind — AI document intelligence\nDiseaseDetect — machine learning / computer vision",
  skills: "Python, TypeScript, JavaScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, TensorFlow, Keras",
  experience: "2024–Present · Web Development Associate, Rebeca, Annual Fest, IIEST Shibpur\n2023–2024 · Independent AI and full-stack builder",
  contact: "shabdsrivastava19@gmail.com\n+91 87369 14818",
  github: "Opening GitHub...",
  linkedin: "Opening LinkedIn...",
  resume: "Opening résumé...",
  date: new Date().toString(),
  theme: "The portfolio uses a dark technical theme."
};

function appendTerminal(command, response) {
  const commandLine = document.createElement("p");
  commandLine.className = "command";
  commandLine.textContent = command;
  terminalOutput.append(commandLine);
  const responseLine = document.createElement("p");
  responseLine.className = "response";
  responseLine.textContent = response;
  terminalOutput.append(responseLine);
  terminalOutput.scrollTop = terminalOutput.scrollHeight;
}

function executeTerminal(raw) {
  const command = raw.trim();
  if (!command) return;
  terminalHistory.push(command);
  historyIndex = terminalHistory.length;
  const normalized = command.toLowerCase();
  if (normalized === "clear") {
    terminalOutput.replaceChildren();
  } else if (normalized === "sudo hire me") {
    appendTerminal(command, "Permission granted. Let's build something useful.");
  } else if (normalized === "matrix") {
    appendTerminal(command, "Matrix visualization active. Use Exit Matrix to return.");
    openMatrix();
  } else if (normalized === "github") {
    appendTerminal(command, terminalCommands.github);
    window.open("https://github.com/Shades19-afk", "_blank", "noopener");
  } else if (normalized === "linkedin") {
    appendTerminal(command, terminalCommands.linkedin);
    window.open("https://www.linkedin.com/in/shabd-srivastava-88904129a/", "_blank", "noopener");
  } else if (normalized === "resume") {
    appendTerminal(command, terminalCommands.resume);
    $(".hero-actions [download]").click();
  } else if (normalized === "date") {
    appendTerminal(command, new Date().toString());
  } else if (terminalCommands[normalized]) {
    appendTerminal(command, terminalCommands[normalized]);
  } else {
    appendTerminal(command, `command not found: ${command}. Try "help".`);
  }
}

$("#terminal-form").addEventListener("submit", event => {
  event.preventDefault();
  executeTerminal(terminalInput.value);
  terminalInput.value = "";
});
terminalInput.addEventListener("keydown", event => {
  if (event.key === "Tab" && !event.shiftKey && terminalInput.value) {
    const matches = Object.keys(terminalCommands).filter(key => key.startsWith(terminalInput.value));
    if (matches.length === 1 && matches[0] !== terminalInput.value) {
      event.preventDefault();
      terminalInput.value = matches[0];
    }
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    historyIndex = Math.max(0, historyIndex - 1);
    terminalInput.value = terminalHistory[historyIndex] || "";
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    historyIndex = Math.min(terminalHistory.length, historyIndex + 1);
    terminalInput.value = terminalHistory[historyIndex] || "";
  }
});
$$(".inline-command").forEach(button => button.addEventListener("click", () => executeTerminal(button.dataset.command)));

// Technology map
$("#view-toggle").addEventListener("click", event => {
  const list = !$("#technology-map").classList.contains("list-view");
  $("#technology-map").classList.toggle("list-view", list);
  event.currentTarget.setAttribute("aria-pressed", String(list));
  event.currentTarget.textContent = list ? "Graph view" : "List view";
});
$$(".domain-filters button").forEach(button => {
  button.addEventListener("click", () => {
    $$(".domain-filters button").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    $$(".tech-group").forEach(group => {
      group.classList.toggle("dimmed", button.dataset.filter !== "all" && group.dataset.domain !== button.dataset.filter);
    });
  });
});
// Copy email and back to top
$("#copy-email").addEventListener("click", async event => {
  const email = event.currentTarget.dataset.email;
  try {
    await navigator.clipboard.writeText(email);
  } catch {
    const area = document.createElement("textarea");
    area.value = email;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  const toast = $("#copied-toast");
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1800);
});
$("#back-to-top").addEventListener("click", () => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }));

// Command palette
const paletteBackdrop = $("#palette-backdrop");
const paletteSearch = $("#palette-search");
const paletteList = $("#palette-list");
let paletteIndex = 0;
let recentCommands = [];

const paletteCommands = [
  { label: "Navigate to projects", action: () => navigateTo("projects") },
  ...$$(".chapter").map(article => ({
    label: "View " + $("h2", article).textContent,
    action: () => navigateTo($(".landing", article).id)
  })),
  { label: "Navigate to about", action: () => navigateTo("about") },
  { label: "Navigate to experience", action: () => navigateTo("experience") },
  { label: "Navigate to skills", action: () => navigateTo("skills") },
  { label: "Navigate to contact", action: () => navigateTo("contact") },
  { label: "Download résumé", action: () => $(".hero-actions [download]").click() },
  { label: "Open GitHub", action: () => window.open("https://github.com/Shades19-afk", "_blank", "noopener") },
  { label: "Open LinkedIn", action: () => window.open("https://www.linkedin.com/in/shabd-srivastava-88904129a/", "_blank", "noopener") },
  { label: "Copy email", action: () => $("#copy-email").click() },
  { label: "Change particle shape", action: () => setTimeout(() => $("#pick").click(), 0) },
  { label: "Pause animations", action: () => toggleParticles() },
  { label: "Open terminal", action: () => navigateTo("terminal") },
  { label: "Toggle theme", action: () => document.documentElement.classList.toggle("light-theme") },
  { label: "Open mathematical playground", action: () => window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" }) }
];

function fuzzyMatch(text, query) {
  if (!query) return true;
  return text.toLowerCase().includes(query.toLowerCase());
}

function renderPalette() {
  const query = paletteSearch.value;
  const visible = paletteCommands.filter(command => fuzzyMatch(command.label, query));
  paletteIndex = Math.min(paletteIndex, Math.max(0, visible.length - 1));
  paletteList.replaceChildren();
  visible.forEach((command, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `palette-item${index === paletteIndex ? " active" : ""}`;
    button.innerHTML = `<span>${command.label}</span><small>${recentCommands.includes(command.label) ? "Recent" : "Command"}</small>`;
    button.addEventListener("mouseenter", () => { paletteIndex = index; renderPalette(); });
    button.addEventListener("click", () => executePaletteCommand(command));
    paletteList.append(button);
  });
}

function executePaletteCommand(command) {
  if (!recentCommands.includes(command.label)) recentCommands.unshift(command.label);
  recentCommands = recentCommands.slice(0, 5);
  closePalette();
  command.action();
}

function openPalette() {
  paletteBackdrop.classList.add("open");
  paletteBackdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("palette-open");
  paletteSearch.value = "";
  paletteIndex = 0;
  renderPalette();
  requestAnimationFrame(() => paletteSearch.focus());
}
function closePalette() {
  paletteBackdrop.classList.remove("open");
  paletteBackdrop.setAttribute("aria-hidden", "true");
  document.body.classList.remove("palette-open");
  $("#palette-trigger").focus();
}
$("#palette-trigger").addEventListener("click", openPalette);
paletteBackdrop.addEventListener("pointerdown", event => { if (event.target === paletteBackdrop) closePalette(); });
paletteSearch.addEventListener("input", () => { paletteIndex = 0; renderPalette(); });
paletteSearch.addEventListener("keydown", event => {
  const visible = paletteCommands.filter(command => fuzzyMatch(command.label, paletteSearch.value));
  if (event.key === "ArrowDown") { event.preventEvent?.(); event.preventDefault(); paletteIndex = Math.min(visible.length - 1, paletteIndex + 1); renderPalette(); }
  if (event.key === "ArrowUp") { event.preventEvent?.(); event.preventDefault(); paletteIndex = Math.max(0, paletteIndex - 1); renderPalette(); }
  if (event.key === "Enter" && visible[paletteIndex]) {
    event.preventDefault();
    executePaletteCommand(visible[paletteIndex]);
  }
  if (event.key === "Escape") closePalette();
});
paletteBackdrop.addEventListener("keydown", event => {
  if (event.key !== "Tab") return;
  const items = $$("button, input, [tabindex]:not([tabindex='-1'])", paletteBackdrop).filter(el => !el.disabled);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
window.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openPalette();
  }
  if (event.key === "Escape" && paletteBackdrop.classList.contains("open")) closePalette();
});

// Matrix easter egg
let matrixFrame = 0;
function openMatrix() {
  const overlay = $("#matrix-overlay");
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");
  document.body.classList.add("matrix-open");
  const canvas = $("#matrix-canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const columns = Math.floor(canvas.width / 20);
  const drops = Array(columns).fill(1);
  function drawMatrix() {
    ctx.fillStyle = "rgba(0,18,8,.12)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#54e6ae";
    ctx.font = "14px monospace";
    for (let i = 0; i < drops.length; i++) {
      const text = String.fromCharCode(0x30a0 + Math.random() * 96);
      ctx.fillText(text, i * 20, drops[i] * 20);
      if (drops[i] * 20 > canvas.height && Math.random() > 0.975) drops[i] = 0;
      drops[i]++;
    }
    if (overlay.classList.contains("open")) matrixFrame = requestAnimationFrame(drawMatrix);
  }
  drawMatrix();
}
function closeMatrix() {
  cancelAnimationFrame(matrixFrame);
  $("#matrix-overlay").classList.remove("open");
  $("#matrix-overlay").setAttribute("aria-hidden", "true");
  document.body.classList.remove("matrix-open");
}
$("#matrix-close").addEventListener("click", closeMatrix);

// Konami code
const konami = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"];
let konamiIndex = 0;
window.addEventListener("keydown", event => {
  if (event.key.toLowerCase() === konami[konamiIndex]?.toLowerCase()) {
    konamiIndex++;
    if (konamiIndex === konami.length) {
      openMatrix();
      konamiIndex = 0;
    }
  } else {
    konamiIndex = 0;
  }
});
