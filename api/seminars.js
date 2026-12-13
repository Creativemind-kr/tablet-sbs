// 학원 소개 맨 아래 '세미나 & 특강': 천안점(cheonan.sbsart.com) 세미나·특강 최근 8건 (12/14 사용자 요청)
// - 제목·올린 날짜·포스터. 서버가 6시간 동안 받아 둔 내용을 다시 씀(화면 열 때마다 천안점 사이트를 읽지 않음)
// - 못 읽으면 502 → 화면은 예비본 /intro/seminars.json (node tools/snapshot_intro.mjs seminars)
const { loadSeminars } = require('./_intro_parse');

module.exports = async (req, res) => {
  try {
    const d = await loadSeminars();
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=604800');
    return res.status(200).json(d);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
