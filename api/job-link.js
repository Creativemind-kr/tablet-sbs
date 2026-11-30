// 공고 링크 → '디자인회사 채용정보' 입력 칸 자동 채우기
// - 관리자가 추가/수정 창에서 '링크로 채우기'를 누를 때만 그 공고 한 건을 읽음(목록을 긁어 모으지 않음)
// - 정해 둔 채용 사이트 주소만 받음(아무 주소나 대신 열어 주는 통로가 되지 않게)
// - 사람인은 브라우저가 아닌 접속을 막아 두어서 넣지 않음(브라우저인 척 속여서 읽지 않음)
// - 사이트 robots.txt가 막지 않은 공고 상세 화면만, 우리 서비스 이름을 밝힌 채로 읽음
const { parseJobPage, companyPageUrl, imageFromCompanyPage, imageFromPostBody } = require('./_job_link_parse');

const SITES = [
  { host: /(^|\.)jobkorea\.co\.kr$/i, name: '잡코리아',
    canon: u => { const m = u.pathname.match(/\/Recruit\/GI_Read\/(\d+)/i); return m ? `https://www.jobkorea.co.kr/Recruit/GI_Read/${m[1]}` : null; } },
];
const UA = 'tablet-sbs-link-preview/1.0 (+https://tablet-sbs.vercel.app)';
const MAX_BYTES = 2 * 1024 * 1024;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let u;
  try { u = new URL(String(req.query.url || '').trim()); } catch (e) { return res.status(400).json({ ok: false, error: '링크 주소가 올바르지 않아요' }); }
  const site = u.protocol === 'https:' && SITES.find(s => s.host.test(u.hostname));
  if (!site) return res.status(400).json({ ok: false, error: '지금은 잡코리아 공고 링크만 불러올 수 있어요' });
  const url = site.canon(u);
  if (!url) return res.status(400).json({ ok: false, error: '공고 상세 화면 링크가 아니에요' });

  try {
    const r = await get(url, 9000);
    const finalHost = new URL(r.url || url).hostname;
    if (!SITES.some(s => s.host.test(finalHost))) return res.status(502).json({ ok: false, error: '공고 사이트가 다른 곳으로 넘겨서 읽지 않았어요' });
    if (!r.ok) return res.status(502).json({ ok: false, error: `공고 사이트가 응답하지 않아요 (${r.status})` });
    const html = await text(r);
    if (html == null) return res.status(502).json({ ok: false, error: '공고 페이지가 너무 커요' });
    const job = parseJobPage(html, url, site.name);
    if (!job.found) return res.status(422).json({ ok: false, error: '이 링크에서 공고 정보를 찾지 못했어요. 마감·삭제된 공고인지 확인해 주세요' });
    delete job.found;
    // 회사 로고 → 회사 소개 사진 → 공고 본문 첫 이미지 순서로 하나(못 찾아도 나머지 칸은 그대로 돌려줌)
    const img = await findImage(html, url).catch(() => null);
    return res.status(200).json({ ok: true, job: Object.assign(job, { link: url, logo: img ? img.url : '', logoKind: img ? img.kind : '' }) });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.name === 'AbortError' ? '공고 사이트 응답이 너무 늦어요' : '공고를 읽지 못했어요' });
  }
};

async function get(url, ms) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'ko' }, redirect: 'follow', signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}
async function text(r) {
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.length > MAX_BYTES ? null : buf.toString('utf8');
}
async function page(url) {
  try { const r = await get(url, 6000); return r.ok && /jobkorea\.co\.kr$/i.test(new URL(r.url || url).hostname) ? await text(r) : null; }
  catch (e) { return null; }
}
async function findImage(postHtml, postUrl) {
  const co = companyPageUrl(postHtml);
  const gno = (postUrl.match(/GI_Read\/(\d+)/) || [])[1];
  const [coHtml, bodyHtml] = await Promise.all([
    co ? page(co) : null,
    gno ? page(`https://www.jobkorea.co.kr/Recruit/GI_Read_Comt_Ifrm?Gno=${gno}`) : null,
  ]);
  return (coHtml && imageFromCompanyPage(coHtml)) || (bodyHtml && imageFromPostBody(bodyHtml)) || null;
}
