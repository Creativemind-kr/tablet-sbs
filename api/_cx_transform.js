// 커리큘럼 수정 페이지 내용(?site=1) → 태블릿 사이트 커리큘럼 탭 데이터
// api/curriculum.js(3분마다 자동)와 tools/snapshot_curriculum.mjs(예비본 curriculum/data.json)가 같이 씀
const GAS_SITE_URL = 'https://script.google.com/macros/s/AKfycbw7Sz2qMarWhGdmZ1G-9zlaUSRZOTG_o1UlFNaFCRpfN5De78arjCYS2Yvv9HfZYm0/exec?site=1';
const KEEP_LINE = ['id', 'name', 'tab', 'color', 'ink', 'group', 'solo', 'ex'];
const KEEP_ROW = ['name', 't', 'src', 'parts', 'day', 'wk', 'badge', 'note', 'desc', 'hub', 'pf', 'stock'];
const empty = v => v == null || v === '' || (Array.isArray(v) && !v.length);

// 시각편집은 로드맵 순서로(11/27): 그래픽아트웍 → 브랜딩디자인 → 인디자인 → 컴퓨터그래픽기능사 → AI시각디자인 → AI편집포폴 → AI디자인수익화
// 수정 페이지가 이미 새 순서로 바뀌어 있으면 손대지 않음
function fixL3(line, lines) {
  const by = {};
  line.rows.forEach(r => { if (!r.hub && r.name) by[r.name] = r; });
  const OLD = ['AI그래픽아트웍', 'AI브랜딩디자인', '인디자인'];
  if (!OLD.every(n => by[n])) return;
  const l9 = lines.find(l => l.id === 'l9');
  const cert = l9 && l9.rows.find(r => r.name === '국가기술자격증');
  const hub = line.rows.filter(r => r.hub);
  const rest = line.rows.filter(r => !r.hub && OLD.indexOf(r.name) < 0);
  const cg = rest.some(r => r.name === '컴퓨터그래픽기능사') ? [] : [{
    name: '컴퓨터그래픽기능사', t: 'g', desc: '국가기술자격 실기 대비',
    day: cert && cert.day, wk: cert && cert.wk, src: ['d01|컴퓨터그래픽기능사'],
  }];
  line.rows = hub.concat(
    [Object.assign({}, by['AI그래픽아트웍'], { name: '그래픽아트웍', t: 'g', desc: '비주얼 합성 · 아트웍 심화' }),
      Object.assign({}, by['AI브랜딩디자인'], { name: '브랜딩디자인', t: 'g' }),
      by['인디자인']],
    cg, rest);
}

// 공통기초 순환선 맨 앞에 컴퓨터기초(11/28, 로드맵 CORE 01). 수정 페이지에 아직 이 과정이 없어 내용은 사이트에 있던 4주 과정을 씀
// 수정 페이지에 '컴퓨터기초'가 생기면 그쪽 내용을 그대로 씀(여기서는 손대지 않음)
const PC_BASICS = {
  id: 'site|컴퓨터기초',
  row: { name: '컴퓨터기초', t: 'g', desc: '컴퓨터 구성·운영체제 · 문서·엑셀 기초', badge: 'CORE 01' },
  record: { title: '컴퓨터기초', imgs: [], items: [
    '## Week 01', '# How to use computer?', '컴퓨터 기본 구성 이해', '운영체제의 이해',
    '## Week 02', '# 웹 브라우저 및 보안', '웹 브라우저 사용방법/컴퓨터 보안 상식', '# 문서작업 기초', '파워포인트 기초/슬라이드/목차/차트/도형',
    '## Week 03', '# 파워포인트 기초', '슬라이드/동영상/차트/도형', '# 엑셀 기초', '기초함수/표/행/열',
    '## Week 04', '# 프리미어 기초', '프로젝트/시퀀스/클립자르기/자막', '# AI 기초', '프롬프트 작성방법/움직이는 AI 영상 만들기',
  ] },
};
function addPcBasics(src) {
  const hub = src.lines.find(l => l.id === 'hub');
  if (!hub || hub.rows.some(r => r.name === '컴퓨터기초')) return;
  hub.rows.forEach(r => { const m = /^CORE (\d+)$/.exec(r.badge || ''); if (m) r.badge = 'CORE ' + String(+m[1] + 1).padStart(2, '0'); });
  hub.rows.unshift(Object.assign({ src: [PC_BASICS.id] }, PC_BASICS.row));
  src.records[PC_BASICS.id] = PC_BASICS.record;
}

// AI유튜브 1~3 개편(12/16): 'AI크리에이터-유튜브'(12주) 한 과정 → 로드맵과 같은 이름의 과정 3개(각 4주·8회)
// 글은 수정 페이지의 12주 내용을 4주씩 그대로 나눠 씀(1~4주 · 5~8주 · 9~12주, 번호만 Week 01부터 다시)
// 12주 모양이 아니게 바뀌면 나누지 않고 이름만 새 이름으로 보여 줌. 수정 페이지에서 과정이 이미 나뉘면 손대지 않음
const YT = { src: 'd09|AI유튜브', rows: [
  { name: 'AI유튜브 정보형 숏폼제작반', desc: '정보 채널 기획 · 대본 · AI 보이스' },
  { name: 'AI유튜브 바이럴 숏폼제작반', desc: '스토리 콘티 · 캐릭터 · 모션 연출' },
  { name: 'AI유튜브 영상제작반', desc: 'AI 음악 · 비트 편집 · 영상 효과' },
] };
function splitYoutube(src) {
  const line = src.lines.find(l => l.id === 'lkg'), rec = src.records[YT.src];
  const at = line ? line.rows.findIndex(r => (r.src || []).length === 1 && r.src[0] === YT.src && (r.parts || []).length === 3) : -1;
  if (at < 0 || !rec) return;
  const row = line.rows[at], part = [[], [], []], seen = new Set();
  let m = -1, ok = true;
  (rec.items || []).forEach(it => {
    const w = /^## Week (\d+)\s*$/i.exec(it);
    if (w) { seen.add(+w[1]); m = Math.ceil(+w[1] / 4) - 1; it = '## Week ' + String((+w[1] - 1) % 4 + 1).padStart(2, '0'); }
    if (part[m]) part[m].push(it); else ok = false;
  });
  if (!ok || seen.size !== 12) { row.name = 'AI유튜브'; row.parts = YT.rows.map(x => x.name); return; }
  line.rows.splice(at, 1, ...YT.rows.map((x, i) => {
    const id = YT.src + '#' + (i + 1);
    src.records[id] = Object.assign({}, rec, { title: x.name, items: part[i] });
    const r = Object.assign({}, row, x, { src: [id] });
    delete r.parts;
    if (row.stock) r.stock = row.stock.slice(i).concat(row.stock.slice(0, i));   // 참고 사진은 같은 3장을 순서만 다르게
    return r;
  }));
}

function transform(d) {
  const src = JSON.parse(JSON.stringify(d));
  addPcBasics(src);
  splitYoutube(src);
  const lines = src.lines.map(l => {
    if (l.id === 'l3') fixL3(l, src.lines);
    const nl = {};
    KEEP_LINE.forEach(k => { if (!empty(l[k])) nl[k] = l[k]; });
    nl.rows = (l.rows || []).map(r => {
      const o = {};
      KEEP_ROW.forEach(k => { if (!empty(r[k])) o[k] = r[k]; });
      if (['both', 'week', 'end'].indexOf(o.day) < 0) delete o.day;   // 신설 예정·시수 조정 중 같은 내부 표시는 안 보임
      return o;
    });
    return nl;
  });
  const used = new Set(lines.flatMap(l => l.rows.flatMap(r => r.src || [])));
  const records = {};
  Array.from(used).sort().forEach(k => {
    const r = src.records[k];
    if (!r) return;
    const o = { title: r.title, items: r.items || [], imgs: (r.imgs || []).filter(u => /^https:\/\//.test(u)) };
    if (r.info) o.info = r.info;
    records[k] = o;
  });
  const pf = {};
  Object.keys(src.pf || {}).forEach(k => { if (lines.some(l => l.rows.some(r => r.pf === k))) pf[k] = src.pf[k]; });
  return { lines, records, pf };
}

module.exports = { transform, GAS_SITE_URL };
