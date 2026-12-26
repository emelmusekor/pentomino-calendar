(() => {
  const P = window.Pento;
  const { W, H, CELLS, SHAPES } = P;
  const COLORS = ['#c8553d', '#2f6f6a', '#e0a43a', '#5b6fa8', '#8c5a8f', '#6f8f3d', '#d17a8a', '#3d8fb8', '#a8743d', '#5d5d6e', '#b8a23d', '#7a3d3d'];
  const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1 + '월');

  const YEAR = 2027;
  const $ = s => document.querySelector(s);
  const board = $('#board'), tray = $('#tray');
  let cs = 52, u = 22;
  let date = new Date(); date.setHours(0, 0, 0, 0);
  let holes = [], pieces = [], selected = null;
  let startTime = 0, elapsed = 0, timerOn = false, hintsUsed = 0, solved = false;
  const cellEls = [];

  const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const store = {
    get(k, def) { try { const v = localStorage.getItem('pento:' + k); return v ? JSON.parse(v) : def; } catch { return def; } },
    set(k, v) { try { localStorage.setItem('pento:' + k, JSON.stringify(v)); } catch {} },
  };

  // ---------- 크기 ----------
  const WIDE = matchMedia('(min-width:860px),(min-width:600px) and (orientation:landscape)');
  // 남은 자리에 조각 열 개가 모두 들어오게 줄 수와 크기를 고른다
  function fitTray(width, room, cap) {
    let best = 0, cols = 4;
    for (let n = 2; n <= 10; n++) {
      const rows = Math.ceil(10 / n), s = Math.min((width - 6 * (n - 1)) / n, (room - 6 * (rows - 1)) / rows, cap * 4.4);
      if (s > best + 1) { best = s; cols = n; }
    }
    u = Math.max(11, Math.floor(best / 4.4));
    tray.style.maxWidth = Math.ceil(cols * u * 4.4 + 6 * (cols - 1) + 2) + 'px';
  }
  function layout() {
    const wide = WIDE.matches, tip = $('#tip').hidden ? 0 : $('#tip').offsetHeight + 10;
    const availW = wide ? Math.min(innerWidth * 0.55, 560) : innerWidth - 32;
    const availH = wide ? innerHeight - 156 - tip : innerHeight * 0.62 - 60;
    cs = Math.floor(Math.max(wide ? 26 : 36, Math.min(availW / 7, availH / 8, 72)));
    if (wide) fitTray(Math.min(innerWidth, 1100) - 32 - 28 - cs * 7, innerHeight - 92 - tip, cs * 0.5);
    else fitTray(Math.min(innerWidth - 24, 640), innerHeight - (12 + 44 + 10 + tip + cs * 8 + 10 + 50 + 10 + 10), cs * 0.36);
    document.documentElement.style.setProperty('--cs', cs + 'px');
    document.documentElement.style.setProperty('--u', u + 'px');
    for (const p of pieces) if (p.at) placeEl(p);
  }

  // ---------- 판 ----------
  function buildBoard() {
    board.innerHTML = '';
    CELLS.forEach((c, i) => {
      if (!c) { cellEls[i] = null; return; }
      const el = document.createElement('div');
      el.className = 'cell ' + c[0];
      const r = Math.floor(i / W), col = i % W;
      el.style.left = `calc(var(--cs)*${col})`; el.style.top = `calc(var(--cs)*${r})`;
      const label = c[0] === 'w' ? P.WD[c[1]] : c[0] === 'm' ? MONTHS[c[1]] : c[1];  // 'y' 칸은 연도 표시
      if (c[0] === 'w' && c[1] === 0) el.classList.add('sun');
      el.innerHTML = `<span>${label}</span>`;
      board.appendChild(el); cellEls[i] = el;
    });
  }

  // ---------- 조각 ----------
  function renderPiece(p) {
    const el = p.el;
    el.innerHTML = '';
    const set = new Set(p.shape.map(([r, c]) => r + ',' + c));
    const h = Math.max(...p.shape.map(x => x[0])) + 1, w = Math.max(...p.shape.map(x => x[1])) + 1;
    el.style.width = `calc(var(--s)*${w})`; el.style.height = `calc(var(--s)*${h})`;
    for (const [r, c] of p.shape) {
      const d = document.createElement('div');
      d.className = 'pc' + (set.has(r - 1 + ',' + c) ? '' : ' t') + (set.has(r + 1 + ',' + c) ? '' : ' b');
      d.style.left = `calc(var(--s)*${c})`; d.style.top = `calc(var(--s)*${r})`;
      const rad = [!set.has(r - 1 + ',' + c) && !set.has(r + ',' + (c - 1)), !set.has(r - 1 + ',' + c) && !set.has(r + ',' + (c + 1)),
        !set.has(r + 1 + ',' + c) && !set.has(r + ',' + (c + 1)), !set.has(r + 1 + ',' + c) && !set.has(r + ',' + (c - 1))];
      d.style.borderRadius = rad.map(x => (x ? 'calc(var(--s)*.16)' : '0')).join(' ');
      d.dataset.r = r; d.dataset.c = c;
      el.appendChild(d);
    }
  }
  function makePieces() {
    document.querySelectorAll('.piece').forEach(e => e.remove());
    tray.innerHTML = ''; pieces = [];
    P.PIECES.forEach((k, i) => {
      const slot = document.createElement('div'); slot.className = 'slot'; tray.appendChild(slot);
      const el = document.createElement('div'); el.className = 'piece';
      el.style.setProperty('--c', COLORS[i % COLORS.length]);
      const p = { key: k, shape: P.norm(SHAPES[k]), at: null, el, slot };
      renderPiece(p); slot.appendChild(el);
      el.addEventListener('pointerdown', e => onDown(e, p));
      // 조각을 휙 놓은 뒤 바로 누른 단추를 브라우저가 삼키지 않게
      el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
      pieces.push(p);
    });
  }
  const cellsOf = (p, at = p.at) => p.shape.map(([r, c]) => (at.r + r) * W + (at.c + c));
  function fits(p, at) {
    const occ = new Set(); for (const q of pieces) if (q !== p && q.at) cellsOf(q).forEach(i => occ.add(i));
    for (const [r, c] of p.shape) {
      const rr = at.r + r, cc = at.c + c;
      if (rr < 0 || cc < 0 || rr >= H || cc >= W) return false;
      const i = rr * W + cc;
      if (!CELLS[i] || holes.includes(i) || occ.has(i)) return false;
    }
    return true;
  }
  function placeEl(p) { p.el.style.left = p.at.c * cs + 'px'; p.el.style.top = p.at.r * cs + 'px'; }
  function toBoard(p, at) { p.at = at; board.appendChild(p.el); p.el.classList.remove('drag'); p.el.style.position = ''; placeEl(p); }
  function toTray(p) { p.at = null; p.slot.appendChild(p.el); p.el.classList.remove('drag'); p.el.style.left = p.el.style.top = ''; }
  function select(p) { if (selected) selected.el.classList.remove('sel'); selected = p; if (p) p.el.classList.add('sel'); }

  function transform(p, fn, pivot) {
    const h0 = Math.max(...p.shape.map(x => x[0])) + 1, w0 = Math.max(...p.shape.map(x => x[1])) + 1;
    p.shape = fn(p.shape);
    renderPiece(p);
    if (p.at) {
      const h1 = Math.max(...p.shape.map(x => x[0])) + 1, w1 = Math.max(...p.shape.map(x => x[1])) + 1;
      const base = { r: p.at.r + Math.round((h0 - h1) / 2), c: p.at.c + Math.round((w0 - w1) / 2) };
      // 가까운 자리 중 들어가는 곳
      const tries = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, 1], [-1, 1], [1, -1]];
      const ok = tries.map(([dr, dc]) => ({ r: base.r + dr, c: base.c + dc })).find(a => fits(p, a));
      if (ok) { p.at = ok; placeEl(p); } else { toTray(p); }
      save(); checkWin();
    }
    p.el.classList.remove('pop'); void p.el.offsetWidth; p.el.classList.add('pop');
  }

  // ---------- 끌기 ----------
  let drag = null;
  function onDown(e, p) {
    if (solved) return;
    e.preventDefault();
    const t = e.target.closest('.pc');
    const scale = p.at ? 1 : u / cs;
    const rect = p.el.getBoundingClientRect();
    drag = { p, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false,
      fx: (e.clientX - rect.left) / scale, fy: (e.clientY - rect.top) / scale, from: p.at,
      cell: t ? [+t.dataset.r, +t.dataset.c] : null };
    select(p);
    startTimer();
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { p } = drag;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      drag.moved = true;
      document.body.appendChild(p.el);
      p.el.classList.add('drag');
      p.at = null;
    }
    // 손가락에 가리지 않게 터치일 때 조금 위로
    const lift = e.pointerType === 'touch' ? cs * 0.6 : 0;
    p.el.style.left = e.clientX - drag.fx + 'px';
    p.el.style.top = e.clientY - drag.fy - lift + 'px';
    showTarget(p);
  }
  function targetAt(p) {
    const br = board.getBoundingClientRect(), er = p.el.getBoundingClientRect();
    return { r: Math.round((er.top - br.top) / cs), c: Math.round((er.left - br.left) / cs) };
  }
  function clearMarks() { cellEls.forEach(el => el && el.classList.remove('ok', 'bad')); }
  function showTarget(p) {
    clearMarks();
    const at = targetAt(p);
    const near = at.r > -2 && at.c > -2 && at.r < H + 1 && at.c < W + 1;
    if (!near) return;
    const good = fits(p, at);
    for (const [r, c] of p.shape) {
      const rr = at.r + r, cc = at.c + c;
      if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
      const el = cellEls[rr * W + cc]; if (el) el.classList.add(good ? 'ok' : 'bad');
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { p } = drag;
    clearMarks();
    if (!drag.moved) {
      transform(p, P.rot);
    } else {
      const at = targetAt(p);
      if (fits(p, at)) toBoard(p, at); else toTray(p);
      save(); checkWin();
    }
    drag = null;
  }
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  board.addEventListener('contextmenu', e => e.preventDefault());
  tray.addEventListener('contextmenu', e => e.preventDefault());

  addEventListener('keydown', e => {
    if (!selected || solved) return;
    if (e.key === 'r' || e.key === 'R' || e.key === 'ㄱ') { transform(selected, P.rot); if (drag?.moved) showTarget(selected); }
    if (e.key === 'f' || e.key === 'F' || e.key === 'ㄹ') { transform(selected, P.flip); if (drag?.moved) showTarget(selected); }
  });
  $('#rot').onclick = () => selected && !solved && transform(selected, P.rot);
  $('#flip').onclick = () => selected && !solved && transform(selected, P.flip);

  // ---------- 시간 ----------
  function startTimer() { if (!timerOn && !solved) { timerOn = true; startTime = performance.now() - elapsed * 1000; } }
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  setInterval(() => {
    if (timerOn) { elapsed = (performance.now() - startTime) / 1000; $('#timer').textContent = fmt(elapsed); }
  }, 250);

  // 다른 화면을 보는 동안에는 시간을 멈추고, 다시 조각을 잡으면 이어서 잰다
  document.addEventListener('visibilitychange', () => { if (document.hidden && timerOn) { timerOn = false; save(); } });
  addEventListener('pagehide', () => { if (timerOn) save(); });

  // 모두 뺀 뒤 새 조각을 놓기 전까지는 되돌릴 수 있다
  let undo = null;
  const resetLabel = t => ($('#reset small').textContent = t);
  function setUndo(u) { undo = u; resetLabel(u ? '되돌리기' : '모두 빼기'); }

  // ---------- 저장 ----------
  function save() {
    if (solved) return;
    if (pieces.some(p => p.at)) { $('#tip').hidden = true; setUndo(null); }
    store.set('wip:' + key(date), { pcs: pieces.map(p => ({ s: p.shape, a: p.at })), t: elapsed, h: hintsUsed });
  }

  // ---------- 완성 ----------
  function checkWin() {
    if (solved) return;
    const covered = new Set(); for (const p of pieces) if (p.at) cellsOf(p).forEach(i => covered.add(i));
    const need = CELLS.filter((c, i) => c && !holes.includes(i)).length;
    if (covered.size !== need) return;
    solved = true; timerOn = false; select(null); resetLabel('다시 풀기');
    const k = key(date), rec = store.get('done', {});
    const prev = rec[k];
    const better = !prev || (hintsUsed === 0 && (prev.h > 0 || elapsed < prev.t)) || (prev.h > 0 && hintsUsed > 0 && elapsed < prev.t);
    if (better) rec[k] = { t: Math.round(elapsed), h: hintsUsed };
    store.set('done', rec);
    try { localStorage.removeItem('pento:wip:' + k); } catch {}
    board.classList.add('solved');
    setTimeout(() => {
      $('#winDate').textContent = labelOf(date);
      $('#winTime').textContent = fmt(elapsed);
      const n = yearCount(rec); updateCount();
      $('#winSub').textContent = (hintsUsed ? `힌트 ${hintsUsed}번 · ` : '') + `365일 중 ${n}일 완성`;
      $('#tomorrow').textContent = k === YEAR + '-12-31' ? '달력 보기' : '다음 날 ›';
      if (key(date) === k && solved) $('#win').hidden = false;
    }, 700);
  }

  // ---------- 힌트 ----------
  $('#hint').onclick = () => {
    if (solved) return;
    startTimer();
    const placed = pieces.filter(p => p.at);
    const kept = [];
    for (const p of placed) {
      const f = { key: p.key, cells: cellsOf(p), p };
      if (P.solve(holes, kept.concat(f), 4e5)) kept.push(f);
      else { toTray(p); p.el.classList.remove('shake'); void p.el.offsetWidth; p.el.classList.add('shake'); }
    }
    const sol = P.solve(holes, kept);
    if (!sol) return;
    const next = sol.find(s => !pieces.find(p => p.key === s.key).at);
    if (!next) return;
    const p = pieces.find(q => q.key === next.key);
    // 풀이의 칸 모양에 맞게 방향 맞추기
    const rs = next.cells.map(i => [Math.floor(i / W), i % W]);
    const r0 = Math.min(...rs.map(x => x[0])), c0 = Math.min(...rs.map(x => x[1]));
    p.shape = P.norm(rs);
    renderPiece(p);
    toBoard(p, { r: r0, c: c0 });
    select(p);
    p.el.classList.remove('pop'); void p.el.offsetWidth; p.el.classList.add('pop');
    hintsUsed++;
    save(); checkWin();
  };
  $('#reset').onclick = () => {
    if (solved) return $('#again').click();
    if (undo) undo.forEach((s, i) => { const p = pieces[i]; p.shape = s.s; renderPiece(p); if (s.a && fits(p, s.a)) toBoard(p, s.a); });
    else if (pieces.some(p => p.at)) { setUndo(pieces.map(p => ({ s: p.shape, a: p.at }))); pieces.forEach(toTray); }
    select(null); save();
  };

  // ---------- 날짜 ----------
  const labelOf = d => `${d.getMonth() + 1}월 ${d.getDate()}일 ${P.WD[d.getDay()]}요일`;
  function setDate(d) {
    date = d; solved = false; timerOn = false; elapsed = 0; hintsUsed = 0; setUndo(null);
    board.classList.remove('solved'); $('#win').hidden = true;
    holes = P.holesFor(date);
    cellEls.forEach((el, i) => el && el.classList.toggle('hole', holes.includes(i)));
    const done = store.get('done', {})[key(date)];
    $('#dateLabel').firstChild.textContent = labelOf(date) + (done ? ' ✓' : '');
    $('#dateInput').value = key(date);
    $('#prev').disabled = date.getMonth() === 0 && date.getDate() === 1;
    $('#next').disabled = date.getMonth() === 11 && date.getDate() === 31;
    makePieces(); select(null);
    const wip = store.get('wip:' + key(date), null);
    if (wip && wip.pcs.length === pieces.length) {
      wip.pcs.forEach((s, i) => { const p = pieces[i]; p.shape = s.s; renderPiece(p); if (s.a && fits(p, s.a)) toBoard(p, s.a); });
      elapsed = wip.t || 0; hintsUsed = wip.h || 0;
    }
    $('#timer').textContent = fmt(elapsed);
    $('#tip').hidden = yearCount(store.get('done', {})) > 0 || pieces.some(p => p.at);
    layout();
  }
  const shift = n => { const d = new Date(date); d.setDate(d.getDate() + n); if (d.getFullYear() === YEAR) setDate(d); };
  $('#prev').onclick = () => shift(-1);
  $('#next').onclick = () => shift(1);
  $('#tomorrow').onclick = () => { if (key(date) === YEAR + '-12-31') { $('#win').hidden = true; openYear(); } else shift(1); };
  $('#again').onclick = () => { store.set('wip:' + key(date), null); setDate(new Date(date)); };
  $('#win').onclick = e => { if (e.target.id === 'win') $('#win').hidden = true; };

  const dl = $('#dateLabel');
  dl.innerHTML = '<span></span><input id="dateInput" type="date" aria-label="날짜 고르기">';
  $('#dateInput').min = YEAR + '-01-01'; $('#dateInput').max = YEAR + '-12-31';
  $('#dateInput').addEventListener('change', e => { if (e.target.value && e.target.value.startsWith(YEAR + '-')) { const [y, m, d] = e.target.value.split('-').map(Number); setDate(new Date(y, m - 1, d)); } });

  // ---------- 2027 지도 ----------
  const yearCount = rec => Object.keys(rec).filter(k => k.startsWith(YEAR + '-')).length;
  function updateCount() { $('#count').textContent = yearCount(store.get('done', {})); }
  function firstOpen() {
    const rec = store.get('done', {});
    const t = new Date(); t.setHours(0, 0, 0, 0);
    if (t.getFullYear() === YEAR && !rec[key(t)]) return t;
    for (let d = new Date(YEAR, 0, 1); d.getFullYear() === YEAR; d.setDate(d.getDate() + 1)) if (!rec[key(d)]) return new Date(d);
    return new Date(YEAR, 0, 1);
  }
  function openYear() {
    const rec = store.get('done', {});
    const g = $('#ygrid'); g.innerHTML = '';
    for (let m = 0; m < 12; m++) {
      const box = document.createElement('div'); box.className = 'ym';
      box.innerHTML = `<h4>${m + 1}월</h4><div class="g"></div>`;
      const grid = box.querySelector('.g');
      const first = new Date(YEAR, m, 1).getDay();
      for (let i = 0; i < first; i++) grid.appendChild(document.createElement('span'));
      const n = new Date(YEAR, m + 1, 0).getDate();
      for (let d = 1; d <= n; d++) {
        const day = new Date(YEAR, m, d), r = rec[key(day)];
        const b = document.createElement('button'); b.className = 'd' + (r ? (r.h ? ' hinted' : ' done') : '') + (key(day) === key(date) ? ' cur' : '');
        b.textContent = d; b.setAttribute('aria-label', `${m + 1}월 ${d}일` + (r ? ' 완성' : ''));
        b.onclick = () => { $('#year').hidden = true; setDate(day); };
        grid.appendChild(b);
      }
      const got = Object.keys(rec).filter(k => k.startsWith(`${YEAR}-${String(m + 1).padStart(2, '0')}-`)).length;
      if (got) box.querySelector('h4').textContent = `${m + 1}월 ${got}/${n}`;
      if (got === n) box.classList.add('full');
      g.appendChild(box);
    }
    $('#ycount').textContent = `${yearCount(rec)} / 365`;
    $('#year').hidden = false;
  }
  $('#yearBtn').onclick = openYear;
  $('#yclose').onclick = () => ($('#year').hidden = true);
  $('#year').onclick = e => { if (e.target.id === 'year') $('#year').hidden = true; };

  addEventListener('resize', layout);
  buildBoard();
  layout();
  const q = new URLSearchParams(location.search).get('d');
  if (q && /^2027-\d{2}-\d{2}$/.test(q)) { const [y, m, d] = q.split('-').map(Number); setDate(new Date(y, m - 1, d)); }
  else setDate(firstOpen());
  updateCount();
  window.__pento = { get state() { return { holes, solved, pieces: pieces.map(p => ({ k: p.key, at: p.at })) }; }, hint: () => $('#hint').click() };
})();
