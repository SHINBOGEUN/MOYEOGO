# 시안 캡처: python capture.py [c1 ...]  (크롬을 보이지 않게 켰다가 끈다)
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
names = {'c1':'01_입구_3안_나란히','c2':'02_이름_비교','c3':'03_지금과_추천안','c4':'04_홈_입구','c5':'05_준비화면','c6':'06_추천안_밤_큰글자','c7':'07_추천안_펼침'}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    try:
        pg = b.new_page(viewport={'width': 1900, 'height': 1200}, device_scale_factor=1.5)
        bad = []; pg.on('requestfailed', lambda r: bad.append(r.url)); pg.on('pageerror', lambda e: print('오류', e))
        pg.goto((here / 'index.html').as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_load_state('networkidle')
        for k in sys.argv[1:] or names:
            pg.locator('#' + k).screenshot(path=str(here / 'png' / (names[k] + '.png')))
        print('실패한 파일', bad)
        print('글자 폭', pg.evaluate('''()=>{const w=x=>{const r=document.createRange();r.selectNodeContents(x);return Math.round(r.getBoundingClientRect().width)};return [...document.querySelectorAll('.gl')].map((x,i)=>x.dataset.n+' 버튼 '+w(x)+' 제목 '+w(document.querySelectorAll('.len')[i]))}'''))
        print('넘침', pg.evaluate('''()=>[...document.querySelectorAll('.ph,.gline,.lob>div,.gfour>div,.cell')].flatMap(p=>{const r=p.getBoundingClientRect();return [...p.querySelectorAll('.t,.s,.b,.sm,.where,.when,.gb,.cb,.pl span,.art>div,.long')].filter(x=>{const g=document.createRange();g.selectNodeContents(x);const q=g.getBoundingClientRect();return q.right>r.right-3||q.left<r.left+3}).map(x=>p.closest('.board').id+' '+p.className+' '+x.textContent.slice(0,18))})'''))
        print('준비 화면 내용 끝/시작 줄 위', pg.evaluate('''()=>[...document.querySelectorAll('.startbar')].map(s=>{const p=s.closest('.ph'),t=p.getBoundingClientRect().top;const a=[...p.querySelectorAll('.sc .ask,.sc .pl')].map(x=>x.getBoundingClientRect().bottom-t);return Math.round(Math.max(...a))+'/'+Math.round(s.getBoundingClientRect().top-t)})'''))
    finally:
        b.close()
