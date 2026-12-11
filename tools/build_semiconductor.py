# 반도체 엔지니어 프로젝트 과정(별도 과정) → 커리큘럼 탭 맨 아래 '별도 과정' (12/11 사용자 요청)
#  원본: D:/Projects/aix-semiconductor-course/반도체 엔지니어 프로젝트 과정 평일주말반_V0N.html (번호가 가장 큰 것)
#  만드는 것
#   1) curriculum/semi/semi.json  : 커리큘럼 탭에 붙일 학과 1개(평일반·주말반) + 주차 글 (cx.js가 읽어서 맨 아래에 붙임)
#   2) curriculum/semi/img/*.webp : 원본 안 '실제 수업에서 다루는 자료' 이미지 → 오른쪽 예시 이미지 칸
#   3) ref/semiconductor.html     : 원본 파일 그대로(참고 자료, 사이트 안에서 바로 열림)
#  원본이 새 번호(V04 …)로 바뀌면 이것만 다시 실행 → 점검 → push
# 실행: python -I -X utf8 D:/Projects/curriculum-site/tools/build_semiconductor.py
import base64, glob, html, io, json, os, re, shutil
from PIL import Image

SRC_DIR = 'D:/Projects/aix-semiconductor-course'
SITE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(SITE, 'curriculum', 'semi')
IMG = os.path.join(OUT, 'img')
REF = os.path.join(SITE, 'ref', 'semiconductor.html')


def latest():
    fs = glob.glob(os.path.join(SRC_DIR, '반도체 엔지니어 프로젝트 과정*_V*.html'))
    if not fs: raise SystemExit('원본 파일이 없습니다: ' + SRC_DIR)
    return max(fs, key=lambda f: int(re.search(r'_V(\d+)\.html$', f).group(1)))


def text(s):
    s = re.sub(r'<br\s*/?>', ' ', s or '')
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def one(pat, s, default=''):
    m = re.search(pat, s, re.S)
    return m.group(1) if m else default


def save_img(data_uri, name):
    """평일반 자료는 SVG 그림, 주말반은 WebP(이름표만 jpeg) → 원본 그대로 저장(SVG는 그대로, 큰 사진만 1600px로 줄임)"""
    raw = base64.b64decode(data_uri.split(',', 1)[1])
    if raw.lstrip()[:4] == b'<svg' or raw.lstrip()[:5] == b'<?xml':
        open(os.path.join(IMG, name + '.svg'), 'wb').write(raw)
        return f'/curriculum/semi/img/{name}.svg'
    im = Image.open(io.BytesIO(raw))
    if im.format == 'WEBP' and im.width <= 1600:
        open(os.path.join(IMG, name + '.webp'), 'wb').write(raw)
    else:
        im = im.convert('RGB')
        if im.width > 1600: im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
        im.save(os.path.join(IMG, name + '.webp'), 'WEBP', quality=82, method=6)
    return f'/curriculum/semi/img/{name}.webp'


def panels(block, prefix, week_name):
    """한 반의 주차·회차 글과 자료 이미지"""
    items, imgs = [], []
    for i, a in enumerate(re.findall(r'<article class="sp"[^>]*>(.*?)</article>', block, re.S), 1):
        cnt = text(one(r'<div class="sp-count">.*?<span>(.*?)</span>', a))      # 'WEEK 01 | 매주 화, 목 …' / '1회차 · 격주 토요일 …'
        items.append('## ' + week_name(cnt, i))
        items.append('# ' + text(one(r'<h3>(.*?)</h3>', a)))
        simple = text(one(r'<p class="simple">(.*?)</p>', a))
        if simple: items.append(simple)
        items += [text(x) for x in re.findall(r'<li>(.*?)</li>', one(r'<ul>(.*?)</ul>', a))]
        tags = [text(x) for x in re.findall(r'<span>(.*?)</span>', one(r'<div class="tags">(.*?)</div>', a))]
        if tags: items.append('@tool ' + ' '.join(tags))
        out = one(r'<p class="out">(.*?)</p>', a)
        if out:
            code, rest = text(one(r'<b>(.*?)</b>', out)), text(re.sub(r'<b>.*?</b>', '', out, flags=re.S)).lstrip('· ').strip()
            items.append('@out ' + ' · '.join(x for x in (code, rest) if x))
        seen = set()
        for k, (src, alt) in enumerate(re.findall(r'data-src="(data:image/[^"]+)" data-alt="([^"]*)"', a), 1):
            if src in seen: continue
            seen.add(src)
            imgs.append(save_img(src, f'{prefix}{i:02d}_{k}'))
    return items, imgs


def info(btn):
    d = {text(k): text(v) for k, v in re.findall(r'<dt>(.*?)</dt><dd>(.*?)</dd>', btn)}
    return d


def main():
    src = latest()
    s = open(src, encoding='utf-8').read()
    cur = one(r'(<section class="sec bg0" id="curriculum".*?</section>)', s)
    if not cur: raise SystemExit('원본에서 커리큘럼 구역(id="curriculum")을 찾지 못했습니다')
    wd_btn, we_btn = one(r'(<button[^>]*id="cpWd".*?</button>)', cur), one(r'(<button[^>]*id="cpWe".*?</button>)', cur)
    wd_blk = one(r'(<div class="cl-panel" id="clWd".*?)<div class="cl-panel" id="clWe"', cur)
    we_blk = one(r'(<div class="cl-panel" id="clWe".*)', cur)

    if os.path.isdir(IMG): shutil.rmtree(IMG)
    os.makedirs(IMG); os.makedirs(os.path.dirname(REF), exist_ok=True)

    # 평일반은 'Week 01 … Week 11~12'로 저장 → 화면에서 달(1~3달차)로 묶임. 주말반은 '1회차 …'
    wk = lambda c, i: 'Week ' + re.sub(r'\s+', '', one(r'WEEK\s*([\d~\s]+)', c, str(i))).strip()
    rd = lambda c, i: (one(r'(\d+회차)', c) or f'{i}회차')
    wd_items, wd_imgs = panels(wd_blk, 'wd', wk)
    we_items, we_imgs = panels(we_blk, 'we', rd)
    a, b = info(wd_btn), info(we_btn)
    note = text(one(r'<p class="note">(.*?)</p>', cur))

    def desc(d):   # '매주 화, 목 20:00~22:00 (회당 2시간) · 3개월, 모듈 3개 총 24회 · 강사 세미콘랩 (증착 공정개발)'
        return ' · '.join(x for x in ((d.get('요일', '') + ' ' + d.get('시간', '')).strip(), d.get('기간', ''), ('강사 ' + d['강사']) if d.get('강사') else '') if x)

    def teacher(d): return d.get('강사', '').split(' (')[0]
    line = {
        'id': 'semi', 'name': '반도체 엔지니어 프로젝트 과정', 'tab': '반도체 엔지니어',
        'color': '#475569', 'ink': '#334155', 'group': 'extra',
        'ref': {'url': '/ref/semiconductor.html', 'title': '반도체 엔지니어 프로젝트 과정 안내',
                'sub': '평일반·주말반 소개, 강사, 회차별 자료, 취업 사례'},
        'rows': [
            {'name': f"평일반 · {teacher(a)}", 't': 'g', 'src': ['semi|wd'], 'desc': desc(a), 'sub': '화·목 저녁 · 24회', 'note': note, 'imgMax': 40},
            {'name': f"주말반 · {teacher(b)}", 't': 'g', 'src': ['semi|we'], 'desc': desc(b), 'sub': '격주 토요일 · 6회', 'note': note, 'imgMax': 40},
        ],
    }
    records = {
        'semi|wd': {'title': '평일반', 'items': wd_items, 'imgs': wd_imgs},
        'semi|we': {'title': '주말반', 'items': we_items, 'imgs': we_imgs},
    }
    json.dump({'from': os.path.basename(src), 'line': line, 'records': records},
              open(os.path.join(OUT, 'semi.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    shutil.copyfile(src, REF)
    print('원본', os.path.basename(src))
    print('평일반', sum(x.startswith('## ') for x in wd_items), '주차, 이미지', len(wd_imgs))
    print('주말반', sum(x.startswith('## ') for x in we_items), '회차, 이미지', len(we_imgs))


if __name__ == '__main__':
    main()
