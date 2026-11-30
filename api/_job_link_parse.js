// 채용 공고 페이지(HTML)에서 '디자인회사 채용정보' 입력 칸에 넣을 요점만 뽑음
// - 1순위: 공고 페이지가 검색엔진용으로 넣어 둔 표준 정보(schema.org JobPosting, ld+json)
// - 2순위: 잡코리아 화면의 항목 이름(모집분야·고용형태·급여·근무시간 …) 옆 글자
// - 3순위: 링크 미리보기용 정보(og:title, og:description)
// 공고 본문 전체는 가져오지 않음. 회사명·모집 분야·조건 같은 사실 정보만 짧게 정리하고 원문 링크를 남김

const decode = s => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
const clean = s => decode(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function meta(html, name) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i');
  const tag = (html.match(re) || [])[0] || '';
  return decode((tag.match(/content=["']([^"']*)["']/i) || [])[1] || '').trim();
}

// ld+json 안에서 JobPosting 찾기(@graph·배열도 살펴봄)
function findJobPosting(html) {
  const blocks = html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
  const visit = o => {
    if (!o || typeof o !== 'object') return null;
    if (Array.isArray(o)) { for (const x of o) { const r = visit(x); if (r) return r; } return null; }
    const t = o['@type'];
    if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) return o;
    return visit(o['@graph']);
  };
  for (const b of blocks) {
    const body = b.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '');
    try { const r = visit(JSON.parse(body)); if (r) return r; } catch (e) { /* 깨진 블록은 건너뜀 */ }
  }
  return null;
}

// 잡코리아 화면: '항목 이름 값 항목 이름 값 …' 순서로 이어진 글자에서 값만 잘라냄
const JK_LABELS = ['모집분야', '모집인원', '고용형태', '급여', '근무시간', '근무요일', '근무지주소', '인근지하철',
  '지원자격', '경력', '학력', '스킬', '우대조건', '기본우대', '필수사항', '접수기간', '궁금해요', '기업 정보'];
function jobkoreaFields(html) {
  const text = clean(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' '));
  const start = text.indexOf('모집분야 ');
  if (start < 0) return {};
  const part = text.slice(start, start + 3000);
  const pos = [];
  for (const l of JK_LABELS) {
    const i = part.search(new RegExp(`(^|\\s)${l}\\s`));
    if (i >= 0) pos.push([i + (part[i] === ' ' ? 1 : 0), l]);
  }
  pos.sort((a, b) => a[0] - b[0]);
  const out = {};
  pos.forEach(([i, l], k) => {
    const end = k + 1 < pos.length ? pos[k + 1][0] : Math.min(part.length, i + 200);
    const v = part.slice(i + l.length, end).replace(/지도보기|상세요강 참고|로그인 하고.*$/g, '').replace(/\s*\/\s*\)/g, ')').replace(/\(\s*\/\s*/g, '(').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
    if (v && !out[l]) out[l] = v.slice(0, 160);
  });
  return out;
}

const EMP = { FULL_TIME: '정규직', PART_TIME: '파트타임', CONTRACTOR: '계약직', TEMPORARY: '계약직', INTERN: '인턴', PER_DIEM: '일용직', VOLUNTEER: '봉사', OTHER: '' };

// 관련 학과 추정(모집 분야·제목 글자 기준). 틀릴 수 있어서 관리자가 저장 전에 고침
const DEPT_RULES = [
  ['시각편집', /그래픽|편집\s*디자|시각|브랜드|브랜딩|패키지|광고\s*디자|인쇄|출판|상세\s*페이지|콘텐츠\s*디자|BX/i],
  ['웹디자인', /웹(?!툰)|UI|UX|퍼블리/i],
  ['모션/영상', /영상|모션|촬영|유튜브|PD|편집자|프리미어|애프터/i],
  ['마야/CG', /3D|CG|모델링|모델러|마야|블렌더|VFX/i],
  ['인테리어', /인테리어|실내|공간\s*디자|건축|시공|레빗|BIM/i],
  ['아트웍', /일러스트|원화|캐릭터|드로잉/i],
  ['웹툰(드로잉)', /웹툰|만화/],
  ['기계/제품', /제품\s*디자|산업\s*디자|기구\s*설계|기계|캐드|CAD/i],
  ['프로그래밍', /개발|프로그래머|백엔드|프론트엔드|파이썬|자바/i],
];
const guessDept = s => DEPT_RULES.filter(([, re]) => re.test(s)).map(([d]) => d).join(', ');

// 주소 → '서울 강남구 논현동'처럼 짧게
function shortPlace(addr) {
  const a = String(addr || '').trim();
  if (!a) return '';
  const head = a.split(/\s+/).slice(0, 2).join(' ');
  const dong = (a.match(/\(([^,()]*?[동읍면리가])\s*[,)]/) || [])[1] || (a.split(/\s+/)[2] || '').match(/^[^\d\s]+[동읍면]$/)?.[0] || '';
  return dong ? `${head} ${dong.trim()}` : head;
}
const ymd = s => { const m = String(s || '').match(/(\d{4})[-.](\d{1,2})[-.](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };

function parseJobPage(html, url, source) {
  const jp = findJobPosting(html) || {};
  const jk = /jobkorea\.co\.kr$/i.test(new URL(url).hostname) ? jobkoreaFields(html) : {};
  const ogTitle = meta(html, 'og:title'), ogDesc = meta(html, 'og:description') || meta(html, 'description');
  const ogKV = {};
  ogDesc.split(/\s*,\s*(?=[^,:]+\s*:)/).forEach(p => { const m = p.match(/^\s*([^:]+?)\s*:\s*(.+)$/); if (m) ogKV[m[1]] = m[2].trim(); });

  const org = jp.hiringOrganization || {};
  let company = clean(typeof org === 'string' ? org : org.name);
  let title = clean(jp.title);
  if (!title && ogTitle) {
    // '기적기획 채용 - [기적기획] 그래픽디자이너 채용 | 잡코리아' 꼴
    const m = ogTitle.replace(/\s*\|\s*[^|]+$/, '').match(/^(.*?)\s*채용\s*-\s*(.+)$/);
    if (m) { company = company || m[1].trim(); title = m[2].trim(); } else title = ogTitle.replace(/\s*\|\s*[^|]+$/, '');
  }
  // 제목 앞 '[회사명]'·끝의 '채용'은 떼고, 경력 조건을 괄호로 붙임
  title = title.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/\s*(채용|모집)\s*$/, '').trim();
  const career = clean(jp.experienceRequirements && (jp.experienceRequirements.description || jp.experienceRequirements)) || (jk['경력'] || '').replace(/\s*\(.*$/, '') || ogKV['경력'] || '';
  if (career && title && !title.includes(career)) title = `${title} (${career})`;

  const loc = Array.isArray(jp.jobLocation) ? jp.jobLocation[0] : jp.jobLocation;
  const adr = loc && loc.address ? (typeof loc.address === 'string' ? loc.address
    : [loc.address.addressRegion, loc.address.addressLocality, loc.address.streetAddress].filter(Boolean).join(' ')) : '';
  const fullAddr = clean(jk['근무지주소'] || adr);

  const empRaw = Array.isArray(jp.employmentType) ? jp.employmentType : (jp.employmentType ? [jp.employmentType] : []);
  const type = jk['고용형태'] || empRaw.map(e => EMP[String(e).toUpperCase()] ?? String(e)).filter(Boolean).join(', ');

  let pay = jk['급여'] || ogKV['급여'] || '';
  if (!pay && jp.baseSalary && jp.baseSalary.value) {
    const v = jp.baseSalary.value, unit = { YEAR: '연', MONTH: '월', HOUR: '시급' }[String(v.unitText || '').toUpperCase()] || '';
    const n = x => Number(x).toLocaleString('ko-KR');
    if (v.minValue || v.maxValue) pay = `${unit} ${[v.minValue, v.maxValue].filter(Boolean).map(n).join(' ~ ')}원`.trim();
    else if (v.value) pay = `${unit} ${n(v.value)}원`.trim();
  }
  const deadline = ymd(jp.validThrough) || ymd(ogKV['마감일']) || '';
  const edu = clean(jp.educationRequirements && (jp.educationRequirements.credentialCategory || jp.educationRequirements)) || jk['학력'] || ogKV['학력'] || '';

  const lines = [
    ['모집분야', jk['모집분야']],
    ['경력', jk['경력'] || career],
    ['학력', edu],
    ['근무시간', jk['근무시간']],
    ['근무지', fullAddr],
    ['우대', jk['우대조건'] || jk['기본우대']],
  ].filter(([, v]) => String(v || '').trim()).map(([k, v]) => `${k}: ${String(v).trim()}`);
  lines.push(`출처: ${source}`);

  return {
    company, title,
    dept: guessDept([title, jk['모집분야'] || ''].join(' ')),
    place: shortPlace(fullAddr),
    type: String(type || '').trim(),
    pay: String(pay || '').trim(),
    deadline,
    text: lines.join('\n'),
    found: !!(company || title),
  };
}

// ── 회사 로고·대표 이미지 ──
// 공고 화면의 회사 이름 링크 → 잡코리아 기업정보 주소
function companyPageUrl(html) {
  const a = html.match(/data-sentry-component="CompanyName"[\s\S]{0,400}?href="(https:\/\/www\.jobkorea\.co\.kr\/Recruit\/Co_Read\/C\/\d+)"/);
  const b = html.match(/href="(https:\/\/www\.jobkorea\.co\.kr\/Recruit\/Co_Read\/C\/\d+)"/); // 추천 공고 링크는 ?Oem_Code가 붙어 있어 걸러짐
  return (a || b || [])[1] || '';
}
const https = u => (u.startsWith('//') ? 'https:' + u : u).replace(/^http:\/\//, 'https://');
// 기업정보 화면: 1순위 회사 로고, 2순위 회사 소개 사진 첫 장
function imageFromCompanyPage(html) {
  const logo = html.match(/class="logo"\s*>\s*<img[^>]+src="([^"]*Co_Logo[^"]+)"/i) || html.match(/<img[^>]+src="([^"]*\/Co_Logo\/Logo\/[^"]+)"/i);
  if (logo) return { url: https(decode(logo[1])), kind: 'logo' };
  const vis = html.match(/(https?:)?\/\/file\d*\.jobkorea\.co\.kr\/Company\/Visual_Co\/Image_Thumb_View_CoRead\.asp\?FN=[^"'\s)\\]+/i);
  if (vis) return { url: https(decode(vis[0])), kind: 'image' };
  return null;
}
// 공고 상세요강(본문 틀): 첫 이미지
function imageFromPostBody(html) {
  const m = html.match(/<img[^>]+src="((?:https?:)?\/\/[^"]+\.(?:jpe?g|png|gif|webp)(?:\?[^"]*)?)"/i);
  return m ? { url: https(decode(m[1])), kind: 'image' } : null;
}

module.exports = { parseJobPage, shortPlace, guessDept, companyPageUrl, imageFromCompanyPage, imageFromPostBody };
