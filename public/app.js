// Kid-friendly episode browser + player. All viewing progress lives in localStorage.
(() => {
  const $ = (id) => document.getElementById(id);
  const STORE = "pokemonTV.v1";

  // ---------- persisted state ----------
  // progress: { [key]: { t: seconds, d: duration, w: watched, u: updatedAt } }
  // key is "s21e5" for numbered episodes, "m1234" for other videos.
  const saved = load();
  function load() {
    try {
      return { progress: {}, season: null, ...JSON.parse(localStorage.getItem(STORE) || "{}") };
    } catch {
      return { progress: {}, season: null };
    }
  }
  function persist() {
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch {}
  }

  // ---------- catalog ----------
  let seasons = [];
  let extras = [];
  let order = []; // every playable item in watch order
  const keyOf = (ep) => (ep.season != null ? `s${ep.season}e${ep.episode}` : `m${ep.id}`);
  const prog = (ep) => saved.progress[keyOf(ep)];
  const seasonHue = (s) => (s * 47 + 200) % 360;
  const artBg = (ep) => {
    const h = ep.season != null ? seasonHue(ep.season) : 320;
    return `linear-gradient(135deg, hsl(${h} 80% 58%), hsl(${(h + 40) % 360} 75% 38%))`;
  };
  const titleOf = (ep) =>
    ep.season != null ? `עונה ${ep.season} · פרק ${epNum(ep)}` : cleanName(ep.name);
  const epNum = (ep) => ep.number ?? ep.episode;
  const cleanName = (n) => n.replace(/\.(mp4|mkv|m4v|webm|mov|avi)$/i, "").replace(/[_.]+/g, " ");

  async function loadCatalog() {
    $("loadingScreen").hidden = false;
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch("/api/catalog");
        if (!r.ok) throw new Error(r.status);
        const data = await r.json();
        seasons = data.seasons;
        extras = data.extras;
        order = [...seasons.flatMap((s) => s.episodes), ...extras];
        break;
      } catch {
        $("loadingText").textContent = "עוד רגע… מחפש את כל הפרקים";
        await new Promise((r) => setTimeout(r, Math.min(2000 * (attempt + 1), 8000)));
      }
    }
    $("loadingScreen").hidden = true;
    render();
  }

  // ---------- home screen ----------
  function lastWatched() {
    let best = null;
    for (const ep of order) {
      const p = prog(ep);
      if (p && (!best || p.u > best.p.u)) best = { ep, p };
    }
    return best;
  }
  function nextOf(ep) {
    const i = order.findIndex((e) => e.id === ep.id);
    return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
  }

  function render() {
    renderHero();
    renderContinue();
    renderSeasons();
    renderEpisodes();
    renderExtras();
  }

  function renderHero() {
    if (!order.length) return;
    const last = lastWatched();
    let ep, label, eyebrow;
    if (!last) {
      ep = order[0];
      eyebrow = "בואו נתחיל!";
      label = "התחילו לצפות";
    } else if (last.p.w) {
      ep = nextOf(last.ep) || last.ep;
      eyebrow = "הפרק הבא שלכם";
      label = "צפו עכשיו";
    } else {
      ep = last.ep;
      eyebrow = "ממשיכים לצפות";
      label = "המשך";
    }
    const p = prog(ep);
    $("hero").hidden = false;
    $("heroArt").style.background = artBg(ep);
    $("heroNumber").textContent = ep.season != null ? epNum(ep) : "🎬";
    setThumb($("heroArt"), ep);
    $("heroEyebrow").textContent = eyebrow;
    $("heroTitle").textContent = titleOf(ep);
    const pct = p && !p.w && p.d ? Math.min(100, (p.t / p.d) * 100) : 0;
    $("heroProgressWrap").hidden = !pct;
    $("heroProgress").style.width = `${pct}%`;
    $("heroMeta").textContent = pct ? `נשארו עוד ${Math.max(1, Math.ceil((p.d - p.t) / 60))} דקות` : ep.duration ? `${Math.round(ep.duration / 60)} דקות` : "";
    $("heroPlayLabel").textContent = label;
    $("heroPlay").onclick = () => play(ep);
  }

  function renderContinue() {
    const items = order
      .filter((ep) => {
        const p = prog(ep);
        return p && !p.w && p.t > 5;
      })
      .sort((a, b) => prog(b).u - prog(a).u)
      .slice(0, 12);
    $("continueRow").hidden = items.length < 2; // the hero already shows a single one
    $("continueList").replaceChildren(...items.map(episodeCard));
  }

  function seasonStats(s) {
    const watched = s.episodes.filter((ep) => prog(ep)?.w).length;
    return { watched, total: s.episodes.length };
  }

  function currentSeason() {
    const last = lastWatched();
    const wanted = saved.season ?? last?.ep.season ?? seasons[0]?.season;
    return seasons.find((s) => s.season === wanted) || seasons[0];
  }

  function renderSeasons() {
    $("seasonsRow").hidden = !seasons.length;
    const active = currentSeason();
    $("seasonList").replaceChildren(
      ...seasons.map((s) => {
        const { watched, total } = seasonStats(s);
        const b = document.createElement("button");
        b.className = "season-chip" + (s === active ? " active" : "");
        const h = seasonHue(s.season);
        b.style.background = `linear-gradient(135deg, hsl(${h} 80% 60%), hsl(${(h + 40) % 360} 75% 40%))`;
        b.setAttribute("aria-label", `עונה ${s.season}`);
        const deg = Math.round((watched / total) * 360);
        b.innerHTML = `${s.season}<small>${watched === total ? "✓ הכל" : `${total} פרקים`}</small>
          <span class="ring" style="background: conic-gradient(var(--green) ${deg}deg, transparent 0); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 0); mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 0)"></span>`;
        b.onclick = () => {
          saved.season = s.season;
          persist();
          renderSeasons();
          renderEpisodes();
          $("episodesRow").scrollIntoView({ behavior: "smooth", block: "start" });
        };
        return b;
      })
    );
    // Keep the selected season visible when the row scrolls sideways (phones), without moving the page.
    requestAnimationFrame(() => {
      const list = $("seasonList");
      const chip = list.querySelector(".active");
      if (!chip || list.scrollWidth <= list.clientWidth) return;
      const a = chip.getBoundingClientRect();
      const b = list.getBoundingClientRect();
      list.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2) });
    });
  }

  function renderEpisodes() {
    const s = currentSeason();
    $("episodesRow").hidden = !s;
    if (!s) return;
    const { watched, total } = seasonStats(s);
    $("episodesTitle").textContent = `עונה ${s.season} · ראיתם ${watched} מתוך ${total}`;
    $("episodeGrid").replaceChildren(...s.episodes.map(episodeCard));
  }

  function renderExtras() {
    $("extrasRow").hidden = !extras.length;
    $("extrasGrid").replaceChildren(...extras.map(episodeCard));
  }

  function episodeCard(ep) {
    const p = prog(ep);
    const pct = p && !p.w && p.d ? Math.min(100, (p.t / p.d) * 100) : 0;
    // A div acting as a button, so it can hold its own ✕ button.
    const b = document.createElement("div");
    b.className = "ep-card" + (p?.w ? " watched" : "");
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    b.setAttribute("aria-label", titleOf(ep));
    const big = ep.season != null ? epNum(ep) : "🎬";
    const sub = ep.season != null ? `עונה ${ep.season}` : ep.duration ? `${Math.round(ep.duration / 60)} דקות` : "";
    const name = ep.season != null ? `פרק ${epNum(ep)}` : cleanName(ep.name);
    b.innerHTML = `
      <div class="ep-art" style="background:${artBg(ep)}">
        ${p?.w ? '<span class="badge">✓ ראינו</span>' : ""}
        <span class="num">${big}</span>
        <span class="play-hover">▶</span>
      </div>
      ${p ? '<button class="ep-remove" aria-label="הסרה מההתקדמות" title="הסרה מההתקדמות">✕</button>' : ""}
      <div class="ep-body">
        <div class="ep-title"></div>
        <div class="ep-sub">${sub}</div>
        ${pct ? `<div class="ep-progress"><div style="width:${pct}%"></div></div>` : ""}
      </div>`;
    b.querySelector(".ep-title").textContent = name;
    setThumb(b.querySelector(".ep-art"), ep);
    b.onclick = () => play(ep);
    b.onkeydown = (e) => {
      if (e.target === b && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        play(ep);
      }
    };
    const x = b.querySelector(".ep-remove");
    if (x)
      x.onclick = (e) => {
        e.stopPropagation();
        forget(ep);
      };
    return b;
  }

  // Removes an episode's saved position and ✓, with a few seconds to undo.
  let toastTimer = null;
  function forget(ep) {
    const key = keyOf(ep);
    const before = saved.progress[key];
    if (!before) return;
    delete saved.progress[key];
    persist();
    render();
    $("toastText").textContent = `${titleOf(ep)} הוסר`;
    $("toast").hidden = false;
    $("toastUndo").onclick = () => {
      saved.progress[key] = before;
      persist();
      render();
      $("toast").hidden = true;
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 5000);
  }

  // Preview frame from the episode. The colored number card stays until (and unless) it loads.
  function setThumb(art, ep) {
    art.classList.remove("has-thumb");
    art.querySelector("img.thumb")?.remove();
    const img = new Image();
    img.className = "thumb";
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.onload = () => art.classList.add("has-thumb");
    img.onerror = () => img.remove();
    img.src = `/api/episodes/${ep.id}/thumb`;
    art.prepend(img);
  }

  // ---------- player ----------
  // Full screen on Windows/Mac browsers and iPad Safari (which only has the webkit-prefixed version).
  // Skipped when launched from the iPad home screen, which is already full screen.
  const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
  function enterFullscreen() {
    if (standalone || document.fullscreenElement || document.webkitFullscreenElement) return;
    const el = document.documentElement;
    try {
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : el.webkitRequestFullscreen?.();
      p?.catch?.(() => {});
    } catch {}
  }
  function exitFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
    } catch {}
  }

  const video = $("video");
  let current = null;
  let statusTimer = null;
  let countdownTimer = null;
  let lastSave = 0;
  let prefetched = null;

  const api = (path, body) =>
    fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    }).then((r) => r.json());
  const release = (ids) => {
    const body = new Blob([JSON.stringify(ids ? { ids } : {})], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/episodes/release", body)) api("/api/episodes/release", ids ? { ids } : {}).catch(() => {});
  };

  function play(ep) {
    clearInterval(countdownTimer);
    if (current) saveProgress(true);
    current = ep;
    prefetched = null;
    $("player").hidden = false;
    $("playerEnd").hidden = true;
    $("playerError").hidden = true;
    $("playerTitle").textContent = titleOf(ep);
    const next = nextOf(ep);
    $("nextBtn").hidden = !next;
    startLoader(ep);
    document.body.style.overflow = "hidden";

    // Deletes every other downloaded episode on the server and starts this one.
    api(`/api/episodes/${ep.id}/prepare`, {}).catch(() => {});

    const p = prog(ep);
    const resumeAt = p && p.t > 5 && (!p.d || p.t < p.d * 0.93) ? p.t : 0;
    setControls(false); // the browser's own spinner would show next to ours
    video.src = `/api/episodes/${ep.id}/video`;
    video.dataset.resume = resumeAt;
    // Calling play() right inside the click keeps autoplay-with-sound allowed on phones/tablets.
    video.play().catch(() => {});
    pokeControls();
    clearInterval(statusTimer);
    statusTimer = setInterval(pollStatus, 800);
    enterFullscreen();
  }

  async function pollStatus() {
    if (!current) return;
    try {
      const r = await fetch(`/api/episodes/${current.id}/status`);
      if (!r.ok) return;
      const s = await r.json();
      if (s.error) return showError();
      // When this episode is fully here, quietly get the next one ready.
      if (s.complete) {
        clearInterval(statusTimer);
        const next = nextOf(current);
        if (next && !prefetched) {
          prefetched = next.id;
          api(`/api/episodes/${next.id}/prepare`, { keep: [current.id] }).catch(() => {});
        }
      }
    } catch {}
  }

  // Only touch the attribute when it really changes: re-setting it, even to the same value, restarts the
  // browser's auto-hide timer, so the controls would never fade out while watching.
  function setControls(on) {
    if (video.controls !== on) video.controls = on;
  }

  // ---------- loader ----------
  const LOADER_MESSAGES = [
    "זורקים פוקדור…",
    "פיקאצ'ו, בחרתי בך! ⚡",
    "עוד רגע… כמעט נתפס!",
    "מכינים פופקורן 🍿",
    "קוראים לכל הפוקימונים…",
    "תופסים את הפרק!",
  ];
  let msgTimer = null;
  let waitTimer = null;
  let hideTimer = null;

  // Full-screen loader when an episode starts: a wobbling Poké Ball, the episode title, fun messages.
  function startLoader(ep) {
    const el = $("playerLoading");
    clearTimeout(hideTimer);
    clearTimeout(waitTimer);
    el.classList.remove("compact", "done");
    el.hidden = false;
    $("loaderTitle").textContent = titleOf(ep);
    $("loaderBackdrop").style.backgroundImage = `url(/api/episodes/${ep.id}/thumb)`;
    let i = 0;
    setMsg(LOADER_MESSAGES[0]);
    clearInterval(msgTimer);
    // One message per wobble cycle of the ball.
    msgTimer = setInterval(() => setMsg(LOADER_MESSAGES[++i % LOADER_MESSAGES.length]), 2400);
  }

  function setMsg(text) {
    const m = $("playerLoadingText");
    m.textContent = text;
    m.style.animation = "none";
    void m.offsetWidth; // restart the fade-in
    m.style.animation = "";
  }

  function stopLoader() {
    clearTimeout(waitTimer);
    clearInterval(msgTimer);
    setControls(true);
    const el = $("playerLoading");
    if (el.hidden) return;
    // "Caught!": the ball pops, stars burst out, then the loader fades away.
    if (!el.classList.contains("compact")) setMsg("נתפס! ✨");
    el.classList.add("done");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => (el.hidden = true), 700);
  }

  // Short hiccups in the middle of an episode only get a small bolt, and only if they last a moment.
  function bufferingLoader() {
    if (!$("playerLoading").hidden) return;
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      const el = $("playerLoading");
      el.classList.remove("done");
      el.classList.add("compact");
      el.hidden = false;
      setControls(false);
    }, 400);
  }

  function showError() {
    stopLoader();
    $("playerLoading").hidden = true;
    $("playerError").hidden = false;
  }

  function saveProgress(force) {
    if (!current || !video.duration || !isFinite(video.duration)) return;
    const now = Date.now();
    if (!force && now - lastSave < 3000) return;
    lastSave = now;
    const d = video.duration;
    const t = video.currentTime;
    const prev = prog(current) || {};
    const finished = t / d > 0.93; // credits count as done
    // Once an episode is watched it keeps its ✓, even while it is being rewatched.
    saved.progress[keyOf(current)] = { t: finished ? 0 : t, d, w: !!prev.w || finished, u: now };
    if (current.season != null) saved.season = current.season;
    persist();
  }

  video.addEventListener("loadedmetadata", () => {
    const at = Number(video.dataset.resume || 0);
    if (at > 0 && at < video.duration - 5) video.currentTime = at;
    video.dataset.resume = 0;
  });
  video.addEventListener("waiting", bufferingLoader);
  video.addEventListener("seeking", bufferingLoader);
  video.addEventListener("playing", stopLoader);
  // The small loader goes away as soon as the video moves again (the big start loader waits for "playing").
  const hideCompact = () => {
    clearTimeout(waitTimer);
    const el = $("playerLoading");
    if (el.classList.contains("compact") || el.hidden) {
      el.hidden = true;
      el.classList.remove("compact");
      if (current) setControls(true);
    }
  };
  video.addEventListener("seeked", hideCompact);
  video.addEventListener("timeupdate", () => video.readyState >= 3 && hideCompact());
  video.addEventListener("canplay", () => {
    if (video.paused) video.play().catch(() => stopLoader()); // autoplay blocked: show controls to tap play
  });
  video.addEventListener("timeupdate", () => saveProgress(false));
  video.addEventListener("pause", () => saveProgress(true));
  video.addEventListener("error", () => {
    if (current && video.getAttribute("src")) showError();
  });
  video.addEventListener("ended", () => {
    if (!current) return;
    saved.progress[keyOf(current)] = { t: 0, d: video.duration, w: true, u: Date.now() };
    persist();
    release([current.id]); // done watching → delete it from disk
    const next = nextOf(current);
    if (next) startCountdown(next);
    else closePlayer();
  });

  function startCountdown(next) {
    let n = 8;
    $("playerEnd").hidden = false;
    $("upNextTitle").textContent = titleOf(next);
    $("countdown").textContent = n;
    clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      n--;
      $("countdown").textContent = n;
      if (n <= 0) {
        clearInterval(countdownTimer);
        play(next);
      }
    }, 1000);
    $("playNextNow").onclick = () => play(next);
    $("cancelNext").onclick = closePlayer;
  }

  function closePlayer() {
    stopLoader();
    $("playerLoading").hidden = true;
    clearInterval(countdownTimer);
    clearInterval(statusTimer);
    saveProgress(true);
    video.pause();
    video.removeAttribute("src");
    video.load();
    current = null;
    $("player").hidden = true;
    document.body.style.overflow = "";
    exitFullscreen();
    release(); // nothing stays on disk once we stop watching
    render();
  }

  $("closePlayer").onclick = closePlayer;
  $("nextBtn").onclick = () => {
    const next = current && nextOf(current);
    if (next) play(next);
  };
  $("retryBtn").onclick = () => current && play(current);
  document.addEventListener("keydown", (e) => {
    if ($("player").hidden) return;
    if (e.key === "Escape") closePlayer();
    if (e.key === " " && document.activeElement !== video) {
      e.preventDefault();
      video.paused ? video.play() : video.pause();
    }
  });

  // Hide the top bar while the video plays undisturbed.
  let idleTimer;
  function pokeControls() {
    $("playerTop").classList.remove("idle");
    clearTimeout(idleTimer);
    // Only fade the top bar (with its ✕) while the episode is actually playing, never during loading.
    idleTimer = setTimeout(() => {
      if (!video.paused && $("playerLoading").hidden) $("playerTop").classList.add("idle");
      else if (!$("player").hidden) pokeControls();
    }, 3000);
  }
  ["mousemove", "touchstart", "click"].forEach((ev) => $("player").addEventListener(ev, pokeControls, { passive: true }));
  video.addEventListener("pause", pokeControls);

  window.addEventListener("pagehide", () => {
    saveProgress(true);
    if (current) release();
  });
  document.addEventListener("visibilitychange", () => document.hidden && saveProgress(true));

  $("refreshBtn").onclick = async () => {
    $("refreshBtn").classList.add("spin");
    try {
      await api("/api/catalog/refresh");
      await loadCatalog();
    } finally {
      $("refreshBtn").classList.remove("spin");
    }
  };

  // A mouse wheel scrolls sideways rows sideways (Windows mice have no horizontal scroll).
  document.querySelectorAll(".scroller").forEach((row) =>
    row.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || row.scrollWidth <= row.clientWidth) return;
        const before = row.scrollLeft;
        row.scrollLeft -= e.deltaY; // rows run right-to-left
        if (row.scrollLeft !== before) e.preventDefault();
      },
      { passive: false }
    )
  );

  loadCatalog();
})();
