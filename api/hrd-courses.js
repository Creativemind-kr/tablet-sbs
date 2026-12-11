// 학원 소개 '국비지원 과정': 고용24 훈련과정 검색에서 천안점(SBS아카데미컴퓨터AIX학원) 과정만 골라 줌
// - 공개 검색 화면을 한 번 읽어 요점만(과정명·훈련비·기간·모집 상태). Vercel 서버가 6시간 동안 받아 둔 내용을 다시 씀
// - 못 읽으면 502 → 화면은 예비본 /intro/hrd-courses.json 으로 보여줌(node tools/snapshot_intro.mjs)
const { hrdSearchUrl, parseHrdList, pickHrd, getText } = require('./_intro_parse');

module.exports = async (req, res) => {
  try {
    const html = await getText(hrdSearchUrl(), 15000);
    const all = parseHrdList(html);
    if (!all.length && !/총\s*<[^>]*>\s*0\s*<|총 0건/.test(html)) throw new Error('검색 결과를 읽지 못함');
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=604800');
    return res.status(200).json({ ok: true, at: new Date().toISOString(), all: hrdSearchUrl(), list: pickHrd(all) });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
