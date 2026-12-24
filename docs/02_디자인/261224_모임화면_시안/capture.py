# 시안 캡처: python capture.py [보드 id ...]  (설치된 크롬을 보이지 않게 켰다가 끈다)
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
names = {'b01':'01_지금과_가_비교','b02':'02_세안_첫화면','b03':'03_가_이번여행먼저','b04':'04_나_모임앨범','b05':'05_다_사람먼저','b06':'06_가_노을_밤','b07':'07_가_펼침','b08':'08_가_사진없음_멤버','b09':'09_새여행_새모임_1-2','b10':'10_새여행_새모임_3-4','b11':'11_로고'}
want = sys.argv[1:] or list(names)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    pg = b.new_page(viewport={'width': 1600, 'height': 1200}, device_scale_factor=2)
    bad = []
    pg.on('requestfailed', lambda r: bad.append(r.url))
    pg.goto((here / 'index.html').as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_load_state('networkidle')
    for k in want:
        pg.locator('#' + k).screenshot(path=str(here / 'png' / (names[k] + '.png')))
    print('실패한 파일', bad)
    print(pg.evaluate('''()=>[...document.querySelectorAll('.ph')].map((e,i)=>{const s=e.querySelector('.rp .sc')||e.querySelector('.sc');const w=e.clientWidth;const o=[...e.querySelectorAll('.t,.s,.b,.m,.sm,.won,.gb')].filter(x=>x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).display!='inline').map(x=>x.textContent.slice(0,20));return [e.closest('.board').id,i,s.scrollHeight,o]})'''))
    b.close()
