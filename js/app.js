const COLS = 10;
const ROWS = 5;
const BALL = "#f6d36b";
const CHEER_DECK = ["Yay!", "Yay!", "Way to go!", "Woohoo!", "That's right!", "You got it!"];

const CATALOG = [
  {
    grade: "6th Grade",
    subjects: [
      {
        name: "Geography",
        practices: [
          {
            id: "us-capitals",
            style: "Quiz",
            title: "US Capitals",
            detail: "Name the capital in multiple choice",
          },
          {
            id: "us-capitals-match",
            style: "Match",
            title: "US Capitals",
            detail: "Drag each capital onto its state",
          },
        ],
      },
    ],
  },
];

const app = document.querySelector("#app");

let order = [];
let places = [];
let missed = [];
let round = "full";
let index = 0;
let score = 0;
let locked = false;
let roundToken = 0;
let cheerDeck = [];
let lastCheer = "";

function nextCheer() {
  if (cheerDeck.length === 0) {
    cheerDeck = shuffle(CHEER_DECK);
    const next = cheerDeck[cheerDeck.length - 1];
    if (next === lastCheer) {
      const swap = cheerDeck.findIndex((cheer) => cheer !== lastCheer);
      const top = cheerDeck.length - 1;
      [cheerDeck[top], cheerDeck[swap]] = [cheerDeck[swap], cheerDeck[top]];
    }
  }
  lastCheer = cheerDeck.pop();
  return lastCheer;
}

function shuffle(list) {
  const items = list.slice();
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function later(ms, fn) {
  const token = roundToken;
  window.setTimeout(() => {
    if (token !== roundToken) return;
    fn();
  }, ms);
}

function starPoints(cx, cy, outer, inner) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(" ");
}

function mapSvg(state) {
  const [x, y] = state.star;
  return `<svg viewBox="0 0 100 100" role="img" aria-label="Map of ${state.name} with a star at the capital">
    <path d="${state.d}" fill="#f6d36b" stroke="#2c6b45" stroke-width="1.35" stroke-linejoin="round" fill-rule="evenodd"/>
    <polygon points="${starPoints(x, y, 4.5, 1.85)}" fill="#fff4b0" stroke="#9a5b00" stroke-width="0.7" stroke-linejoin="round"/>
  </svg>`;
}

function visualIndexForScore(scoreValue) {
  const place = scoreValue - 1;
  const rowFromBottom = Math.floor(place / COLS);
  const col = place % COLS;
  const row = ROWS - 1 - rowFromBottom;
  return row * COLS + col;
}

function pocketForPlace(place) {
  const tray = document.querySelector("#tray");
  return tray.querySelector(`[data-pocket="${visualIndexForScore(place)}"]`);
}

function fillPocket(pocket, color) {
  if (!pocket) return;
  pocket.classList.add("filled");
  pocket.style.setProperty("--ball", color);
}

function flipPocket(place, kind) {
  const pocket = pocketForPlace(place);
  if (!pocket) return;
  pocket.classList.remove("missed", "checked", "missed-red");
  pocket.classList.add(kind);
}

function markMiss(place) {
  flipPocket(place, "missed");
}

function dropBall(place) {
  const tray = document.querySelector("#tray");
  const pocket = pocketForPlace(place);
  const color = BALL;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !pocket) {
    fillPocket(pocket, color);
    return;
  }
  const ball = document.createElement("div");
  ball.className = "drop";
  const size = pocket.getBoundingClientRect().width;
  ball.style.width = `${size}px`;
  ball.style.height = `${size}px`;
  ball.style.background = `radial-gradient(circle at 32% 28%, #fff 0 12%, ${color} 34%)`;
  tray.appendChild(ball);
  const trayRect = tray.getBoundingClientRect();
  const pocketRect = pocket.getBoundingClientRect();
  const startX = (trayRect.width - size) / 2;
  const endX = pocketRect.left - trayRect.left;
  const endY = pocketRect.top - trayRect.top;
  ball.style.left = `${startX}px`;
  ball.style.top = `${-size * 0.15}px`;
  const dx = endX - startX;
  const anim = ball.animate(
    [
      { transform: "translate(0px, 0px)" },
      { transform: `translate(${dx}px, ${endY + size * 0.15}px)`, offset: 0.78 },
      { transform: `translate(${dx}px, ${endY + size * 0.45}px) scale(1.08, 0.88)`, offset: 0.9 },
      { transform: `translate(${dx}px, ${endY + size * 0.15}px) scale(1, 1)` },
    ],
    { duration: 560, easing: "cubic-bezier(.25,.7,.3,1)" },
  );
  anim.onfinish = () => {
    fillPocket(pocket, color);
    ball.remove();
  };
}

function distractors(state) {
  return shuffle(STATES.filter((item) => item.capital !== state.capital).map((item) => item.capital)).slice(0, 3);
}

function showQuestion() {
  locked = false;
  const state = order[index];
  document.querySelector("#progress-label").textContent = round === "review" ? "Missed" : "State";
  document.querySelector("#progress").textContent = String(index + 1);
  document.querySelector("#round-total").textContent = String(order.length);
  document.querySelector("#state-name").textContent = state.name;
  document.querySelector("#map").innerHTML = mapSvg(state);
  const feedback = document.querySelector("#feedback");
  feedback.textContent = "";
  feedback.className = "feedback";
  const answers = document.querySelector("#answers");
  answers.replaceChildren();
  for (const capital of shuffle([state.capital, ...distractors(state)])) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice";
    button.dataset.capital = capital;
    button.textContent = capital;
    button.addEventListener("click", () => choose(capital, state));
    answers.appendChild(button);
  }
}

function advance() {
  index += 1;
  if (index >= order.length) showResults();
  else showQuestion();
}

function choose(pick, state) {
  if (locked) return;
  locked = true;
  const correct = pick === state.capital;
  for (const button of document.querySelectorAll(".choice")) {
    button.disabled = true;
    if (button.dataset.capital === state.capital) button.classList.add("is-correct");
    else if (button.dataset.capital === pick) button.classList.add("is-wrong");
  }
  const feedback = document.querySelector("#feedback");
  const place = round === "review" ? places[index] : index + 1;
  if (correct) {
    feedback.textContent = nextCheer();
    feedback.className = "feedback yay";
    score += 1;
    document.querySelector("#score").textContent = String(score);
    if (round === "review") {
      flipPocket(place, "checked");
      missed = missed.filter((item) => item.place !== place);
    } else {
      dropBall(place);
    }
    later(780, advance);
  } else {
    feedback.textContent = `The capital is ${state.capital}.`;
    feedback.className = "feedback miss";
    if (round === "review") flipPocket(place, "missed-red");
    else {
      missed.push({ state, place });
      markMiss(place);
    }
    later(1700, advance);
  }
}

function showResults() {
  document.querySelector("#card").hidden = true;
  document.querySelector("#how").hidden = true;
  const done = document.querySelector("#done");
  done.hidden = false;
  document.querySelector("#done-kicker").textContent = round === "review" ? "That's the states you missed." : "That's all 50 states.";
  document.querySelector("#final-score").textContent = String(score);
  document.querySelector("#perfect").hidden = score !== 50;
  document.querySelector("#review").hidden = missed.length === 0;
  document.querySelector("#exit").hidden = true;
}

function startReview() {
  roundToken += 1;
  const queue = missed.slice();
  order = queue.map((item) => item.state);
  places = queue.map((item) => item.place);
  index = 0;
  round = "review";
  locked = false;
  document.querySelector("#card").hidden = false;
  document.querySelector("#done").hidden = true;
  document.querySelector("#how").hidden = false;
  document.querySelector("#how").textContent = "Practice the states you missed.";
  document.querySelector("#exit").hidden = false;
  showQuestion();
}

function pocketMarkup() {
  let html = "";
  for (let i = 0; i < COLS * ROWS; i++) html += `<span class="pocket" data-pocket="${i}"></span>`;
  return html;
}

function startGame() {
  roundToken += 1;
  clearMatch();
  order = shuffle(STATES);
  places = [];
  missed = [];
  round = "full";
  index = 0;
  score = 0;
  locked = false;
  cheerDeck = [];
  lastCheer = "";
  app.className = "cabinet";
  app.innerHTML = `
    <main class="game">
      <div class="topbar">
        <div>
          <p class="eyebrow">6th Grade Geography</p>
          <h1>US Capitals</h1>
        </div>
        <button type="button" class="exit" id="exit">Exit</button>
      </div>
      <p class="tally" aria-live="polite"><strong id="score">0</strong><span>/ 50 correct</span></p>
      <div class="tray" id="tray">${pocketMarkup()}</div>
      <p class="how" id="how">A right answer drops a ball.</p>
      <section class="card" id="card">
        <p class="progress"><span id="progress-label">State</span> <span id="progress">1</span> of <span id="round-total">50</span></p>
        <h2>What is the capital of <span class="state-name" id="state-name"></span>?</h2>
        <div class="map" id="map"></div>
        <p class="feedback" id="feedback" aria-live="polite"></p>
        <div class="answers" id="answers"></div>
      </section>
      <section class="done" id="done" hidden>
        <p class="done-kicker" id="done-kicker">That's all 50 states.</p>
        <p class="done-total"><strong id="final-score">0</strong><span> / 50</span></p>
        <p class="perfect" id="perfect" hidden>Perfect score.</p>
        <button type="button" class="review" id="review" hidden>Want to practice the States you missed?</button>
        <button type="button" class="again" id="again">Practice again?</button>
        <button type="button" class="back" id="back">Back to 6th grade</button>
      </section>
    </main>`;
  document.querySelector("#exit").addEventListener("click", () => {
    roundToken += 1;
    renderHome();
  });
  document.querySelector("#review").addEventListener("click", startReview);
  document.querySelector("#again").addEventListener("click", startGame);
  document.querySelector("#back").addEventListener("click", renderHome);
  showQuestion();
}

let matchTimer = 0;
let match = null;

function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function clearMatch() {
  clearInterval(matchTimer);
  matchTimer = 0;
  match = null;
  document.querySelectorAll(".piece-ghost, .state-cheer, .confetti").forEach((el) => el.remove());
}

function capitalOf(name) {
  return STATES.find((state) => state.name === name).capital;
}

function statePath(name) {
  return document.querySelector(`.state[data-name="${CSS.escape(name)}"]`);
}

const POSTAL = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO",
  Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH",
  Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

function svgLocal(x, y) {
  const svg = document.querySelector("#us-map");
  const point = svg.createSVGPoint();
  point.x = x;
  point.y = y;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

function stateAt(x, y) {
  const svg = document.querySelector("#us-map");
  if (!svg) return null;
  const local = svgLocal(x, y);
  for (const path of svg.querySelectorAll(".state")) {
    if (path.isPointInFill(local)) return path.dataset.name;
  }
  return null;
}

function highlightState(name) {
  document.querySelectorAll(".state.is-hot").forEach((el) => {
    if (el.dataset.name !== name) el.classList.remove("is-hot");
  });
  if (name) statePath(name).classList.add("is-hot");
}

function labelSpot(path) {
  const box = path.getBBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  let best = null;
  let bestScore = -Infinity;
  const cols = 16;
  const rows = 16;
  for (let iy = 0; iy <= rows; iy += 1) {
    for (let ix = 0; ix <= cols; ix += 1) {
      const x = box.x + (box.width * ix) / cols;
      const y = box.y + (box.height * iy) / rows;
      if (!path.isPointInFill(new DOMPoint(x, y))) continue;
      const pad = Math.min(box.width, box.height) * 0.14;
      let room = 0;
      for (const [dx, dy] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
        if (path.isPointInFill(new DOMPoint(x + dx, y + dy))) room += 1;
      }
      const score = room * 5 - Math.hypot(x - cx, y - cy) / Math.max(box.width, box.height);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  const point = best || { x: cx, y: cy };
  const name = path.dataset.name;
  const words = name.split(" ");
  let lines = words.length === 2 ? words : [name];
  const longest = Math.max(...lines.map((line) => line.length));
  let size = Math.min(box.width / (longest * 0.58), box.height / (lines.length * 1.15), 18);
  if (size < 7.5) {
    lines = [POSTAL[name]];
    size = Math.min(Math.max(box.width / 2.2, 6), box.height * 0.7, 12);
  }
  return { x: point.x, y: point.y, size, lines };
}

const CALLOUT = new Set([
  "Connecticut",
  "Delaware",
  "Maryland",
  "Massachusetts",
  "New Hampshire",
  "New Jersey",
  "Rhode Island",
  "Vermont",
]);

function drawInsideLabel(svg, spot) {
  const ns = "http://www.w3.org/2000/svg";
  const text = document.createElementNS(ns, "text");
  text.setAttribute("class", "state-label");
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("font-size", String(spot.size));
  spot.lines.forEach((line, index) => {
    const tspan = document.createElementNS(ns, "tspan");
    tspan.textContent = line;
    tspan.setAttribute("x", String(spot.x));
    tspan.setAttribute("y", String(spot.y + (index - (spot.lines.length - 1) / 2) * spot.size));
    text.appendChild(tspan);
  });
  svg.appendChild(text);
}

function drawCallouts(svg, items) {
  const ns = "http://www.w3.org/2000/svg";
  items.sort((a, b) => a.y - b.y);
  const gap = 22;
  for (const item of items) item.labelY = item.y;
  for (let i = 1; i < items.length; i += 1) {
    items[i].labelY = Math.max(items[i].labelY, items[i - 1].labelY + gap);
  }
  const overflow = items[items.length - 1].labelY - 572;
  if (overflow > 0) {
    for (const item of items) item.labelY -= overflow;
  }
  if (items[0].labelY < 28) {
    const shift = 28 - items[0].labelY;
    for (const item of items) item.labelY += shift;
  }
  const labelX = 924;
  for (const item of items) {
    const x2 = labelX - 8;
    const line = document.createElementNS(ns, "path");
    line.setAttribute("class", "leader");
    line.setAttribute(
      "d",
      `M${item.x.toFixed(1)},${item.y.toFixed(1)} L${x2.toFixed(1)},${item.labelY.toFixed(1)}`,
    );
    svg.appendChild(line);
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("class", "leader-dot");
    dot.setAttribute("cx", String(item.x));
    dot.setAttribute("cy", String(item.y));
    dot.setAttribute("r", "2.6");
    svg.appendChild(dot);
    const text = document.createElementNS(ns, "text");
    text.setAttribute("class", "state-label callout");
    text.setAttribute("x", String(labelX));
    text.setAttribute("y", String(item.labelY));
    text.textContent = item.name;
    svg.appendChild(text);
  }
}

function labelStates() {
  const svg = document.querySelector("#us-map");
  const callouts = [];
  for (const path of svg.querySelectorAll(".state")) {
    const spot = labelSpot(path);
    if (CALLOUT.has(path.dataset.name)) {
      callouts.push({ name: path.dataset.name, x: spot.x, y: spot.y });
      continue;
    }
    drawInsideLabel(svg, spot);
  }
  if (callouts.length) drawCallouts(svg, callouts);
}

function moveGhost(ghost, x, y) {
  ghost.style.left = `${x}px`;
  ghost.style.top = `${y}px`;
}

function showMatchNote(text, kind) {
  const note = document.querySelector("#match-note");
  note.textContent = text;
  note.className = `match-note ${kind}`;
}

function cheerFromState(name, text, finale) {
  const box = statePath(name).getBoundingClientRect();
  const cheer = document.createElement("p");
  cheer.className = "state-cheer";
  cheer.setAttribute("role", "status");
  cheer.textContent = text;
  cheer.style.left = `${box.left + box.width / 2}px`;
  cheer.style.top = `${box.top + box.height / 2}px`;
  document.body.appendChild(cheer);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    window.setTimeout(() => cheer.remove(), 1400);
  } else {
    cheer.animate(
      [
        { transform: "translate(-50%, -40%) scale(0.35)", opacity: 0 },
        { transform: "translate(-50%, -80%) scale(1.12)", opacity: 1, offset: 0.2 },
        { transform: "translate(-50%, -140%) scale(1)", opacity: 1, offset: 0.62 },
        { transform: "translate(-50%, -180%) scale(1)", opacity: 0 },
      ],
      { duration: finale ? 1600 : 1100, easing: "ease-out", fill: "forwards" },
    ).onfinish = () => cheer.remove();
  }
  if (finale && !reduce) burstConfetti(box.left + box.width / 2, box.top + box.height / 2);
}

function burstConfetti(x, y) {
  const colors = ["#bf0a30", "#ffffff", "#002868"];
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  const reach = Math.max(window.innerWidth, window.innerHeight) * 0.55;
  for (let i = 0; i < 120; i += 1) {
    const bit = document.createElement("i");
    const color = colors[i % 3];
    bit.style.background = color;
    bit.style.left = `${x}px`;
    bit.style.top = `${y}px`;
    bit.style.width = `${6 + Math.random() * 7}px`;
    bit.style.height = `${9 + Math.random() * 11}px`;
    layer.appendChild(bit);
    const angle = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * reach;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist * 0.72 + 40 + Math.random() * 180;
    const rot = Math.random() * 720 - 360;
    bit.animate(
      [
        { transform: "translate(-50%, -50%) rotate(0deg) scale(0.4)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy * 0.45}px)) rotate(${rot * 0.4}deg) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot}deg) scale(1)`, opacity: 0 },
      ],
      { duration: 1400 + Math.random() * 800, easing: "cubic-bezier(.12,.7,.2,1)", fill: "forwards", delay: Math.random() * 80 },
    );
  }
  window.setTimeout(() => layer.remove(), 2500);
}

function finishMatch() {
  if (!match) return;
  clearInterval(matchTimer);
  matchTimer = 0;
  const elapsed = Date.now() - match.started;
  const percent = Math.round((match.hits / match.tries) * 100);
  document.querySelector("#pieces").hidden = true;
  document.querySelector("#match-how").hidden = true;
  document.querySelector("#match-note").hidden = true;
  document.querySelector("#match-done").hidden = false;
  document.querySelector("#match-percent").textContent = String(percent);
  document.querySelector("#match-final-time").textContent = formatTime(elapsed);
  document.querySelector("#exit").hidden = true;
}

function placeCorrect(drag, name) {
  match.hits += 1;
  match.tries += 1;
  match.left.delete(name);
  const path = statePath(name);
  path.classList.remove("is-hot");
  path.classList.add("is-done");
  const box = path.getBoundingClientRect();
  const finale = match.left.size === 0;
  cheerFromState(name, nextCheer(), finale);
  drag.piece.classList.add("is-used");
  drag.ghost.animate(
    [
      { left: `${drag.x}px`, top: `${drag.y}px`, opacity: 1 },
      { left: `${box.left + box.width / 2}px`, top: `${box.top + box.height / 2}px`, opacity: 0 },
    ],
    { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" },
  ).onfinish = () => drag.ghost.remove();
  document.querySelector("#match-count").textContent = String(match.hits);
  if (finale) window.setTimeout(finishMatch, 900);
}

function rejectPiece(drag) {
  match.tries += 1;
  if (navigator.vibrate) navigator.vibrate(70);
  showMatchNote("Try again", "err");
  const back = drag.piece.getBoundingClientRect();
  const bx = back.left + back.width / 2;
  const by = back.top + back.height / 2;
  const nx = drag.x + (drag.x - bx) * 0.08;
  const ny = drag.y - 28;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    drag.ghost.remove();
    return;
  }
  drag.ghost.animate(
    [
      { left: `${drag.x}px`, top: `${drag.y}px` },
      { left: `${nx}px`, top: `${ny}px`, offset: 0.28 },
      { left: `${bx}px`, top: `${by}px` },
    ],
    { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" },
  ).onfinish = () => drag.ghost.remove();
}

function finishDrop() {
  const drag = match && match.dragging;
  if (!drag) return;
  match.dragging = null;
  highlightState(null);
  const name = stateAt(drag.x, drag.y);
  const path = name && statePath(name);
  if (name && !path.classList.contains("is-done") && drag.capital === capitalOf(name)) {
    placeCorrect(drag, name);
    return;
  }
  if (name) {
    rejectPiece(drag);
    return;
  }
  drag.ghost.remove();
}

function dragPiece(event, capital) {
  if (!match || match.dragging || event.currentTarget.classList.contains("is-used")) return;
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();
  const piece = event.currentTarget;
  try {
    piece.setPointerCapture(event.pointerId);
  } catch {
    /* Synthetic drags and some browsers skip capture. */
  }
  const ghost = document.createElement("div");
  ghost.className = "piece-ghost";
  ghost.textContent = capital;
  document.body.appendChild(ghost);
  moveGhost(ghost, event.clientX, event.clientY);
  match.dragging = { capital, ghost, piece, x: event.clientX, y: event.clientY, pointerId: event.pointerId };

  function move(ev) {
    if (!match || !match.dragging || ev.pointerId !== event.pointerId) return;
    match.dragging.x = ev.clientX;
    match.dragging.y = ev.clientY;
    moveGhost(ghost, ev.clientX, ev.clientY);
    highlightState(stateAt(ev.clientX, ev.clientY));
  }
  function up(ev) {
    if (ev.pointerId !== event.pointerId) return;
    piece.removeEventListener("pointermove", move);
    piece.removeEventListener("pointerup", up);
    piece.removeEventListener("pointercancel", up);
    if (match && match.dragging) {
      match.dragging.x = ev.clientX;
      match.dragging.y = ev.clientY;
    }
    finishDrop();
  }
  piece.addEventListener("pointermove", move);
  piece.addEventListener("pointerup", up);
  piece.addEventListener("pointercancel", up);
}

function matchMarkup() {
  const paths = US_MAP.states.map((state) => `<path class="state" data-name="${state.name}" d="${state.d}"></path>`).join("");
  return `<svg id="us-map" viewBox="${US_MAP.viewBox}" role="img" aria-label="Map of the United States">${paths}</svg>`;
}

function startMatch() {
  roundToken += 1;
  clearMatch();
  cheerDeck = [];
  lastCheer = "";
  match = {
    left: new Set(STATES.map((state) => state.name)),
    hits: 0,
    tries: 0,
    started: Date.now(),
    dragging: null,
  };
  app.className = "cabinet match-board";
  app.innerHTML = `
    <main class="game match-game">
      <div class="topbar">
        <div>
          <p class="eyebrow">Match · 6th Grade Geography</p>
          <h1>US Capitals</h1>
        </div>
        <p class="tally" aria-live="polite"><strong id="match-time">0:00</strong><span><span id="match-count">0</span> / 50</span></p>
        <button type="button" class="exit" id="exit">Exit</button>
      </div>
      <div class="match-play">
        <div class="map-stage" id="map-stage">${matchMarkup()}</div>
        <aside class="match-side">
          <p class="how" id="match-how">Drag a capital onto its state.</p>
          <p class="match-note" id="match-note" aria-live="polite"></p>
          <div class="pieces" id="pieces"></div>
          <section class="done" id="match-done" hidden>
            <p class="done-kicker">You matched all 50 states.</p>
            <p class="done-total"><strong id="match-percent">0</strong><span>%</span></p>
            <p class="match-final-time" id="match-final-time">0:00</p>
            <button type="button" class="again" id="again">Practice again?</button>
            <button type="button" class="back" id="back">Back to 6th grade</button>
          </section>
        </aside>
      </div>
    </main>`;
  const pieces = document.querySelector("#pieces");
  for (const capital of shuffle(STATES.map((state) => state.capital))) {
    const piece = document.createElement("button");
    piece.type = "button";
    piece.className = "piece";
    piece.textContent = capital;
    piece.addEventListener("pointerdown", (event) => dragPiece(event, capital));
    pieces.appendChild(piece);
  }
  labelStates();
  matchTimer = window.setInterval(() => {
    if (!match) return;
    const clock = document.querySelector("#match-time");
    if (clock) clock.textContent = formatTime(Date.now() - match.started);
  }, 250);
  document.querySelector("#exit").addEventListener("click", renderHome);
  document.querySelector("#again").addEventListener("click", startMatch);
  document.querySelector("#back").addEventListener("click", renderHome);
}

function renderHome() {
  roundToken += 1;
  clearMatch();
  app.className = "";
  const grades = CATALOG.map((grade) => {
    const subjects = grade.subjects
      .map((subject) => {
        const practices = subject.practices
          .map(
            (practice) => `
            <button type="button" class="practice" data-practice="${practice.id}">
              <span>
                <em class="style">${practice.style}</em>
                <strong>${practice.title}</strong>
                <small>${practice.detail}</small>
              </span>
            </button>`,
          )
          .join("");
        return `<p class="subject">${subject.name}</p>${practices}`;
      })
      .join("");
    return `<section class="shelf"><h2>${grade.grade}</h2>${subjects}</section>`;
  }).join("");

  app.innerHTML = `
    <main class="home">
      <div class="logo-balls" aria-hidden="true">
        <i style="background:#f6d36b"></i>
        <i style="background:#f6d36b"></i>
        <i style="background:#f6d36b"></i>
        <i style="background:#f6d36b"></i>
        <i style="background:#f6d36b"></i>
      </div>
      <h1>Self-Study</h1>
      <p class="tagline">Practice for the test.</p>
      ${grades}
    </main>`;

  app.querySelector('[data-practice="us-capitals"]').addEventListener("click", startGame);
  app.querySelector('[data-practice="us-capitals-match"]').addEventListener("click", startMatch);
}

renderHome();
