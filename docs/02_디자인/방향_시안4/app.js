'use strict';
/* ── 여행 내용 (모두 가상) ── */
const ALL = ['민지', '도윤', '서아', '준호', '하린'], ME = '서아';
const DAYS = [
  { t: '첫째 날', d: '10월 16일 금요일', e: [
    { p: 'train', c: '아침 7시 기차. 서아는 출발하자마자 잤다.', x: { n: 'KTX 왕복', a: 472000, by: '민지', w: ALL } },
    { p: 'alley', c: '숙소 찾다 길을 잘못 들었는데, 여기가 제일 좋았다.', x: { n: '숙소 2박', a: 360000, by: '서아', w: ALL } },
    { p: 'oyster', c: '굴은 준호가 거의 다 먹었다.', x: { n: '굴 한 접시', a: 45000, by: '도윤', w: ALL } },
    { p: 'pinksea', c: '해 지기 전에 닿으려고 뛰었다.' },
    { p: 'bridge', c: '돌산대교. 달이 먼저 와 있었다.', x: { n: '낭만포차 저녁', a: 128000, by: '준호', w: ALL } }] },
  { t: '둘째 날', d: '10월 17일 토요일', e: [
    { p: 'pine', c: '아침엔 안개 때문에 바다가 없었다.' },
    { p: 'cafe', c: '안개 걷힐 때까지 커피.', x: { n: '커피 다섯 잔', a: 27500, by: '하린', w: ALL } },
    { p: 'octopus', c: '시장 문어. 하린은 끝까지 안 먹었다.', x: { n: '시장 문어', a: 62000, by: '도윤', w: ['민지', '도윤', '서아', '준호'] } },
    { p: 'grill', c: '가지가 고기보다 맛있다는 도윤.', x: { n: '저녁 장보기', a: 86000, by: '서아', w: ALL } },
    { p: 'spark2', c: '남은 불꽃은 셋이서.', x: { n: '손불꽃', a: 11100, by: '하린', w: ['서아', '준호', '하린'] } }] },
  { t: '셋째 날', d: '10월 18일 일요일', e: [
    { p: 'calm', c: '마지막 날은 다들 말이 없었다.' },
    { x: { n: '렌터카와 기름값', a: 110000, by: '준호', w: ALL } }] }];
const POS = { train: '78% 50%', alley: '50% 60%', oyster: '55% 60%', bridge: '62% 50%', pine: '86% 60%', cafe: '62% 50%', octopus: '45% 60%', grill: '50% 45%', spark2: '50% 60%', calm: '70% 60%', pinksea: '50% 50%', sbeach: '50% 60%', aerial: '30% 40%', feet: '50% 80%', pale: '50% 78%', smount: '50% 60%' };

/* ── 계산 ── */
const won = n => n.toLocaleString('ko-KR') + '원';
const jong = s => (s.charCodeAt(s.length - 1) - 0xac00) % 28 > 0;
const iga = s => s + (jong(s) ? '이' : '가');
const COUNT = ['', '한', '두', '세', '네', '다섯'];
const SEO = ['', '혼자', '둘이서', '셋이서', '넷이서', '다섯이서'];
const together = w => { const out = ALL.filter(n => !w.includes(n)); return w.length === 1 ? `${w[0]} 혼자 몫` : !out.length ? '다섯이서 함께' : out.length === 1 ? `${out[0]} 빼고 ${SEO[w.length]}` : `${w.join(', ')} ${SEO[w.length]}`; };
const spend = () => DAYS.flatMap(d => d.e).filter(e => e.x).map(e => e.x);
const total = () => spend().reduce((s, x) => s + x.a, 0);
function shares(a, w) { const q = Math.floor(a / w.length), r = a - q * w.length; return w.map((_, i) => q + (i < r ? 1 : 0)); }
function balance() {
  const b = Object.fromEntries(ALL.map(n => [n, { paid: 0, used: 0 }]));
  for (const x of spend()) { b[x.by].paid += x.a; shares(x.a, x.w).forEach((v, i) => b[x.w[i]].used += v); }
  return b;
}
/* 합이 0이 되는 묶음을 가장 많이 만들면 송금 횟수(사람 수 - 묶음 수)가 최소가 된다 */
function settle() {
  const b = balance(), P = ALL.filter(n => b[n].paid !== b[n].used), v = P.map(n => b[n].paid - b[n].used), N = 1 << P.length;
  const sum = m => v.reduce((s, x, i) => s + (m >> i & 1 ? x : 0), 0), best = Array(N).fill(0), cut = Array(N).fill(0);
  for (let m = 1; m < N; m++) for (let s = m; s; s = (s - 1) & m)
    if (sum(s) === 0 && best[m ^ s] + 1 > best[m]) { best[m] = best[m ^ s] + 1; cut[m] = s; }
  const out = [];
  for (let m = N - 1; m; m ^= cut[m]) {
    const g = P.map((n, i) => ({ n, v: v[i] })).filter((_, i) => cut[m] >> i & 1);
    for (;;) {
      const from = g.reduce((a, c) => c.v < a.v ? c : a), to = g.reduce((a, c) => c.v > a.v ? c : a);
      if (!to.v) break;
      const a = Math.min(-from.v, to.v); out.push({ from: from.n, to: to.n, a }); from.v += a; to.v -= a;
    }
  }
  const mine = t => t.to === ME || t.from === ME;
  return out.sort((a, c) => mine(c) - mine(a) || c.a - a.a);
}

/* ── 조각 ── */
const I = {
  back: '<path d="M15 5l-7 7 7 7"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', del: '<path d="M9 6h11v12H9l-5-6zM12.500 10l4 4M16.500 10l-4 4"/>',
  g: '<circle cx="9" cy="9" r="3.200"/><path d="M3.500 19c.5-3.500 2.500-5 5.500-5s5 1.500 5.500 5M16 6.200a3 3 0 010 5.600M17.500 14.500c1.800.6 2.700 2 3 4.500"/>',
  t: '<path d="M4 7h16v12H4zM9 7V4.500h6V7"/>', h: '<path d="M4 11l8-7 8 7v9h-5.500v-5h-5v5H4z"/>', m: '<path d="M9 5L4 7v12l5-2 6 2 5-2V5l-5 2zM9 5v12M15 7v12" fill="none"/>',
  f: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 20c.6-4 3-6 7-6s6.400 2 7 6"/>' };
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const ib = (k, l, a = '') => `<button class="ib" aria-label="${l}" ${a}>${svg(k)}</button>`;
let V = 'D', dir = 'd', HOME = 'own';
/* B 낮과 B 노을은 B 밤의 틀을 그대로 쓰고 사진만 바꾼다 */
const SWAP = { D: { calm: 'pale', aerial: 'feet' }, E: { aerial: 'feet' } }, HERO = { B: 'b/bridge_t', D: 'd/aerial_t', E: 'e/pastel_t' }, HPOS = { bridge_t: '62% 50%', aerial_t: '50% 42%', pastel_t: '50% 40%' };
const hero = () => { const f = HOME === 'same' ? HERO.B : HERO[V]; return `<img src="photos/${f}.jpg" alt="" style="object-position:${HPOS[f.slice(2)]}">`; };
const swap = p => (SWAP[V] || {})[p] || p;
const cls = v => v === 'D' || v === 'E' ? 'B ' + v : v;
const img = (q, alt = '', p = swap(q)) => `<img src="photos/${dir}/${p}.jpg" alt="${alt}" style="object-position:${POS[p] || '50% 50%'}">`;
const ph = (p, i) => i === undefined ? `<span class="ph">${img(p)}</span>` : `<button class="ph" data-see="${i}" aria-label="사진 크게 보기">${img(p)}</button>`;
const nav = () => `<nav class="nav" aria-label="메뉴">${[['g', '모임'], ['t', '여행'], ['h', '홈'], ['m', '지도'], ['f', '친구']].map(([k, l]) =>
  `<button ${l === '홈' ? 'aria-current="page"' : ''} ${l === '지도' ? 'data-say="지도는 준비하고 있어요"' : l === '여행' ? 'data-go="trip"' : l === '홈' ? 'data-go="home"' : `data-say="${l} 화면은 시안에 없어요"`}>${svg(k)}${l}</button>`).join('')}</nav>`;
const head = (brand, back = 'home') => `<header class="top">${brand ? '<span class="brand">모여Go</span>' + ib('plus', '새 여행 만들기', 'data-say="새 여행 만들기는 시안에 없어요"') : ib('back', '뒤로', `data-go="${back}"`) + ib('more', '더 보기', 'data-menu')}</header>${brand ? '' : `<div class="menu" hidden><button data-say="이름과 날짜 바꾸기는 시안에 없어요">이름과 날짜 바꾸기</button><button data-say="시안에서는 지우지 않아요">삭제</button></div>`}`;
const headx = t => `<header class="top">${ib('x', '닫기', 'data-go="trip"')}<span style="font-size:16px">${t}</span><span class="ib"></span></header>`;
const flat = () => DAYS.flatMap(d => d.e);
const why = () => { const b = balance(); return `<details class="why"><summary>왜 이 금액인가요?</summary><table><tr><th>이름</th><th>낸 돈</th><th>쓴 돈</th><th>차이</th></tr>${ALL.map(n => { const d = b[n].paid - b[n].used; return `<tr><td>${n}</td><td class="num">${b[n].paid.toLocaleString()}</td><td class="num">${b[n].used.toLocaleString()}</td><td class="num">${d > 0 ? '+' : ''}${d.toLocaleString()}</td></tr>`; }).join('')}</table></details>`; };
const pick = () => `<div class="pick"><p>낸 사람</p><div>${ALL.map(n => `<button data-by="${n}" aria-pressed="${n === F.by}">${n}</button>`).join('')}</div></div><div class="pick"><p>함께한 사람</p><div>${ALL.map(n => `<button data-w="${n}" aria-pressed="${F.w.includes(n)}">${n}</button>`).join('')}</div></div>`;
const each = () => { const w = ALL.filter(n => F.w.includes(n)); if (!w.length) return '함께한 사람을 골라 주세요.'; if (!F.a) return '금액을 적으면 한 사람 몫이 나와요.'; const s = shares(F.a, w); return s[0] === s[s.length - 1] ? `한 사람에 ${won(s[0])}` : `한 사람에 ${won(s[s.length - 1])}, ${COUNT[s.filter(v => v === s[0]).length]} 명은 1원 더`; };
const F = { n: '역 앞 커피', a: 22500, by: ME, w: [...ALL], p: 'cheers' };
const ASK = { on: false };
const mySum = T => { const inn = T.filter(t => t.to === ME).reduce((s, t) => s + t.a, 0), out = T.filter(t => t.from === ME).reduce((s, t) => s + t.a, 0); return inn >= out ? [`${ME}가 받을 돈`, inn, `${COUNT[T.filter(t => t.to === ME).length] || '0'} 명에게 송금 요청`] : [`${ME}가 보낼 돈`, out, '송금했다고 알리기']; };
const askBtn = T => `<button class="long" data-ask ${ASK.on ? 'disabled' : ''}>${ASK.on ? '송금 요청을 보냈어요' : mySum(T)[2]}</button>`;
const PHOTOS = 48;

/* ── 화면 ── */
const S = {
  A: {
    home: () => `<div class="scroll">${head(1)}
      <button class="hero ph" data-go="trip" aria-label="여수 여행 열기">${img('pine_t')}</button>
      <div class="hometext"><h1>여수, 셋째 날</h1><p>사진 ${PHOTOS}장이 모였고<br>다섯이서 <span class="num">${won(total())}</span>을 썼어요.</p>
      <button class="long" data-go="add">지출 추가</button><div class="acts"><button class="sm" data-go="settle">정산</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진 넣기</button><button class="sm" data-say="내기 게임은 시안에 없어요">커피 내기</button></div></div>
      <section class="past"><h2>지난 여행</h2>
      <button class="p1" data-say="부산 여행은 시안에 없어요">${ph('feet')}<p>부산, 발만 담근 날</p><p class="sub">2026년 8월, 사진 112장</p></button>
      <button class="p2" data-say="속초 여행은 시안에 없어요">${ph('sbeach')}<p>속초, 바람이 셌다</p><p class="sub">2025년 11월, 사진 63장</p></button>
      <h2 style="padding-top:76px">다음 여행</h2><button class="p3" data-go="empty"><div class="sky"></div><p>강릉, 40일 뒤</p><p class="sub">2026년 11월 27일부터 29일까지</p></button></section></div>
      <div class="foot">${nav()}</div>`,
    trip: () => { const L = { train: 'rb', alley: 'lt', oyster: 'rs', pinksea: 'full', bridge: 'rb', pine: 'full', cafe: 'lt', octopus: 'rs', grill: 'full', spark2: 'lt', calm: 'full', cheers: 'rb' };
      return `<div class="scroll">${head()}<div class="triphead"><h1>여수</h1><p>2026년 10월 16일부터 18일까지.<br>민지, 도윤, 서아, 준호, 하린.<br>모두 <span class="num">${won(total())}</span>.</p></div>
      ${DAYS.map((d, k) => `<section class="day" ${k ? '' : 'style="padding-top:44px"'}><div class="daytitle"><h2>${d.t}</h2><span class="sub">${d.d}</span></div>${d.e.map(e => `<article class="e ${e.p ? L[e.p] : 'only'}">${e.p ? ph(e.p, flat().indexOf(e)) : ''}<div class="t">${e.c ? `<p class="c">${e.c}</p>` : ''}${e.x ? `<p class="m"><b>${e.x.n} <span class="num">${won(e.x.a)}</span></b><br>${iga(e.x.by)} 냈고 ${together(e.x.w)}</p>` : ''}</div></article>`).join('')}</section>`).join('')}<div class="pad"></div></div>
      <div class="foot act"><button class="sm" data-go="settle">정산</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진</button><button class="long" data-go="add">지출 추가</button></div>`; },
    add: () => `<div class="scroll">${headx('')}<div class="sent"><input data-n value="${F.n}" placeholder="무엇에 썼나요" aria-label="무엇에 썼나요" style="width:9.4em"><br><input data-a inputmode="numeric" value="${F.a ? F.a.toLocaleString() : ''}" placeholder="얼마" aria-label="금액" style="width:4em"> 원을 썼다.</div>
      ${pick()}<p class="each" data-each>${each()}</p>
      <div class="attach">${ph(F.p)}<p>이 사진 아래에<br>적혀요.<br><button class="sm" data-say="사진 고르기는 시안에 없어요">사진 바꾸기</button></p></div></div>
      <div class="foot act"><button class="long" data-save>지출 추가</button></div>`,
    settle: () => { const T = settle(), m = mySum(T); return `<div class="scroll">${head(0, 'trip')}<div class="setl"><div class="row1"><div><p style="font-size:17px">${m[0]}</p><p class="big num">${won(m[1])}</p></div>${ph('calm')}</div>
      <ul>${T.map(t => `<li class="${t.to === ME || t.from === ME ? '' : 'no'}"><span>${iga(t.from)} ${t.to}에게</span><span class="num">${won(t.a)}</span></li>`).join('')}</ul>
      <p class="note">여수에서 쓴 ${won(total())}, ${COUNT[T.length]} 번만 보내면 모두 끝나요.</p>${why()}</div></div><div class="foot act">${askBtn(T)}</div>`; },
    empty: () => `<div class="scroll empty">${head()}<div class="sky"></div><div class="hometext"><h1>강릉, 40일 뒤</h1><p>11월 27일 금요일부터 2박 3일.<br>첫날 해는 17시 9분에 져요.</p><p class="sub" style="font-size:15px">첫 사진이 들어오면 이 하늘 자리에 걸려요.</p></div></div>
      <div class="foot act"><button class="sm" data-say="초대 화면은 시안에 없어요">친구 초대</button><button class="long" data-go="add">지출 추가</button></div>`
  },
  B: {
    home: () => `<div class="scroll"><div class="over${V !== 'B' && HOME === 'same' ? ' lit' : ''}">${head(1)}</div><button class="homep" data-go="trip" aria-label="여수 여행 열기"><span class="ph">${V === 'B' ? img('bridge_t') : hero()}</span></button>
      <div class="sub1"><h1>여수, 마지막 날</h1><p>사진 ${PHOTOS}장, <span class="num">${won(total())}</span></p><button class="long" data-go="add">지출 추가</button>
      <div class="acts"><button class="sm" data-go="settle">정산</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진 넣기</button><button class="sm" data-say="내기 게임은 시안에 없어요">커피 내기</button></div></div>
      <section class="past"><h2>지난 여행</h2><button data-say="부산 여행은 시안에 없어요">${ph('aerial')}<p>부산</p><p class="sub">2026년 8월</p></button><button data-say="속초 여행은 시안에 없어요">${ph('seorak')}<p>속초</p><p class="sub">2025년 11월</p></button>
      <h2 style="padding-top:34px">다음 여행</h2><button data-go="empty"><div class="sky"></div><p>강릉까지 40일</p><p class="sub">2026년 11월 27일</p></button></section></div><div class="foot">${nav()}</div>`,
    trip: () => { return `<div class="scroll">${head()}<div class="triphead"><h1>여수</h1><p>민지 도윤 서아 준호 하린<br><span class="num">${won(total())}</span></p></div>
      ${DAYS.map((d, k) => `<section class="day" ${k ? '' : 'style="padding-top:44px"'}><div class="daytitle"><h2>${d.t}</h2><span class="sub">${d.d}</span></div>${d.e.map(e => `<article class="e ${e.p === 'alley' || e.p === 'spark2' ? 'v' : ''}">${e.p ? ph(e.p, flat().indexOf(e)) : ''}<div class="t">${e.c ? `<p class="c">${e.c}</p>` : ''}${e.x ? `<p class="m"><b>${e.x.n} <span class="num">${won(e.x.a)}</span></b><br>${iga(e.x.by)} 냄, ${together(e.x.w)}</p>` : ''}</div></article>`).join('')}</section>`).join('')}<div class="pad"></div></div>
      <div class="foot act"><button class="sm" data-go="settle">정산</button><button class="long" data-go="add">지출 추가</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진</button></div>`; },
    add: () => `<div class="key">${headx('')}<input class="what" data-n value="${F.n}" placeholder="무엇에 썼나요" aria-label="무엇에 썼나요"><div class="amt"><b class="num" data-amt>${won(F.a)}</b><p data-each>${each()}</p></div>${pick()}
      <div class="pad9">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '00', 0].map(k => `<button data-k="${k}">${k}</button>`).join('')}<button data-k="x" aria-label="한 자 지우기">${svg('del')}</button></div><div class="end"><button class="long" data-save>지출 추가</button></div></div>`,
    settle: () => { const T = settle(), m = mySum(T); return `<div class="scroll cred">${head(0, 'trip')}${ph('calm')}<div class="sum"><p class="sub">${m[0]}</p><p class="big num">${won(m[1])}</p></div>
      <ul class="roll">${T.map(t => `<li class="${t.to === ME || t.from === ME ? 'me' : ''}"><span>${iga(t.from)} ${t.to}에게</span><span class="num">${won(t.a)}</span></li>`).join('')}</ul>
      <p class="note">${COUNT[T.length]} 번만 보내면<br>여수에서 쓴 ${won(total())}이 모두 정리돼요.</p>${why()}</div><div class="foot act" style="display:block;padding:12px 24px 24px">${askBtn(T)}</div>`; },
    empty: () => `<div class="scroll empty"><div class="over">${head()}</div><div class="sky"></div><div class="sub1"><h1>강릉까지 40일</h1><p>11월 27일 금요일, 2박 3일<br>첫날 해는 17시 9분에 져요</p><p style="margin-top:14px">첫 사진이 들어오면 이 하늘 자리에 걸려요</p></div></div>
      <div class="foot act"><button class="sm" data-say="초대 화면은 시안에 없어요">초대</button><button class="long" data-go="add">지출 추가</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진</button></div>`
  },
  C: {
    home: () => `<div class="pager" tabindex="0" aria-label="여행 넘기기">
      <section class="slide ink"><div class="over">${head(1)}</div>${img('pinksea_t')}<div class="in"><h1>여수</h1><p>셋째 날, 다섯이서 <span class="num">${won(total())}</span></p><div class="do"><button class="long" data-go="add">지출 추가</button><button class="sm" data-go="settle">정산</button><button class="sm" data-go="trip">사진 ${PHOTOS}</button></div></div></section>
      <section class="slide"><div class="over">${head(1)}</div>${img('feet_t')}<div class="in"><h1>부산</h1><p>2026년 8월, 정산까지 끝난 여행</p><div class="do"><button class="long" data-say="부산 여행은 시안에 없어요">사진 112장 보기</button></div></div></section>
      <section class="slide"><div class="over">${head(1)}</div><div class="sky"></div><div class="in"><h1>강릉</h1><p>40일 뒤, 11월 27일 금요일</p><div class="do"><button class="long" data-go="empty">여행 준비하기</button></div></div></section></div>${nav()}`,
    trip: () => { const f = flat(), n = k => f.findIndex(e => e.p === k); let extra = f.map((e, i) => [e, i]).filter(([e]) => e.new);
      const c = (k, s = '') => { const e = f[n(k)]; return `<button class="${s}${e.x || e.c ? '' : ' plain'}" data-see="${n(k)}" aria-label="사진 크게 보기">${img(k)}${s ? `<span class="t">${e.c ? `<b>${e.c}</b>` : ''}${e.x ? `<span>${e.x.n} <span class="num">${won(e.x.a)}</span>, ${e.x.by}</span>` : ''}</span>` : e.x ? `<span class="t"><b>${e.x.n}</b><span><span class="num">${won(e.x.a)}</span>, ${e.x.by}</span></span>` : ''}</button>`; };
      const day = k => `<p class="dayt">${DAYS[k].t}<span>${DAYS[k].d}</span></p>`;
      return `<div class="scroll"><div class="over ink">${head()}</div><div class="cover">${img('pinksea_t')}<div class="in"><h1>여수</h1><p>10월 16일부터 18일까지, 다섯이서<br><span class="num">${won(total())}</span></p></div></div>
      <div class="seg"><button data-tab="p" aria-pressed="${TAB === 'p'}">사진</button><button data-tab="m" aria-pressed="${TAB === 'm'}">쓴 돈</button></div>
      ${TAB === 'p' ? `<div class="g">${day(0)}${c('train')}${c('alley')}${c('oyster', 'h')}${c('bridge', 'w')}${day(1)}${c('pine', 'h')}${c('cafe')}${c('octopus')}${c('grill', 'h')}${c('spark2', 'w')}${day(2)}${c('calm', 'h')}${extra.map(([e]) => c(e.p, 'h')).join('')}</div><ul class="list">${f.filter(e => !e.p).map(e => `<li><div>${e.x.n}<span>${iga(e.x.by)} 냄, ${together(e.x.w)}</span></div><b class="num">${won(e.x.a)}</b></li>`).join('')}</ul>`
        : `<ul class="list">${f.map((e, i) => e.x ? `<li>${e.p ? ph(e.p, i) : '<span class="ph"></span>'}<div>${e.x.n}<span>${iga(e.x.by)} 냄, ${together(e.x.w)}</span></div><b class="num">${won(e.x.a)}</b></li>` : '').join('')}</ul>`}<div class="pad"></div></div>
      <div class="foot act"><button class="long" data-go="add">지출 추가</button><button class="sm" data-go="settle">정산</button><button class="sm" data-say="사진 고르기는 시안에 없어요">사진 넣기</button></div>`; },
    add: () => `<div class="scroll"><div class="over">${headx('')}</div><div class="shot">${img(F.p)}<div class="strip">${['cheers', 'calm', 'spark2', 'grill', 'octopus', 'cafe', 'pine'].map(p => `<button data-p="${p}" aria-pressed="${p === F.p}" aria-label="이 사진에 붙이기">${img(p)}</button>`).join('')}</div></div>
      <div class="sheet"><input class="what" data-n value="${F.n}" placeholder="무엇에 썼나요" aria-label="무엇에 썼나요"><label class="won"><input data-a data-fit inputmode="numeric" value="${F.a ? F.a.toLocaleString() : ''}" placeholder="0" aria-label="금액"><small>원</small></label><p class="each" data-each>${each()}</p>${pick()}</div></div><div class="foot act wh"><button class="long" data-save>지출 추가</button></div>`,
    settle: () => { const T = settle(), m = mySum(T); return `<div class="scroll sea"><div class="over ink">${head(0, 'trip')}</div><div class="top0">${img('pinksea')}</div><div class="body"><p>${m[0]}</p><p class="big num">${won(m[1])}</p>
      <ul>${T.map(t => `<li class="${t.to === ME || t.from === ME ? '' : 'no'}"><span>${iga(t.from)} ${t.to}에게</span><b class="num">${won(t.a)}</b></li>`).join('')}</ul><p class="note">여수에서 쓴 ${won(total())}, ${COUNT[T.length]} 번만 보내면 모두 끝나요.</p>${why()}</div></div><div class="foot act">${askBtn(T)}</div>`; },
    empty: () => `<div class="over">${head()}</div><div class="slide" style="height:100%"><div class="sky"></div><div class="in" style="bottom:112px"><h1>강릉</h1><p>40일 뒤, 11월 27일 금요일부터 2박 3일<br>첫날 해는 17시 9분에 져요.</p><p style="font-weight:400;font-size:15px">첫 사진이 들어오면 화면을 가득 채워요.</p></div></div>
      <div class="foot act" style="background:none"><button class="long" data-go="add">지출 추가</button><button class="sm" data-say="초대 화면은 시안에 없어요">친구 초대</button></div>`
  }
};
S.D = S.E = S.B;
let TAB = 'p';
const LEAD = {
  A: '흰 여백에 사진을 비켜 걸고, 쓴 돈은 사진 아래 일기 한 줄로 남깁니다. 지출도 문장을 채우듯 적습니다.',
  B: '넓게 자른 사진이 영화 장면처럼 이어지고, 그날의 한마디와 쓴 돈이 자막처럼 가운데 놓입니다.',
  D: 'B 밤과 같은 배치를 맑은 낮으로 옮겼습니다. 바탕은 옅은 하늘색, 등불색 버튼은 햇빛색이 되고 글자는 한 단계 굵습니다.',
  E: '해가 막 넘어간 때입니다. 위에는 금빛이 남고 아래는 푸른 어스름이 깔립니다. 버튼은 마지막 햇빛의 호박색입니다.',
  X: '같은 홈을 밤, 낮, 노을로 나란히 놓았습니다. 홈 사진을 같은 것으로 바꾸면 색과 글자의 차이만 볼 수 있습니다.',
  C: '사진 한 장이 화면을 다 씁니다. 바탕색은 그 여행의 사진에서 뽑아서 여행마다 앱의 색이 달라집니다.' };
const NAMES = { home: '홈', trip: '여행 상세', add: '지출 입력', settle: '정산 결과', empty: '사진이 아직 없는 여행' };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const mobile = () => matchMedia('(max-width:700px)').matches;
let cur = 'home';

function draw(k) {
  const el = $(`[data-s="${k}"]`), sc = $('.scroll', el), y = sc ? sc.scrollTop : 0;
  el.innerHTML = S[V][k]() + '<div class="view" role="dialog" aria-label="사진"></div><div class="toast" role="status"></div>';
  if ($('.scroll', el)) $('.scroll', el).scrollTop = y;
  $$('[data-fit]', el).forEach(fit);
}
const cv = document.createElement('canvas').getContext('2d');
const fit = i => { const s = getComputedStyle(i); cv.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; const t = i.value || '0'; i.style.width = cv.measureText(t).width + (parseFloat(s.letterSpacing) || 0) * t.length + 6 + 'px'; };
document.fonts.ready.then(() => $$('[data-fit]').forEach(fit));
function build(v) {
  V = v; dir = v.toLowerCase();
  document.body.classList.toggle('pair', v === 'X');
  document.body.classList.toggle('light', 'DEX'.includes(v));
  if (v === 'X') {
    $('#stage').innerHTML = [['B', 'B 밤'], ['D', 'B 낮'], ['E', 'B 노을']].map(([k, n]) => { V = k; dir = k.toLowerCase(); return `<div class="cell on"><p>${n}</p><div class="phone ${cls(k)}" data-in="${k}">${S.B.home()}<div class="toast" role="status"></div></div></div>`; }).join('');
    V = 'X'; dir = 'd';
  } else {
    $('#stage').innerHTML = Object.keys(NAMES).map(k => `<div class="cell ${k === cur ? 'on' : ''}" data-c="${k}"><p>${NAMES[k]}</p><div class="phone ${cls(v)}" data-s="${k}"></div></div>`).join('');
    Object.keys(NAMES).forEach(draw);
  }
  $('#lead').textContent = LEAD[v];
  $$('.bar [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  $('#swap').hidden = !'DEX'.includes(v);
  $('[data-h="own"]').textContent = v === 'E' ? '노을 사진' : v === 'X' ? '각자 어울리는 사진' : '낮 사진';
  $$('[data-h]').forEach(b => b.setAttribute('aria-pressed', b.dataset.h === HOME));
  etc(false); tone();
}
function etc(on) { document.body.classList.toggle('open', on); $('[data-etc]').setAttribute('aria-expanded', on); }
function go(k) {
  cur = k; $$('.cell').forEach(c => c.classList.toggle('on', c.dataset.c === k));
  if (!mobile()) { const p = $(`[data-s="${k}"]`); p.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); p.classList.add('ping'); setTimeout(() => p.classList.remove('ping'), 700); }
}
function say(root, t) { const e = $('.toast', root); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1800); }
function sync(root) { const e = $('[data-each]', root); if (e) e.textContent = each(); const a = $('[data-amt]', root); if (a) a.textContent = won(F.a); }

function tone() {
  const T = [['sbeach', '속초 해변'], ['sbalcony', '숙소 베란다'], ['smount', '숙소에서 본 산']];
  $('#tone').innerHTML = `<h2>평소 찍은 사진도 한 여행처럼 보이게</h2><p>아래 세 장은 속초를 여행한 사람이 찍은 스냅 사진입니다. 가운데 선을 옮겨 보세요. 사진을 넣으면 앱이 여행마다 같은 톤을 입히고, 원본은 그대로 둡니다. 지금은 ${{ A: 'A 여백', B: 'B 밤', C: 'C 가득', E: 'B 노을' }[V] || 'B 낮'}의 톤입니다.</p>
  <div class="cmp">${T.map(([p, n]) => `<figure><img src="photos/0/${p}.jpg" alt="${n}, 원본"><img class="aft" src="photos/${dir}/${p}.jpg" alt="${n}, 보정한 사진"><i></i><span>원본</span><span>보정</span><input type="range" min="0" max="100" value="50" aria-label="${n} 원본과 보정 비교"></figure>`).join('')}</div>
  <div class="steps"><p>색을 맞춥니다. 진한 파랑과 형광색을 누르고, 어두운 곳은 살짝 띄우고, 밝기는 여행 평균 쪽으로 절반만 옮깁니다.</p><p>비율을 줄입니다. 안마다 정한 몇 가지 비율로만 잘라서, 제각각인 사진도 나란히 두면 가지런합니다.</p><p>고운 입자를 얹습니다. 휴대폰 사진 특유의 매끈함을 줄이고 흔들린 사진의 흠을 덜 보이게 합니다.</p></div>
  <p class="credit">사진: 속초 스냅 사진을 뺀 나머지는 Unsplash 작가들의 CC0 공개 사진이고 실제 촬영지는 이야기와 다를 수 있습니다. 속초 스냅 사진은 Sharon Hahn Darlin(Flickr, CC BY 2.0, 색을 보정하고 잘랐습니다). 자세한 출처는 설명.md에 있습니다. 이름, 여행, 금액은 모두 가상입니다.</p>`;
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) { $$('.menu').forEach(m => m.hidden = true); if (!ev.target.closest('.swap')) etc(false); return; }
  const root = b.closest('.phone'), d = b.dataset;
  if (!('menu' in d)) $$('.menu').forEach(m => m.hidden = true);
  if (d.v) { document.body.classList.remove('showtone'); $('[data-tone]').setAttribute('aria-pressed', false); if (d.v !== V) build(d.v); location.hash = V; return; }
  if ('tone' in d) { etc(false); if (mobile()) { const on = document.body.classList.toggle('showtone'); b.setAttribute('aria-pressed', on); } else $('#tone').scrollIntoView({ behavior: 'smooth' }); return; }
  if ('etc' in d) return etc(!document.body.classList.contains('open'));
  if (d.h) { HOME = d.h; if (V !== 'X' && mobile()) cur = 'home'; document.body.classList.remove('showtone'); return build(V); }
  if (d.go && root.dataset.in) { cur = d.go; build(root.dataset.in); location.hash = V; return; }
  if (d.go) return go(d.go);
  if (d.say) return say(root, d.say);
  if ('menu' in d) { const m = $('.menu', root); m.hidden = !m.hidden; return; }
  if (d.see) { const e = flat()[+d.see], v = $('.view', root); v.innerHTML = `${ib('x', '닫기', 'data-close')}<img src="photos/${dir}/${swap(e.p)}.jpg" alt=""><div><p style="font-size:18px">${e.c || ''}</p>${e.x ? `<p style="font-size:15px;opacity:.8">${e.x.n} ${won(e.x.a)}, ${iga(e.x.by)} 냄</p>` : ''}</div>`; v.firstChild.classList.add('x'); v.classList.add('on'); return; }
  if ('close' in d) return b.closest('.view').classList.remove('on');
  if (d.tab) { TAB = d.tab; draw('trip'); return; }
  if (d.by) { F.by = d.by; $$('[data-by]', root).forEach(x => x.setAttribute('aria-pressed', x.dataset.by === F.by)); return; }
  if (d.w) { F.w = F.w.includes(d.w) ? F.w.filter(n => n !== d.w) : [...F.w, d.w]; b.setAttribute('aria-pressed', F.w.includes(d.w)); return sync(root); }
  if (d.p) { F.p = d.p; draw('add'); return; }
  if (d.k) { let s = String(F.a || ''); s = d.k === 'x' ? s.slice(0, -1) : (s + d.k).slice(0, 8); F.a = +s; return sync(root); }
  if ('ask' in d) { ASK.on = true; draw('settle'); return say(root, '송금 요청을 보냈어요'); }
  if ('save' in d) {
    const w = ALL.filter(n => F.w.includes(n));
    if (!F.n.trim()) return say(root, '무엇에 썼는지 적어 주세요');
    if (!F.a) return say(root, '금액을 적어 주세요');
    if (!w.length) return say(root, '함께한 사람을 골라 주세요');
    const used = flat().some(e => e.p === F.p), e = { x: { n: F.n.trim().replace(/[<>&"]/g, ''), a: F.a, by: F.by, w } };
    if (!used) { e.p = F.p; e.new = true; }
    DAYS[2].e.push(e); ASK.on = false; F.n = ''; F.a = 0; F.w = [...ALL];
    Object.keys(NAMES).forEach(draw); go('trip'); return say($('[data-s="trip"]'), '지출을 추가했어요');
  }
});
document.addEventListener('input', ev => {
  const t = ev.target, root = t.closest('.phone');
  if (t.type === 'range') { t.parentElement.style.setProperty('--x', t.value + '%'); return; }
  if ('n' in t.dataset) F.n = t.value;
  if ('a' in t.dataset) { F.a = +t.value.replace(/\D/g, '').slice(0, 8); t.value = F.a ? F.a.toLocaleString() : ''; if ('fit' in t.dataset) fit(t); sync(root); }
});
const h = location.hash.slice(1).split('-'); if (NAMES[h[1]]) cur = h[1];
build(S[h[0]] ? h[0] : h[0] === 'X' && !mobile() ? 'X' : 'D');
