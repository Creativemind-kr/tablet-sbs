// 학원 소개 화면에 쓰는 바깥 자료 읽기(서버 함수·예비본 만들기 도구가 같이 씀)
// 1) 고용24 훈련과정 검색 결과 → 천안점(SBS아카데미컴퓨터AIX학원) 국비과정 목록
// 2) sbsart.com 포트폴리오(학과별 목록, 작품 상세) → 수강생 작품
// 3) cheonan.sbsart.com 세미나 & 특강(천안점 글만) → 학원 소개 맨 아래
// 모두 공개된 화면을 한 번 읽어 요점만 뽑음. 서버가 받아 둔 내용을 몇 시간~하루 동안 다시 씀(매번 읽지 않음)

const decode = s => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
const clean = s => decode(String(s || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const UA = 'tablet-sbs-intro/1.0 (+https://tablet-sbs.vercel.app)';

/* ── 고용24 ── */
const ORG = 'SBS아카데미컴퓨터AIX학원';
const ymd = d => d.toISOString().slice(0, 10);
// 검색 화면 주소. keyword를 주면 그 과정 하나만 나옴(과정 상세 화면은 고용24 로그인 연결을 거쳐야 열려서 검색 결과로 보냄)
function hrdSearchUrl({ keyword = '', from, to } = {}) {
  const now = new Date();
  const a = from || new Date(now.getTime() - 200 * 864e5), b = to || new Date(now.getTime() + 400 * 864e5);
  const p = new URLSearchParams({
    dghtSe: 'A', traingMthCd: 'A', tracseTme: '1', endDate: ymd(b).replace(/-/g, ''), keyword1: keyword, trng_prd: 'A', keyword2: '',
    pageSize: '50', orderBy: 'ASC', startDate_datepicker: ymd(a), currentTab: '1', topMenuYn: '', pop: '', tracseId: '', pageRow: '50',
    totamtSuptYn: 'A', ncsSearchKeyword: '', keywordTrngNm: ORG, crseTracseSeNum: '', keywordType: '1', gb: '', keyword,
    kDgtlYn: '', area: '44|충남 전체', orderKey: '2', mberSe: '', kdgLinkYn: '', srchType: 'all_type', max_trng: '', totTraingTime: 'A',
    tranRegister: '', trng_type: 'A', mberId: '', i2: 'A', pageId: '2', areaSearchKeyword: '', noTrngPay: 'Y',
    programMenuIdentification: 'EBG020000000310', endDate_datepicker: ymd(b), min_trng: '', monthGubun: '', pageOrder: '2ASC', pageIndex: '1',
    chkNoTrngPay: 'Y', bgrlInstYn: '', startTrngPay: '', startDate: ymd(a).replace(/-/g, ''), endTrngPay: '', crseTracseSe: '',
    crseTracseSeKDT: '', ncs: '', gvrnInstt: '', selectNCSKeyword: '', compareArgArr: '', action: 'trnnCrsInfPost.do',
  });
  return 'https://www.work24.go.kr/hr/a/a/1100/trnnCrsInf.do?' + p;
}
const won = s => { const m = String(s || '').match(/([\d,]+)\s*원/); return m ? +m[1].replace(/,/g, '') : null; };
function parseHrdList(html) {
  const parts = String(html || '').split('<div class="list" data-tracseid="').slice(1);
  const out = [];
  for (const b of parts) {
    const id = b.slice(0, b.indexOf('"'));
    const tme = (b.match(/data-tracsetme="(\d+)"/) || [])[1] || '1';
    const org = clean((b.match(/fn_viewTrainstInfo\([^)]*\)">([\s\S]*?)<\/a>/) || [])[1]);
    const title = clean((b.match(/<h3 class="t3_sb[^"]*">([\s\S]*?)<\/h3>/) || [])[1]);
    if (!id || !title) continue;
    const tags = [...b.matchAll(/<span class="clr_blue fw600">([\s\S]*?)<\/span>/g)].map(m => clean(m[1])).filter(Boolean);
    const fee = won((b.match(/aria-label="할인 전 금액:\s*([^"]+)"/) || [])[1]);
    const self = won((b.match(/aria-label="할인 금액:\s*([^"]+)"/) || [])[1]);
    const per = clean((b.match(/<span class="time[^"]*"[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    const pm = per.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})(?:\s*\((\d+)회차\))?/);
    const hours = clean((b.match(/>\s*(\d+일,\s*총\s*[\d,]+시간)\s*</) || [])[1]);
    const status = clean((b.match(/<div class="right_btn_area[\s\S]*?<span class="t3_sb[^"]*"[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    const right = clean((b.match(/<div class="right_btn_area[\s\S]*$/) || [''])[0]).slice(0, 200);
    out.push({
      id, tme, org, title, tags,
      fee, self, full: /전액정부지원/.test(right),
      start: pm ? pm[1] : '', end: pm ? pm[2] : '', round: pm && pm[3] ? +pm[3] : null,
      hours, status,
      link: hrdSearchUrl({ keyword: title }),
    });
  }
  return out;
}
// 천안점 과정만, 끝나지 않은 것만. 모집 중·예정이 먼저(시작일 빠른 순), 그다음 진행 중(시작일 늦은 순)
function pickHrd(list, today = ymd(new Date())) {
  const own = list.filter(c => c.org.replace(/\s/g, '') === ORG && (!c.end || c.end >= today));
  const open = c => /모집중|모집예정|접수중/.test(c.status) || (c.start && c.start > today && !/마감/.test(c.status));
  const seen = new Set();
  return own.filter(c => (seen.has(c.id + c.tme) ? false : seen.add(c.id + c.tme)))
    .sort((a, b) => (open(b) - open(a)) || (open(a) ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start)))
    .map(c => Object.assign(c, { open: open(c) }));
}

/* ── sbsart.com 포트폴리오 ── */
// 학과 탭: sbsart 분류(selMater) 그대로. 순서·이름·색은 사이트 로드맵 노선을 따름
const PF_DEPTS = [
  { k: 'artwork', name: '아트웍·웹툰', color: '#ca8a04' },
  { k: 'DTP', name: '시각편집', color: '#ef7c1c' },
  { k: 'web', name: '웹디자인', color: '#d4003b' },
  { k: '모션그래픽', name: '모션/영상', color: '#8b5cf6' },
  { k: 'VFX', name: '마야/CG', color: '#e6186c' },
  { k: 'interior', name: '인테리어', color: '#65830d' },
  { k: 'product', name: '기계/제품', color: '#0d9488' },
];
const PF_BASE = 'https://sbsart.com/portfolio/';
const pfListUrl = k => `${PF_BASE}portfolio.asp?selMater=${encodeURIComponent(k)}`;
const pfViewUrl = (seq, k) => `${PF_BASE}portfolio_view.asp?txtCurPage=1&txtContentSeq=${seq}&selMater=${encodeURIComponent(k)}`;
// 파일 이름에 한글·띄어쓰기가 많아서 주소에 쓸 수 있게 바꿔 둠(이미 바뀐 %xx는 그대로)
const abs = u => { const s = decode(u).trim(); return (s.startsWith('//') ? 'https:' + s : s.replace(/^http:\/\//, 'https://')).replace(/[^\x21-\x7e]+/g, encodeURIComponent); };
const CDN = /^https:\/\/cdn\.koreaedugroup\.com\/sbsfile\//;
function parsePfList(html, k) {
  const out = [];
  const re = /<li class="pf-item([^"]*)"><a href="([^"]+)"><span class="pf-ph"><img src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const seq = (decode(m[2]).match(/txtContentSeq=(\d+)/) || [])[1], img = abs(m[3]);
    if (!seq || !CDN.test(img)) continue;
    out.push({ seq: +seq, img, best: /best/.test(m[1]), link: pfViewUrl(seq, k) });
  }
  return out;
}
function parsePfView(html) {
  const s = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  const i = s.indexOf('class="detail-body"'), j = s.indexOf('class="portfolio-focus"', i);
  if (i < 0) return null;
  const body = s.slice(i, j > i ? j : i + 20000);
  const imgs = [...new Set([...body.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => abs(m[1])).filter(u => CDN.test(u)))];
  const videos = [...new Set([...body.matchAll(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/g)].map(m => m[1]))];
  const focus = j > 0 ? s.slice(j, j + 8000) : '';
  const branch = (clean((focus.match(/<div class="portfolio-focus-cont">[\s\S]*?<p>([\s\S]*?)<\/p>/) || [])[1]).match(/(\S+지점)/) || [])[1] || '';
  const f = {};
  for (const m of focus.matchAll(/<li>\s*<h5>([\s\S]*?)<\/h5>([\s\S]*?)<\/li>/g)) { const k = clean(m[1]), v = clean(m[2]); if (k && v) f[k] = v; }
  return { imgs, videos, branch, work: f['작품명'] || '', course: f['수강과정'] || '', tools: f['제작프로그램'] || '' };
}

/* ── 세미나 & 특강(천안점, cheonan.sbsart.com, 12/14) ──
   목록 첫 화면(최근 8건): 제목·포스터 → 글마다 상세 화면에서 올린 날짜·포스터 원본
   일시·장소 같은 내용은 포스터 그림 안에만 있어서 글자로는 제목·올린 날짜만 씀 */
const SEM_BASE = 'https://cheonan.sbsart.com/community/';
const SEM_PLACE = 70;   // 천안
const semListUrl = () => `${SEM_BASE}seminar.asp?placeSeq=${SEM_PLACE}`;
const semViewUrl = (seq, db) => `${SEM_BASE}seminar_view.asp?seq=${seq}&hidDbType=${encodeURIComponent(db || 'NEW')}&placeSeq=${SEM_PLACE}`;
function parseSemList(html) {
  const s = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  // 포스터를 누르면 따로 만든 소개 페이지로 가는 글(var seminarLandingUrl = { 92: "/landing/…" })
  const land = {};
  const lm = s.match(/seminarLandingUrl\s*=\s*\{([^}]*)\}/);
  if (lm) for (const m of lm[1].matchAll(/(\d+)\s*:\s*["']([^"']+)["']/g)) land[m[1]] = m[2];
  const out = [];
  const re = /fnDetail\((\d+),\s*'(\w+)'\)[^>]*>\s*<div class="smImg" style="background:url\('([^']+)'\)[\s\S]*?<span>([\s\S]*?)<\/span>/g;
  let m;
  while ((m = re.exec(s))) {
    const img = abs(m[3]);
    if (!CDN.test(img)) continue;
    const seq = +m[1], db = m[2];
    out.push({ seq, db, title: clean(m[4]), img, link: land[seq] ? new URL(land[seq], SEM_BASE).href : semViewUrl(seq, db) });
  }
  return out;
}
function parseSemView(html) {
  const s = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  const date = (s.match(/<span class="date">\s*(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
  const i = s.indexOf('class="detail-body'), j = i < 0 ? -1 : s.indexOf('class="btn-area"', i);
  const body = i < 0 ? '' : s.slice(i, j > i ? j : i + 20000);
  const imgs = [...new Set([...body.matchAll(/<img[^>]+src=['"]([^'"]+)['"]/g)].map(m => abs(m[1])).filter(u => CDN.test(u)))];
  return { date, imgs };
}
// 목록 + 글마다 상세(동시에 읽음). 상세를 못 읽은 글은 목록의 포스터만 씀
async function loadSeminars() {
  const list = parseSemList(await getText(semListUrl())).slice(0, 8);
  if (!list.length) throw new Error('세미나 목록이 비었음');
  const views = await Promise.allSettled(list.map(x => getText(semViewUrl(x.seq, x.db)).then(parseSemView)));
  list.forEach((x, k) => {
    const v = views[k].status === 'fulfilled' ? views[k].value : { date: '', imgs: [] };
    x.date = v.date; x.imgs = v.imgs.length ? v.imgs : [x.img];
    delete x.db;
  });
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.seq - a.seq);   // 최근 올린 순
  return { ok: true, at: new Date().toISOString(), all: semListUrl(), list };
}

async function getText(url, ms = 12000, max = 4 * 1024 * 1024) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'ko' }, redirect: 'follow', signal: c.signal })
      .catch(e => { throw new Error(`접속 실패(${(e.cause && (e.cause.code || e.cause.message)) || e.name || e.message})`); });
    if (!r.ok) throw new Error('응답 ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > max) throw new Error('너무 큼');
    return buf.toString('utf8');
  } finally { clearTimeout(t); }
}

module.exports = { ORG, hrdSearchUrl, parseHrdList, pickHrd, PF_DEPTS, pfListUrl, pfViewUrl, parsePfList, parsePfView, semListUrl, parseSemList, parseSemView, loadSeminars, getText };
