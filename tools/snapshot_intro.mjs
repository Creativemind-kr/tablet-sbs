// 학원 소개 화면 예비본 만들기: 고용24 국비과정 + sbsart 학과별 포트폴리오 목록 + 천안점 세미나·특강을 지금 내용으로 저장
// 쓰는 곳: 서버 함수(/api/hrd-courses, /api/sbs-portfolio, /api/seminars)가 바깥 사이트를 못 읽을 때 화면이 대신 보여줌
// 실행: node tools/snapshot_intro.mjs            → intro/hrd-courses.json, intro/sbs-portfolio.json, intro/seminars.json
//       node tools/snapshot_intro.mjs seminars   → 하나만(hrd | portfolio | seminars)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const P = require('../api/_intro_parse.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
fs.mkdirSync(path.join(root, 'intro'), { recursive: true });
const only = process.argv[2] || '';
const want = k => !only || only === k;

if (want('hrd')) {
  const html = await P.getText(P.hrdSearchUrl(), 20000);
  const list = P.pickHrd(P.parseHrdList(html));
  fs.writeFileSync(path.join(root, 'intro/hrd-courses.json'), JSON.stringify({ ok: true, at: new Date().toISOString(), all: P.hrdSearchUrl(), list }, null, 1));
  console.log('국비과정', list.length, list.map(c => `${c.status} ${c.title}`));
}

if (want('portfolio')) {
  const depts = {};
  for (const d of P.PF_DEPTS) {
    depts[d.k] = P.parsePfList(await P.getText(P.pfListUrl(d.k)), d.k).slice(0, 16);
    console.log('포트폴리오', d.name, depts[d.k].length);
  }
  fs.writeFileSync(path.join(root, 'intro/sbs-portfolio.json'), JSON.stringify({ ok: true, at: new Date().toISOString(), depts }, null, 1));
}

if (want('seminars')) {
  const d = await P.loadSeminars();
  fs.writeFileSync(path.join(root, 'intro/seminars.json'), JSON.stringify(d, null, 1));
  console.log('세미나·특강', d.list.length, d.list.map(x => `${x.date} ${x.title} (포스터 ${x.imgs.length})`));
}
