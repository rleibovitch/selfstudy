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
  document.querySelectorAll(".piece-ghost").forEach((el) => el.remove());
}

function capitalOf(name) {
  return STATES.find((state) => state.name === name).capital;
}

function statePath(name) {
  return document.querySelector(`.state[data-name="${CSS.escape(name)}"]`);
}

function selectMatchState(name) {
  document.querySelectorAll(".state.is-selected").forEach((el) => el.classList.remove("is-selected"));
  statePath(name).classList.add("is-selected");
  document.querySelector("#match-state").textContent = name;
}

function overMap(x, y) {
  const box = document.querySelector("#map-stage").getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

function overSelected(x, y) {
  const path = document.querySelector(".state.is-selected");
  const svg = document.querySelector("#us-map");
  if (!path || !svg) return false;
  const point = svg.createSVGPoint();
  point.x = x;
  point.y = y;
  const local = point.matrixTransform(svg.getScreenCTM().inverse());
  if (path.isPointInFill(local)) return true;
  const box = path.getBoundingClientRect();
  const pad = 22;
  return x >= box.left - pad && x <= box.right + pad && y >= box.top - pad && y <= box.bottom + pad;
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

function finishMatch() {
  if (!match) return;
  clearInterval(matchTimer);
  matchTimer = 0;
  const elapsed = Date.now() - match.started;
  const percent = Math.round((match.hits / match.tries) * 100);
  document.querySelector("#pieces").hidden = true;
  document.querySelector("#match-how").hidden = true;
  document.querySelector("#match-prompt").hidden = true;
  document.querySelector("#match-note").hidden = true;
  document.querySelector("#match-done").hidden = false;
  document.querySelector("#match-percent").textContent = String(percent);
  document.querySelector("#match-final-time").textContent = formatTime(elapsed);
  document.querySelector("#exit").hidden = true;
}

function advanceMatch(name) {
  statePath(name).classList.remove("is-selected");
  statePath(name).classList.add("is-done");
  match.queue.shift();
  document.querySelector("#match-count").textContent = String(match.hits);
  if (!match.queue.length) {
    window.setTimeout(finishMatch, 420);
    return;
  }
  match.current = match.queue[0];
  selectMatchState(match.current);
}

function placeCorrect(drag) {
  match.hits += 1;
  match.tries += 1;
  const name = match.current;
  const box = statePath(name).getBoundingClientRect();
  showMatchNote(nextCheer(), "yay");
  drag.piece.classList.add("is-used");
  drag.ghost.animate(
    [
      { left: `${drag.x}px`, top: `${drag.y}px`, opacity: 1 },
      { left: `${box.left + box.width / 2}px`, top: `${box.top + box.height / 2}px`, opacity: 0 },
    ],
    { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" },
  ).onfinish = () => drag.ghost.remove();
  advanceMatch(name);
}

function rejectPiece(drag) {
  match.tries += 1;
  if (navigator.vibrate) navigator.vibrate(70);
  const stage = document.querySelector("#map-stage");
  stage.classList.remove("is-err");
  void stage.offsetWidth;
  stage.classList.add("is-err");
  showMatchNote("Err", "err");
  const back = drag.piece.getBoundingClientRect();
  const bx = back.left + back.width / 2;
  const by = back.top + back.height / 2;
  const stateBox = document.querySelector(".state.is-selected").getBoundingClientRect();
  const sx = stateBox.left + stateBox.width / 2;
  const sy = stateBox.top + stateBox.height / 2;
  const dx = drag.x - sx;
  const dy = drag.y - sy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = drag.x + (dx / len) * 36;
  const ny = drag.y + (dy / len) * 36;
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
  const correct = drag.capital === capitalOf(match.current);
  if (overSelected(drag.x, drag.y) && correct) {
    placeCorrect(drag);
    return;
  }
  if (overMap(drag.x, drag.y) || overSelected(drag.x, drag.y)) {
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
  const queue = shuffle(STATES.map((state) => state.name));
  match = {
    queue,
    current: queue[0],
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
          <p class="how" id="match-how">Drag the capital onto the selected state.</p>
          <p class="match-prompt" id="match-prompt"><span id="match-state"></span></p>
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
  selectMatchState(match.current);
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
