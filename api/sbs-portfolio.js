// 학원 소개 '수강생 작품': sbsart.com 포트폴리오에서 학과별 작품을 가져옴
// - ?d=학과(sbsart 분류) → 그 학과 목록 첫 화면(베스트 + 최근) 16개. 서버가 하루 동안 받아 둔 내용을 다시 씀
// - ?d=학과&seq=번호 → 작품 하나(원본 이미지·영상, 지점, 작품명, 수강과정, 제작 프로그램). 30일 동안 다시 씀
// - 정해 둔 학과·숫자 번호만 받음(아무 주소나 대신 열어 주지 않게). 못 읽으면 502 → 화면은 예비본 /intro/sbs-portfolio.json
const { PF_DEPTS, pfListUrl, pfViewUrl, parsePfList, parsePfView, getText } = require('./_intro_parse');

module.exports = async (req, res) => {
  const d = PF_DEPTS.find(x => x.k === String(req.query.d || ''));
  if (!d) { res.setHeader('Cache-Control', 'no-store'); return res.status(400).json({ ok: false, error: '학과가 올바르지 않아요' }); }
  const seq = String(req.query.seq || '');
  try {
    if (seq) {
      if (!/^\d{1,7}$/.test(seq)) { res.setHeader('Cache-Control', 'no-store'); return res.status(400).json({ ok: false, error: '작품 번호가 올바르지 않아요' }); }
      const v = parsePfView(await getText(pfViewUrl(seq, d.k)));
      if (!v || (!v.imgs.length && !v.videos.length)) throw new Error('작품을 찾지 못함');
      res.setHeader('Cache-Control', 'public, s-maxage=2592000, stale-while-revalidate=2592000');
      return res.status(200).json(Object.assign({ ok: true, link: pfViewUrl(seq, d.k) }, v));
    }
    const list = parsePfList(await getText(pfListUrl(d.k)), d.k).slice(0, 16);
    if (!list.length) throw new Error('목록이 비었음');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ ok: true, at: new Date().toISOString(), d: d.k, all: pfListUrl(d.k), list });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
