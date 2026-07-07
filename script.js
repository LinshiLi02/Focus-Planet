(function () {
  "use strict";

  const WORK_SECONDS = 52 * 60;
  const BREAK_SECONDS = 17 * 60;
  const STORAGE_KEY = "focusPlanetData";

  const FLOWER_TYPES = ["rose", "tulip", "daisy", "lavender", "sunflower"];

  const COLOR_PALETTES = {
    rose: ["#f48fb1", "#ec407a", "#e91e63", "#ff8a80", "#f06292"],
    tulip: ["#ff7043", "#ff5722", "#ff8a65", "#e57373", "#ffab91"],
    daisy: ["#fff59d", "#ffee58", "#fff176", "#ffe082", "#ffcc80"],
    lavender: ["#b39ddb", "#9575cd", "#ce93d8", "#ba68c8", "#9fa8da"],
    sunflower: ["#ffd54f", "#ffca28", "#ffb300", "#ffc107", "#ffab00"],
  };

  const PHASE = { IDLE: "idle", WORK: "work", BREAK: "break" };

  const PHASE_LABELS = {
    [PHASE.IDLE]: "准备开始",
    [PHASE.WORK]: "专注时间",
    [PHASE.BREAK]: "休息时间",
  };

  // ── DOM refs ──
  const $ = (id) => document.getElementById(id);
  const phaseLabel = $("phaseLabel");
  const timerDisplay = $("timerDisplay");
  const progressBar = $("progressBar");
  const btnStart = $("btnStart");
  const btnPause = $("btnPause");
  const btnReset = $("btnReset");
  const todaySlots = $("todaySlots");
  const todayMinutes = $("todayMinutes");
  const weekSlots = $("weekSlots");
  const weekBadge = $("weekBadge");
  const flowersEl = $("flowers");
  const planetHint = $("planetHint");
  const toast = $("toast");

  let tickInterval = null;
  let toastTimer = null;

  // ── Date helpers ──
  function getDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getWeekKey(date = new Date()) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const week1 = new Date(d.getFullYear(), 0, 4);
    const weekNum =
      1 +
      Math.round(
        ((d - week1) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7
      );
    return `${d.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;
  }

  function formatWeekLabel(weekKey) {
    const [year, w] = weekKey.split("-W");
    return `${year} 第 ${parseInt(w, 10)} 周`;
  }

  // ── Storage ──
  function defaultData() {
    return {
      weeks: {},
      daily: {},
      timer: {
        phase: PHASE.IDLE,
        remaining: WORK_SECONDS,
        running: false,
        lastTick: null,
      },
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      return { ...defaultData(), ...parsed, timer: { ...defaultData().timer, ...parsed.timer } };
    } catch {
      return defaultData();
    }
  }

  function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  let data = loadData();

  // ── Flower helpers ──
  function randomFrom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function randomFlower() {
    const type = randomFrom(FLOWER_TYPES);
    const color = randomFrom(COLOR_PALETTES[type]);
    const angle = Math.random() * Math.PI * 2;
    const radius = 18 + Math.random() * 28;
    const cx = 50 + Math.cos(angle) * radius * 0.55;
    const cy = 50 + Math.sin(angle) * radius * 0.55;
    return { type, color, x: cx, y: cy, id: Date.now() + Math.random() };
  }

  function flowerSVG(type, color) {
    const svgs = {
      rose: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 28 Q14 22 16 18 Q18 22 16 28" fill="#6d9b6d" stroke="none"/>
        <circle cx="16" cy="14" r="5" fill="${color}" opacity="0.7"/>
        <circle cx="13" cy="12" r="4" fill="${color}"/>
        <circle cx="19" cy="12" r="4" fill="${color}"/>
        <circle cx="16" cy="10" r="3.5" fill="${color}" opacity="0.85"/>
      </svg>`,
      tulip: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 28 L16 16" stroke="#6d9b6d" stroke-width="2" fill="none"/>
        <ellipse cx="16" cy="12" rx="5" ry="7" fill="${color}"/>
        <ellipse cx="12" cy="13" rx="3" ry="6" fill="${color}" opacity="0.8"/>
        <ellipse cx="20" cy="13" rx="3" ry="6" fill="${color}" opacity="0.8"/>
      </svg>`,
      daisy: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 28 L16 17" stroke="#6d9b6d" stroke-width="1.5" fill="none"/>
        <circle cx="16" cy="13" r="3" fill="#ffe082"/>
        ${[0, 45, 90, 135, 180, 225, 270, 315]
          .map(
            (a) =>
              `<ellipse cx="16" cy="8" rx="2" ry="5" fill="${color}" transform="rotate(${a} 16 13)"/>`
          )
          .join("")}
      </svg>`,
      lavender: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 28 L16 10" stroke="#6d9b6d" stroke-width="1.5" fill="none"/>
        ${[10, 13, 16, 19, 22]
          .map(
            (y) =>
              `<ellipse cx="16" cy="${y}" rx="3" ry="2" fill="${color}" opacity="0.85"/>`
          )
          .join("")}
      </svg>`,
      sunflower: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 28 L16 18" stroke="#6d9b6d" stroke-width="2" fill="none"/>
        <circle cx="16" cy="13" r="4" fill="#5d4037"/>
        ${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
          .map(
            (a) =>
              `<ellipse cx="16" cy="7" rx="2.2" ry="5" fill="${color}" transform="rotate(${a} 16 13)"/>`
          )
          .join("")}
      </svg>`,
    };
    return svgs[type] || svgs.daisy;
  }

  function ensureWeek(weekKey) {
    if (!data.weeks[weekKey]) {
      data.weeks[weekKey] = { flowers: [], slots: 0 };
    }
    return data.weeks[weekKey];
  }

  function ensureDay(dateKey) {
    if (!data.daily[dateKey]) {
      data.daily[dateKey] = { slots: 0, workMinutes: 0 };
    }
    return data.daily[dateKey];
  }

  // ── Slot completion ──
  function completeSlot() {
    const now = new Date();
    const dateKey = getDateKey(now);
    const weekKey = getWeekKey(now);

    const week = ensureWeek(weekKey);
    const day = ensureDay(dateKey);

    const flower = randomFlower();
    week.flowers.push(flower);
    week.slots += 1;
    day.slots += 1;
    day.workMinutes += WORK_SECONDS / 60;

    saveData(data);
    renderStats();
    renderPlanet();
    showToast("🌸 太棒了！一朵新花在你的星球上绽放了");
  }

  // ── Timer logic ──
  function phaseTotal(phase) {
    if (phase === PHASE.WORK) return WORK_SECONDS;
    if (phase === PHASE.BREAK) return BREAK_SECONDS;
    return WORK_SECONDS;
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateButtons() {
    const { phase, running } = data.timer;
    btnStart.disabled = running;
    btnPause.disabled = !running;
    btnStart.textContent = phase === PHASE.IDLE ? "Start" : running ? "Running…" : "Resume";
    if (!running && phase !== PHASE.IDLE) {
      btnStart.disabled = false;
      btnStart.textContent = "Resume";
    }
  }

  function renderTimer() {
    const { phase, remaining } = data.timer;
    const total = phaseTotal(phase === PHASE.IDLE ? PHASE.WORK : phase);

    phaseLabel.textContent = PHASE_LABELS[phase];
    phaseLabel.className = "phase-label" + (phase === PHASE.WORK ? " work" : phase === PHASE.BREAK ? " break" : "");

    timerDisplay.textContent = formatTime(remaining);

    const pct = phase === PHASE.IDLE ? 0 : ((total - remaining) / total) * 100;
    progressBar.style.width = `${pct}%`;
    progressBar.className = "timer-progress-bar" + (phase === PHASE.BREAK ? " break" : "");

    updateButtons();
  }

  function renderStats() {
    const dateKey = getDateKey();
    const weekKey = getWeekKey();
    const day = data.daily[dateKey] || { slots: 0, workMinutes: 0 };
    const week = data.weeks[weekKey] || { slots: 0 };

    todaySlots.textContent = day.slots;
    todayMinutes.textContent = day.workMinutes;
    weekSlots.textContent = week.slots;
    weekBadge.textContent = formatWeekLabel(weekKey);
  }

  function renderPlanet() {
    const weekKey = getWeekKey();
    const week = data.weeks[weekKey] || { flowers: [] };

    flowersEl.innerHTML = "";
    week.flowers.forEach((f) => {
      const el = document.createElement("div");
      el.className = "flower";
      el.style.left = `${f.x}%`;
      el.style.top = `${f.y}%`;
      el.title = f.type;
      el.innerHTML = flowerSVG(f.type, f.color);
      flowersEl.appendChild(el);
    });

    const count = week.flowers.length;
    planetHint.textContent =
      count === 0
        ? "完成一个 Slot，星球上就会开出一朵花"
        : `本周已种下 ${count} 朵花，继续加油！`;
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function tick() {
    const now = Date.now();
    const { lastTick, remaining } = data.timer;
    if (!lastTick) {
      data.timer.lastTick = now;
      return;
    }

    const elapsed = Math.floor((now - lastTick) / 1000);
    if (elapsed < 1) return;

    data.timer.lastTick = now;
    data.timer.remaining = Math.max(0, remaining - elapsed);

    if (data.timer.remaining === 0) {
      onPhaseEnd();
    }

    saveData(data);
    renderTimer();
  }

  function onPhaseEnd() {
    const { phase } = data.timer;

    if (phase === PHASE.WORK) {
      data.timer.phase = PHASE.BREAK;
      data.timer.remaining = BREAK_SECONDS;
      data.timer.lastTick = Date.now();
      showToast("☕ 专注完成！休息 17 分钟吧");
    } else if (phase === PHASE.BREAK) {
      completeSlot();
      data.timer.phase = PHASE.IDLE;
      data.timer.remaining = WORK_SECONDS;
      data.timer.running = false;
      data.timer.lastTick = null;
      stopTick();
    }

    saveData(data);
    renderTimer();
  }

  function startTick() {
    if (tickInterval) return;
    data.timer.lastTick = Date.now();
    tickInterval = setInterval(tick, 500);
  }

  function stopTick() {
    clearInterval(tickInterval);
    tickInterval = null;
  }

  function start() {
    if (data.timer.phase === PHASE.IDLE) {
      data.timer.phase = PHASE.WORK;
      data.timer.remaining = WORK_SECONDS;
    }
    data.timer.running = true;
    data.timer.lastTick = Date.now();
    saveData(data);
    startTick();
    renderTimer();
  }

  function pause() {
    data.timer.running = false;
    data.timer.lastTick = null;
    stopTick();
    saveData(data);
    renderTimer();
  }

  function reset() {
    stopTick();
    data.timer = {
      phase: PHASE.IDLE,
      remaining: WORK_SECONDS,
      running: false,
      lastTick: null,
    };
    saveData(data);
    renderTimer();
    showToast("计时器已重置");
  }

  // ── Resume timer on page load ──
  function resumeIfNeeded() {
    if (data.timer.running) {
      const now = Date.now();
      if (data.timer.lastTick) {
        const elapsed = Math.floor((now - data.timer.lastTick) / 1000);
        data.timer.remaining = Math.max(0, data.timer.remaining - elapsed);

        if (data.timer.remaining === 0) {
          onPhaseEnd();
          if (data.timer.running) startTick();
          return;
        }
      }
      data.timer.lastTick = now;
      startTick();
    }
    renderTimer();
  }

  // ── Events ──
  btnStart.addEventListener("click", start);
  btnPause.addEventListener("click", pause);
  btnReset.addEventListener("click", reset);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && data.timer.running) {
      tick();
    }
  });

  window.addEventListener("beforeunload", () => saveData(data));

  // ── Init ──
  renderStats();
  renderPlanet();
  resumeIfNeeded();
  renderTimer();
})();
