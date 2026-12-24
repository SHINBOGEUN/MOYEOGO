# 시안 캡처: python capture.py [b1 ...]  (크롬을 보이지 않게 켰다가 끈다)
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
names = {'b1':'01_D-day_오른쪽끝','b2':'02_모임탭_가나','b3':'03_여행탭_가나','b4':'04_친구탭_가나','b5':'05_아무것도없을때','b6':'06_여행상세_지출추가','b7':'07_날짜장소_상태별','b8':'08_추천안_노을밤펼침'}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    try:
        pg = b.new_page(viewport={'width': 1600, 'height': 1200}, device_scale_factor=1.5)
        bad = []; pg.on('requestfailed', lambda r: bad.append(r.url)); pg.on('pageerror', lambda e: print('오류', e))
        pg.goto((here / 'index.html').as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_load_state('networkidle')
        for k in sys.argv[1:] or names:
            pg.locator('#' + k).screenshot(path=str(here / 'png' / (names[k] + '.png')))
        print('실패한 파일', bad)
        print('넘침', pg.evaluate('''()=>[...document.querySelectorAll('.ph,.panel')].flatMap(p=>{const r=p.getBoundingClientRect();return [...p.querySelectorAll('.t,.s,.b,.m,.sm,.where,.when,.won,.gb,.cb,.dd,.n')].filter(x=>{const q=x.getBoundingClientRect();return q.right>r.right-6||q.left<r.left+6}).map(x=>p.closest('.board').id+x.textContent.slice(0,20))})'''))
    finally:
        b.close()
