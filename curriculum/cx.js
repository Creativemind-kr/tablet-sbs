/* 커리큘럼(학과별) — 커리큘럼 수정 페이지(구글 시트)의 내용·화면을 태블릿 사이트로 옮긴 보기 전용 화면
   - 데이터: /curriculum/data.json (tools/build_curriculum.py 로 만듦, 사용자가 '적용' 지시할 때만 갱신)
   - 사이트 스타일과 섞이지 않게 섀도 DOM 안에 그림(스타일: /curriculum/cx.css)
   - 학과 목록 → 과정 → 커리큘럼 글 → 예시 이미지. 휴대폰·낮은 화면은 한 칸씩 넘어감
   - 로드맵 '상세 커리큘럼 보기'가 쓰는 함수: CX.open(노선id)
   - PDF 모듈이 쓰는 함수: CX.load / current / course / printCourse / printStyle
     (PDF = 화면에서 고른 과정 하나의 커리큘럼 글 + 맨 아래 그 과정의 예시·참고 이미지) */
(function () {
  const DAY = { both: '평일·주말', week: '평일', end: '주말' };
  const LEGEND = [['g', '전공 일반역'], ['a', 'AI 융합역'], ['p', 'PO·완성 종착역'], ['r', '수익화반'], ['b', '창업역']];
  const GROUP = { hub: '공통', main: '메인 학과', sub: '특화 학과', rev: '수익화' };
  const ORG = 'SBS아카데미컴퓨터AIX학원';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const small = u => /^https:\/\/drive\.google\.com\//.test(u) ? u : '/_vercel/image?url=' + encodeURIComponent(u) + '&w=960&q=72';

  // 내용: 수정 페이지에서 고치는 대로(/api/curriculum, 서버가 3분 단위로 받아 둠) → 안 되면 예비본(/curriculum/data.json)
  let data = null, dataP = null, loadedAt = 0;
  const getJson = (url, ms) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    return fetch(url, { cache: 'no-cache', signal: c.signal }).then(r => { clearTimeout(t); if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  };
  const valid = d => d && Array.isArray(d.lines) && d.lines.length && d.records;
  function load(force) {
    if (dataP && !force) return dataP;
    const p = getJson('/api/curriculum', 9000).then(d => { if (!valid(d)) throw new Error('형식'); return d; })
      .catch(() => (data && force ? data : getJson('/curriculum/data.json', 15000)))
      .then(d => { if (!valid(d)) throw new Error('형식'); data = d; loadedAt = Date.now(); return d; })
      .catch(() => { if (dataP === p) dataP = null; throw new Error('커리큘럼을 불러오지 못했어요'); });
    dataP = p;
    return p;
  }
  const lineById = id => data && data.lines.find(l => l.id === id);
  const firstRow = l => Math.max(0, l.rows.findIndex(r => !r.hub));
  const recs = r => (r.src || []).map(k => data.records[k]).filter(Boolean);

  /* ── 커리큘럼 글 읽기(수정 페이지와 같은 규칙) ── */
  function parseItems(items) {
    const weeks = []; let w = null, b = null;
    (items || []).forEach(it => {
      if (it.indexOf('## ') === 0) { w = { n: it.slice(3).trim(), b: [] }; weeks.push(w); b = null; return; }
      if (!w) { w = { n: '', b: [] }; weeks.push(w); }
      if (it.indexOf('@month ') === 0) { w.month = it.slice(7); return; }
      if (it.indexOf('# ') === 0) { b = { t: it.slice(2).trim(), d: [], tool: '', out: '' }; w.b.push(b); return; }
      if (!b) { b = { t: '', d: [], tool: '', out: '' }; w.b.push(b); }
      if (it.indexOf('@tool ') === 0) b.tool = it.slice(6);
      else if (it.indexOf('@out ') === 0) b.out = it.slice(5);
      else b.d.push(it);
    });
    return weeks;
  }
  const first = n => { const m = /\d+/.exec(n); return m ? +m[0] : 0; };
  const last = n => { const m = /(\d+)\s*[~–-]\s*(\d+)/.exec(n); return m ? +m[2] : first(n); };
  const isWeekList = weeks => weeks.length > 0 && weeks.every(x => /^\s*week\s*\d/i.test(x.n));
  // 달마다 1~4week로 다시 셈(저장은 Week 01부터 이어지는 번호)
  const inMonth = x => { const a = first(x.n), b = last(x.n), base = (Math.ceil(a / 4) - 1) * 4; return a === b ? String(a - base) : `${a - base}~${b - base}`; };
  const shown = n => { const m = /(\d+)(?:\s*[~–-]\s*(\d+))?/.exec(n); return m ? (m[2] ? `${m[1]}~${m[2]}` : m[1]) + (/개월/.test(n) ? '개월' : '') : '·'; };
  function months(weeks) {
    const out = [];
    weeks.forEach(x => { const m = Math.ceil(first(x.n) / 4); let g = out[out.length - 1]; if (!g || g.m !== m) { g = { m, a: [] }; out.push(g); } g.a.push(x); if (!g.t && x.month) g.t = x.month; });
    return out;
  }
  function weekLi(x, isWeek, cls) {
    let circle;
    if (isWeek) circle = `<div class="wk-n wk-n--w" aria-label="${esc(x.n)}"><b>${esc(inMonth(x))}</b><small>week</small></div>`;
    else { const v = shown(x.n); circle = `<div class="wk-n${v.length > 3 || /개월/.test(v) ? ' is-long' : ''}" aria-label="${esc(x.n)}">${esc(v)}</div>`; }
    return `<li class="wk${cls ? ' ' + cls : ''}">${circle}<div class="wk-c">`
      + x.b.map(y => `<div class="wk-b">${y.t ? `<p class="wk-t">${esc(y.t)}</p>` : ''}${y.d.map(d => `<p class="wk-d">${esc(d)}</p>`).join('')}${y.tool ? `<p class="wk-u">${esc(y.tool)}</p>` : ''}${y.out ? `<p class="wk-o"><b>결과물</b>${esc(y.out)}</p>` : ''}</div>`).join('')
      + `</div></li>`;
  }
  const monHead = g => `<h3 class="mon-h"><b>${g.m}달차</b>${g.t ? `<em>${esc(g.t)}</em>` : ''}</h3>`;
  function weeksHtml(items) {
    const weeks = parseItems(items), isWeek = isWeekList(weeks);
    const list = a => `<ol class="tl">${a.map(x => weekLi(x, isWeek)).join('')}</ol>`;
    if (!isWeek) return list(weeks);
    return months(weeks).map(g => `<section class="mon">${monHead(g)}${list(g.a)}</section>`).join('');
  }

  /* ── 커리큘럼 글 칸 머리(학과·과정명·설명)와 이미지 목록: 화면과 PDF가 같이 씀 ── */
  const HUB_DESC = '이 학과를 시작하기 전에 함께 듣는 공통 과정이에요.';
  function headHtml(l, r) {
    if (r.hub) return `<p class="d-crumb">${esc(l.name)}</p><h2 class="d-title">공통기초 순환선</h2><p class="d-desc">${HUB_DESC}</p>`;
    const badge = r.badge || (r.t === 'p' ? 'PO·완성' : '');
    return `<p class="d-crumb">${esc(l.name)}</p><h2 class="d-title">${esc(r.name)}${badge ? `<span class="badge badge--${esc(r.t)}">${esc(badge)}</span>` : ''}</h2>`
      + (r.desc ? `<p class="d-desc">${esc(r.desc)}</p>` : '')
      + (r.parts ? `<ul class="parts">${r.parts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '')
      + (r.note ? `<p class="d-note">${esc(r.note)}</p>` : '')
      + (DAY[r.day] ? `<p class="d-run"><b>${esc(DAY[r.day])}</b>${r.wk ? ` · 주말 개강 ${esc(r.wk)}` : ''}</p>` : '');
  }
  const coreHtml = (c, i) => `<button type="button" class="core" data-core="${i}"><span class="mark"><span class="num num--a" style="--c:#16a34a">${i + 1}</span></span><span><b>${esc(c.name)}</b><small>${esc(c.desc || '')}</small></span></button>`;
  function infoHtml(rs) {
    const info = (rs.find(x => x.info) || {}).info;
    return info ? `<div class="af"><p class="af-sum">${esc(info.sum)}</p><div class="af-st">${info.stages.map(s => `<div><b>${esc(s[0])}</b><span>${esc(s[1])}</span><small>${esc(s[2])}</small></div>`).join('')}</div><p class="af-rule">${esc(info.rule)}</p></div>` : '';
  }
  // 오른쪽 이미지 칸: 포트폴리오·과정 예시 이미지(최대 16장) → 없으면 무료 참고 사진(Unsplash) → 학과 참고 사진
  function imgList(l, r) {
    if (r.hub) return { list: data.lines[0].rows.flatMap(c => c.src || []).flatMap(k => (data.records[k] ? data.records[k].imgs : [])).slice(0, 8).map(u => ({ u })), isRef: false };
    let list = [];
    recs(r).forEach(x => x.imgs.forEach(u => list.push({ u })));
    if (r.pf && data.pf[r.pf]) list = data.pf[r.pf].map(u => (u.indexOf('youtube:') === 0 ? { yt: u.slice(8) } : { u })).concat(list);
    if (list.length) return { list: list.slice(0, 16), isRef: false };
    if (r.stock) return { list: r.stock.map(s => ({ id: s[0], by: s[1] })), isRef: true };
    return { list: (l.ex || []).map(s => ({ f: s[0], by: s[1] })), isRef: true };
  }
  const unsplash = id => `https://images.unsplash.com/photo-${id}?w=960&q=75&fm=webp`;
  const ytThumb = v => small(`https://i.ytimg.com/vi/${v}/hqdefault.jpg`);
  const capOf = x => (x.by ? `참고 사진 · ${x.by} / Unsplash` : '');

  /* ── 화면 ── */
  let root = null, S = { line: null, row: 0 }, shots = [], lbAt = 0;
  const $ = id => root.getElementById(id);
  const isNarrow = () => matchMedia('(max-width: 680px), (max-height: 520px)').matches;
  const curRow = () => S.line.rows[S.row];

  function renderDepts() {
    let lastG = '', h = '';
    data.lines.forEach(l => {
      if (l.group !== lastG) { h += `<p class="grp">${GROUP[l.group] || ''}</p>`; lastG = l.group; }
      const n = l.rows.filter(r => !r.hub).length;
      h += `<button type="button" class="dept" data-id="${esc(l.id)}" style="--dc:${esc(l.color)}"${l === S.line ? ' aria-current="true"' : ''}><i></i><span>${esc(l.tab || l.name)}</span><em>${n}</em></button>`;
    });
    $('depts').innerHTML = h;
  }
  function courseBtn(r, i, label) {
    const mark = r.hub ? '<span class="hubm">2</span>' : `<span class="num num--${esc(r.t)}">${label}</span>`;
    const name = r.hub ? '공통기초 순환선' : r.name;
    const sub = r.hub ? `공통 과정 ${data.lines[0].rows.length}개` :[r.parts ? `${r.parts.length}단계` : '', DAY[r.day] || ''].filter(Boolean).join(' · ');
    return `<li><button type="button" class="course" data-i="${i}"${i === S.row ? ' aria-current="true"' : ''}>`
      + `<span class="mark">${mark}</span><span>${esc(name)}${sub ? `<small${r.day === 'end' ? ' class="is-end"' : ''}>${esc(sub)}</small>` : ''}</span></button></li>`;
  }
  function renderCourses() {
    const l = S.line, own = l.rows.filter(r => !r.hub);
    let k = 0;
    $('courses').innerHTML = `<div class="c-head"><h2 class="c-title">${esc(l.name)}</h2><p class="c-meta">${l.solo ? '공통기초 없이 바로 시작 · ' : ''}과정 ${own.length}개</p></div>`
      + `<ol class="list">${l.rows.map((r, i) => courseBtn(r, i, r.hub ? '' : ++k)).join('')}</ol>`;
  }
  function renderDetail() {
    const l = S.line, r = curRow();
    $('text').style.setProperty('--c', l.color);
    let body;
    if (r.hub) body = data.lines[0].rows.map(coreHtml).join('');
    else {
      const rs = recs(r), textRs = rs.filter(x => x.items.length);
      body = textRs.length
        ? infoHtml(rs) + textRs.map(s => (textRs.length > 1 ? `<p class="sec-h">${esc(s.title)}</p>` : '') + weeksHtml(s.items)).join('')
        : `<p class="empty">커리큘럼을 준비하고 있어요.</p>`;
    }
    $('text').innerHTML = headHtml(l, r) + `<div class="d-body">${body}</div>`;
    const im = imgList(l, r);
    renderImgs(im.list, im.isRef);
  }
  function renderImgs(list, isRef) {
    shots = list.map(x => (x.id ? unsplash(x.id) : x.f ? `/images/roadmap-ex/${x.f}` : x.yt ? ytThumb(x.yt) : small(x.u)));
    const body = list.map((x, i) => {
      const cap = x.by ? `<figcaption>${esc(capOf(x))}</figcaption>` : '';
      if (x.yt) return `<figure><a class="shot is-video" href="https://youtu.be/${encodeURIComponent(x.yt)}" target="_blank" rel="noopener" aria-label="영상 보기"><img src="${esc(shots[i])}" alt="" loading="lazy" decoding="async"></a></figure>`;
      return `<figure><button type="button" class="shot" data-shot="${i}" aria-label="이미지 크게 보기"><img src="${esc(shots[i])}" alt="" loading="lazy" decoding="async"></button>${cap}</figure>`;
    }).join('');
    $('imgs').innerHTML = `<h3 class="i-h">${isRef ? '참고 이미지' : '예시 이미지'}</h3>${isRef ? '<p class="i-sub">수강생 작품이 아닌 무료 참고 사진이에요</p>' : ''}`
      + (list.length ? `<div class="gal">${body}</div>` : `<p class="empty">이미지를 준비하고 있어요.</p>`);
    $('imgs').scrollTop = 0;
  }
  function fades() { [$('depts'), $('courses')].forEach(el => el && el.classList.toggle('more', el.scrollHeight - el.clientHeight - el.scrollTop > 4)); }
  function topTitle() {
    const st = +$('app').dataset.step, r = curRow();
    $('topT').textContent = st === 1 ? '학과를 골라 주세요' : st === 2 ? S.line.name : (r.hub ? '공통기초 순환선' : r.name);
  }
  function render(step) {
    const a = $('app'), l = S.line;
    a.style.setProperty('--c', l.color); a.style.setProperty('--ci', l.ink || l.color); a.style.setProperty('--tint', l.color + '16');
    renderDepts(); renderCourses(); renderDetail();
    $('text').scrollTop = 0;
    if (step) { a.dataset.step = step; root.querySelector('.cols').scrollTop = 0; }
    topTitle(); fades();
  }
  function openLb(i) { lbAt = (i + shots.length) % shots.length; $('lb-img').src = shots[lbAt]; $('lb').hidden = false; $('lb-x').focus(); }
  function closeLb() { $('lb').hidden = true; $('lb-img').removeAttribute('src'); }

  function build(host) {
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<link rel="stylesheet" href="/curriculum/cx.css">
      <div class="app" id="app" data-step="1">
        <header class="top"><button type="button" class="back" id="back" aria-label="이전 단계">‹</button><p class="top-t" id="topT"></p>
          <ul class="legend" aria-label="역 표시">${LEGEND.map(([t, n]) => `<li><i class="lg lg--${t}"></i>${n}</li>`).join('')}</ul></header>
        <div class="cols" id="cols">
          <nav class="col c-dept" id="depts" aria-label="학과"></nav>
          <section class="col c-course" id="courses" aria-label="과정"></section>
          <article class="col c-text" id="text"></article>
          <aside class="col c-imgs" id="imgs" aria-label="예시 이미지"></aside>
        </div>
      </div>
      <div class="lb" id="lb" hidden role="dialog" aria-modal="true" aria-label="이미지 크게 보기">
        <img id="lb-img" alt="">
        <button type="button" class="lb-x" id="lb-x" aria-label="닫기">×</button>
        <button type="button" class="lb-p" id="lb-p" aria-label="이전 이미지">‹</button>
        <button type="button" class="lb-n" id="lb-n" aria-label="다음 이미지">›</button>
      </div>`;
    $('depts').addEventListener('click', e => {
      const b = e.target.closest('.dept'); if (!b) return;
      S.line = lineById(b.dataset.id); S.row = firstRow(S.line);
      render(isNarrow() ? 2 : 0); $('courses').scrollTop = 0; fades();
    });
    $('courses').addEventListener('click', e => {
      const b = e.target.closest('.course'); if (!b) return;
      S.row = +b.dataset.i; render(isNarrow() ? 3 : 0);
    });
    $('text').addEventListener('click', e => {
      const c = e.target.closest('.core'); if (!c) return;
      S.line = data.lines[0]; S.row = +c.dataset.core; render(isNarrow() ? 3 : 0);
    });
    $('back').addEventListener('click', () => { const a = $('app'); a.dataset.step = Math.max(1, +a.dataset.step - 1); render(); $('cols').scrollTop = 0; });
    $('imgs').addEventListener('click', e => { const b = e.target.closest('[data-shot]'); if (b) openLb(+b.dataset.shot); });
    $('lb-x').addEventListener('click', closeLb);
    $('lb-p').addEventListener('click', () => openLb(lbAt - 1));
    $('lb-n').addEventListener('click', () => openLb(lbAt + 1));
    $('lb').addEventListener('click', e => { if (e.target === $('lb')) closeLb(); });
    document.addEventListener('keydown', e => {
      if (!root || $('lb').hidden) return;
      if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') openLb(lbAt - 1); else if (e.key === 'ArrowRight') openLb(lbAt + 1);
    });
    [$('depts'), $('courses')].forEach(el => el.addEventListener('scroll', fades, { passive: true }));
    window.addEventListener('resize', () => { if (S.line) fades(); });
  }
  function showMsg(text, retry) {
    $('cols').innerHTML = `<div class="cx-msg"><div>${esc(text)}${retry ? '<br><button type="button" id="cxRetry">다시 불러오기</button>' : ''}</div></div>`;
    if (retry) $('cxRetry').addEventListener('click', () => location.reload());
  }
  function mount() {
    const host = document.getElementById('cx-host');
    if (!host || host.shadowRoot) return;
    build(host);
    load().then(() => {
      S.line = data.lines.find(l => l.group === 'main') || data.lines[0]; S.row = firstRow(S.line);
      render(1);
    }).catch(() => showMsg('커리큘럼을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', true));
  }
  // 열어 둔 태블릿도 최신 내용으로: 커리큘럼 탭을 다시 열거나 화면으로 돌아올 때 3분이 지났으면 새로 받아 옴(보던 학과·과정 유지)
  function refresh() {
    if (!data || !root || !S.line || Date.now() - loadedAt < 180000) return;
    const keepLine = S.line.id, keepRow = S.row;
    load(true).then(() => {
      if (!lineById(keepLine)) return;
      S.line = lineById(keepLine);
      S.row = S.line.rows[keepRow] ? keepRow : firstRow(S.line);
      const y = $('text').scrollTop;
      render();
      $('text').scrollTop = y;
    }).catch(() => {});
  }
  // 로드맵 '상세 커리큘럼 보기': 그 노선과 같은 id의 학과를 열고 첫 과정을 보여 줌(학과 목록도 그 학과가 보이게 굴림)
  function open(id) {
    if (!root) return;
    const stale = data && Date.now() - loadedAt >= 180000;
    (data && !stale ? Promise.resolve() : load(!!stale)).then(() => {
      const l = lineById(id); if (!l || !$('depts')) return;
      S.line = l; S.row = firstRow(l);
      render(isNarrow() ? 2 : 0); $('courses').scrollTop = 0;
      requestAnimationFrame(() => {
        const box = $('depts'), d = box && box.querySelector('.dept[aria-current]'); if (!d) return;
        const a = box.getBoundingClientRect(), b = d.getBoundingClientRect();
        if (b.top < a.top || b.bottom > a.bottom) box.scrollTop += b.top - a.top - (a.height - b.height) / 2;
        fades();
      });
    }).catch(() => {});
  }
  const onCurriculum = () => document.getElementById('page-curriculum')?.classList.contains('is-active');
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.main-nav__btn[data-page="curriculum"]')) setTimeout(refresh, 0); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && onCurriculum()) refresh(); });

  /* ── PDF용: 화면에서 고른 과정 하나(커리큘럼 글 칸 그대로) + 맨 아래 그 과정 이미지 ──
     key = '학과id.과정번호'(QR 주소에 들어감). 번호가 없거나 범위를 벗어나면 그 학과 첫 과정 */
  function pick(key) {
    const s = String(key || ''), k = s.lastIndexOf('.');
    const l = lineById(k > 0 ? s.slice(0, k) : s); if (!l) return null;
    const i = k > 0 ? +s.slice(k + 1) : NaN;
    const row = Number.isInteger(i) && l.rows[i] ? i : firstRow(l);
    return { l, r: l.rows[row], row };
  }
  function course(key) {
    const p = pick(key); if (!p) return null;
    return { name: p.r.hub ? `${p.l.name} 공통기초` : p.r.name, line: p.l.name };
  }
  // 드라이브 사진: drive.google.com 주소는 중간에 넘겨 주는 단계가 다른 사이트 읽기를 막아서, 최종 주소로 바로 받음
  const driveDirect = u => { const m = /^https:\/\/drive\.google\.com\/.*[?&]id=([\w-]+)/.exec(u); return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w960` : u; };
  // blocks: 쪽 넘김 단위(주차 하나씩, 달 머리는 그 달 첫 주와 같이). gap: 다음 블록까지 띄울 mm(0이면 세로줄이 이어짐)
  function printCourse(key) {
    const p = pick(key); if (!p) return null;
    const { l, r } = p, blocks = [{ cls: 'p-head', html: `<p class="p-org">${esc(ORG)} · 커리큘럼</p>` + headHtml(l, r), gap: 2 }];
    if (r.hub) data.lines[0].rows.forEach((c, i) => blocks.push({ html: coreHtml(c, i), gap: 0 }));
    else {
      const rs = recs(r), textRs = rs.filter(x => x.items.length);
      if (!textRs.length) blocks.push({ html: `<p class="empty">커리큘럼을 준비하고 있어요.</p>`, gap: 3 });
      const info = textRs.length ? infoHtml(rs) : '';
      if (info) blocks.push({ html: info, gap: 2 });
      textRs.forEach(s => {
        let pre = textRs.length > 1 ? `<p class="sec-h">${esc(s.title)}</p>` : '';
        const ws = parseItems(s.items), isWeek = isWeekList(ws);
        (isWeek ? months(ws) : [{ a: ws }]).forEach(g => g.a.forEach((x, i) => {
          const end = i === g.a.length - 1, cls = [i === 0 ? 'is-f' : '', end ? 'is-l' : ''].join(' ').trim();
          blocks.push({ html: (i === 0 ? pre + (g.m ? monHead(g) : '') : '') + `<ol class="tl">${weekLi(x, isWeek, cls)}</ol>`, gap: end ? 4 : 0 });
          pre = '';
        }));
      });
    }
    const im = imgList(l, r);
    const imgs = im.list.map(x => x.yt
      ? { src: ytThumb(x.yt), link: `https://youtu.be/${encodeURIComponent(x.yt)}`, video: true }
      : { src: x.id ? unsplash(x.id) : x.f ? `/images/roadmap-ex/${x.f}` : driveDirect(small(x.u)), cap: capOf(x) });
    return {
      name: course(key).name, color: l.color, ink: l.ink || l.color, blocks, imgs,
      imgHead: im.isRef ? '참고 이미지' : '예시 이미지', imgSub: im.isRef ? '수강생 작품이 아닌 무료 참고 사진이에요' : '',
    };
  }
  // PDF용 스타일: 화면 스타일(cx.css)을 일반 문서에서 쓰게 :host → .cxp 로 바꾸고, 인쇄용 몇 줄을 덧붙임
  const PRINT_CSS = `
    .cxp { height: auto; padding: 0 28px; background: #fff; }
    .cxp.p-head { padding-top: 22px; padding-bottom: 14px; }
    .cxp .p-org { margin: 0 0 14px; padding-bottom: 10px; border-bottom: 2px solid #111; font-size: .8rem; font-weight: 700; color: #6b7280; }
    .cxp .mon-h { position: static; margin-top: 6px; }
    .cxp .sec-h { margin-top: 10px; }
    .cxp .core::after { content: none; }
    .cxp .wk::before { display: block; top: 0; bottom: 0; }
    .cxp .wk.is-f::before { top: 30px; }
    .cxp .wk.is-l::before { bottom: calc(100% - 30px); }
    .cxp .wk.is-f.is-l::before { display: none; }
    .cxp.p-imgs { padding-top: 18px; padding-bottom: 8px; }
    .cxp.p-imgs .i-h { padding-top: 16px; border-top: 1px solid var(--c-border); font-size: 1.2rem; }
    .cxp.p-imgs .i-sub { font-size: .85rem; }`;
  let cssP = null;
  const printStyle = () => cssP || (cssP = fetch('/curriculum/cx.css').then(r => { if (!r.ok) throw new Error('스타일'); return r.text(); })
    .then(t => t.replace(/:host/g, '.cxp') + PRINT_CSS).catch(e => { cssP = null; throw e; }));

  window.CX = {
    load, open,
    current: () => (S.line && root && onCurriculum() ? `${S.line.id}.${S.row}` : null),
    course, printCourse, printStyle,
  };
  if (!/[?&]pdf=/.test(location.search)) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  }
})();
