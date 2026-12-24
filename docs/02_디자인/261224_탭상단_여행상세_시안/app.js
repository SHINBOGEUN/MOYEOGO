// 시안. 앱 코드가 아니다. 기준일 2026-10-17(토). 1px = 1dp. 가상 인물·여행, 사진은 방향_시안4의 허용 목록만
const P='../방향_시안4/photos/d/';
const im=(n,h,st='')=>n?`<div class="im" style="background-image:url('${P}${n}.jpg');height:${h}px;${st}"></div>`:`<div class="im sky" style="height:${h}px;${st}"></div>`;
const I={back:'M15 5l-7 7 7 7',more:'M5.5 12h.01M12 12h.01M18.5 12h.01',bell:'M7 10a5 5 0 0 1 10 0v4l1.5 2.5h-13L7 14zM12 19.5h.01',plus:'M12 5v14M5 12h14',ref:'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5'};
const ic=n=>`<svg viewBox="0 0 24 24" style="${n=='more'?'stroke-width:3.4':''}"><path d="${I[n]}"/></svg>`;
const ib=n=>`<span class="ib">${ic(n)}</span>`;
const U=['서아','민준','하린','도윤','지우'],SAN=['서아','지호','수빈'],GO=['서아','예준','다은','시우'];
const av=(n,st='')=>`<span class="av" style="${st}">${n[0]}</span>`;
const faces=(ns,c='s24')=>`<div class="faces ${c}">${ns.map(n=>av(n)).join('')}</div>`;
const me=`<span class="ib">${av('서아','width:32px;height:32px;font-size:14px;color:var(--ink)')}</span>`;
const hdRoot=(cls='')=>`<div class="hd ${cls}"><div class="brand"><span class="mark"></span>모여Go</div><div class="r">${ib('bell')}${me}</div></div>`;
const hdIn=`<div class="hd">${ib('back')}<div class="r">${ib('more')}</div></div>`;
const cb=(l,st='')=>`<span class="cb" style="${st}">${l}</span>`;
const gb=(l,c='')=>`<span class="gb ${c}">${l}</span>`;
const nav=on=>`<div class="nav">${[['groups','모임'],['trips','여행'],['home','홈'],['map','지도'],['friends','친구']].map(([k,l])=>`<div class="${k==on?'on':k=='map'?'off':''}"><b style="--m:url(${NAV[k]})"></b>${l}</div>`).join('')}</div>`;
function phone({th='day',body='',hd=hdRoot(),tab='groups',y=0,cls='',photo=0,bar,over='',pad}){
 return `<div class="ph ${th} ${cls}"><div class="sc" style="padding-top:${pad??(photo?0:94)}px;transform:translateY(${-y}px)">${body}<div style="height:200px"></div></div>${y?'<div class="band"></div>':''}${photo?'<div class="shade"></div>':''}<div class="stat ${photo?'onph':''}"><span>2:40</span><i></i></div>${hd}${bar??nav(tab)}${over}<div class="home-ind"></div></div>`}
const fig=(c,h)=>`<figure><figcaption>${c}</figcaption>${h}</figure>`;
const long=(l,st='')=>`<div class="px" style="${st}"><div class="long">${l}</div></div>`;
const nm=(n,d,c='t',s='')=>`<div class="nm"><div class="${c}">${n}</div>${d?`<span class="dd ${s}">${d}</span>`:''}</div>`;
const T=[
 {n:'북한산 산행',d:'D-7',p:'',w:'10. 24 — 10. 25',full:'10월 24일 토 — 25일 일, 1박 2일',pl:'서울 강북구',g:'회사 산악회',m:3,a:''},
 {n:'강릉 바다',d:'둘째 날',p:'aerial_t',w:'10. 16 — 10. 18',full:'10월 16일 금 — 18일 일, 2박 3일',pl:'강원 강릉시',g:'대학 동기',m:5,a:'318,000원'},
 {n:'여수 밤바다',d:'',p:'bridge',w:'08. 14 — 08. 16',full:'8월 14일 금 — 16일 일, 2박 3일',pl:'전남 여수시',g:'대학 동기',m:5,a:'1,301,600원',ok:1},
 {n:'설악산 단풍',d:'',p:'seorak',w:'2025. 10. 24 — 26',full:'2025년 10월 24일',pl:'강원 속초시',g:'대학 동기',m:5,a:'742,000원',ok:1}];
const G=[{n:'대학 동기',p:'aerial_t',ns:U,t:3,d:'여행 중'},{n:'회사 산악회',p:'',ns:SAN,t:1,d:'D-7'},{n:'고향 친구들',p:'train',ns:GO,t:2}];

/* 홈 */
const homeNow=(n='북한산 산행까지 7일',meta='10월 24일 토요일, 1박 2일')=>phone({tab:'home',photo:1,body:`${im('smount',505)}<div class="px c" style="padding-top:26px"><div class="t">${n}</div><div class="m" style="margin-top:6px">${meta}</div><div class="sm" style="margin-top:4px">회사 산악회 · 멤버 3명</div></div>${long('새 여행 만들기','margin-top:18px')}`,hd:hdRoot('onph')});
const homeNew=phone({tab:'home',photo:1,body:`${im('smount',505)}<div class="px" style="padding-top:22px">${nm('북한산 산행','D-7')}<div class="when" style="margin-top:4px">10월 24일 토 — 25일 일, 1박 2일</div><div class="sm">회사 산악회 · 멤버 3명</div></div>${long('새 여행 만들기','margin-top:18px')}`,hd:hdRoot('onph')});
const rowx=(k,h)=>`<div><div class="k">${k}</div>${h}</div>`;
const rules=`<div class="panel day">${rowx('여행 전',nm('북한산 산행','D-7'))}${rowx('떠나는 날',nm('북한산 산행','D-Day'))}${rowx('여행 중',nm('강릉 바다','둘째 날'))}${rowx('마지막 날',nm('강릉 바다','마지막 날'))}${rowx('당일치기로 여행 중',nm('속초 당일치기','여행 중'))}${rowx('다녀온 여행, 오른쪽은 비움',nm('여수 밤바다',''))}${rowx('이름이 길 때, 두 줄까지',nm('고등학교 졸업 10주년 기념 제주 여행','D-124'))}</div>`;

/* 지금 탭 */
const nowRow=(p,n,l,h=187)=>`<div style="margin-bottom:34px">${im(p,h)}<div class="px c" style="padding-top:12px"><div class="b">${n}</div>${l}</div></div>`;
const nowG=phone({body:`<div class="px c" style="padding-top:12px"><div class="t">모임</div><div class="m" style="margin-top:6px">친구 모임을 나누어 여행과 지출을 관리해요.</div></div><div class="s c" style="margin:56px 0 20px">내 모임 <span class="m">3개</span></div>${G.map(g=>nowRow(g.p,g.n,`<div style="display:flex;justify-content:center;margin:6px 0">${faces(g.ns)}</div><div class="sm">멤버 ${g.ns.length}명 · 여행 ${g.t}개</div>`)).join('')}`});
const nowT=phone({tab:'trips',body:`<div class="px c" style="padding-top:12px"><div class="t">여행</div><div class="m" style="margin-top:6px">네 번의 여행, 2,361,600원</div></div>${long('새 여행 만들기','margin-top:20px')}<div class="c" style="margin:14px 0 36px">${gb('정산 기록 2개 보기')}</div>${T.map((t,i)=>nowRow(t.p,t.n,`<div class="sm">${t.w} · ${t.pl}</div><div class="sm">${t.g} · 멤버 ${t.m}명</div><div class="sm">${t.d=='D-7'?'여행 예정':t.d?'여행 중':'정산 완료'} &nbsp; <span class="won">${t.a||'0원'}</span></div>`,i?187:222)).join('')}`});
const F=[['민준','함께 3번'],['하린','함께 3번'],['도윤','함께 3번'],['지우','함께 3번'],['예준','함께 2번'],['다은','함께 2번'],['지호','같은 모임'],['수빈','같은 모임']];
const nowF=phone({tab:'friends',body:`<div class="px c" style="padding-top:12px"><div class="t">친구</div><div class="m" style="margin-top:6px">내 ID MG-7K2P9D4T</div>${gb('공유')}</div>${long('친구 추가','margin-top:12px')}<div class="pills" style="margin-top:28px;font-size:15px"><span class="on">친구 8</span><span>받은 요청 1</span><span>보낸 요청 0</span></div><div style="margin-top:28px">${F.map((f,i)=>`<div class="row">${av(f[0])}<div><div class="b">${f[0]}</div><div class="m">MG-${['4TQ8','9KD2','H3W7','2PXA','M6RN','7CVE','R8LF','5JHU'][i]}Z6B1</div></div></div>`).join('')}</div>`});

/* 가: 큰 사진 하나로 시작 */
const prow=(p,n,d,l)=>`<div class="past">${im(p,99)}<div class="x" style="flex:1">${nm(n,d,'b','s1')}${l}</div></div>`;
const secBtn=(l,c,b)=>`<div class="top2" style="margin:34px 0 10px"><div class="s">${l}<span class="m">${c}</span></div>${cb(b)}</div>`;
const gaG=phone({photo:1,hd:hdRoot('onph'),body:`${im('aerial_t',400,'background-position:center 30%')}<div class="px" style="padding-top:18px">${nm('대학 동기','여행 중')}<div style="display:flex;align-items:center;gap:10px;margin-top:8px">${faces(U)}<span class="where">멤버 5명, 여행 3개</span></div></div>${secBtn('다른 모임','2개','새 모임')}${prow('','회사 산악회','D-7',`<div class="sm i">북한산 산행</div><div class="sm">멤버 3명, 여행 1개</div>`)}${prow('train','고향 친구들','',`<div class="sm">멤버 4명, 여행 2개</div>`)}`});
const gaT=phone({tab:'trips',photo:1,hd:hdRoot('onph'),body:`${im('aerial_t',400,'background-position:center 30%')}<div class="px" style="padding-top:18px">${nm('강릉 바다','둘째 날')}<div class="when" style="margin-top:4px">10월 16일 금 — 18일 일, 2박 3일</div><div class="where">강원 강릉시 <span class="won" style="margin-left:8px">318,000원</span></div></div>${secBtn('다른 여행','3개','새 여행')}${[T[0],T[2],T[3]].map(t=>prow(t.p,t.n,t.d,`<div class="sm i">${t.w}</div><div class="sm">${t.pl}</div>${t.a?`<div class="won">${t.a}</div>`:''}`)).join('')}`});
const gaF=phone({tab:'friends',photo:1,hd:hdRoot('onph'),body:`${im('spark2',400)}<div class="px" style="padding-top:18px">${nm('여수 밤바다','')}<div class="where" style="margin-top:4px">가장 최근에 친구들과 다녀온 여행</div><div style="display:flex;align-items:center;gap:10px;margin-top:8px">${faces(U.slice(1))}<span class="where">민준, 하린, 도윤, 지우</span></div></div>${secBtn('친구','8명','친구 추가')}<div class="line2"><span class="where">내 ID MG-7K2P9D4T</span>${gb('공유','ac')}</div><div class="tabs"><span class="on">친구 8</span><span>받은 요청 1</span><span>보낸 요청 0</span></div>${F.map(f=>`<div class="row">${av(f[0])}<span class="b">${f[0]}</span><span class="where end">${f[1]}</span></div>`).join('')}`});

/* 나: 제목 줄 + 앨범 */
const head=(l,c,b)=>`<div class="top2"><div class="t">${l}<span class="m" style="letter-spacing:0">${c}</span></div>${cb(b)}</div>`;
const gtile=(g,h=190)=>`<div>${im(g.p,h)}${nm(g.n,g.d,'b','s1')}<div style="margin:4px 0 3px">${faces(g.ns)}</div><div class="sm">멤버 ${g.ns.length}명, 여행 ${g.t}개</div></div>`;
const ttile=(t,h=190)=>`<div>${im(t.p,h)}${nm(t.n,t.d,'b','s1')}<div class="sm i">${t.w}</div><div class="sm">${t.pl}</div><div class="sm">${t.g} · ${t.m}명</div>${t.a?`<div class="won">${t.a}${t.ok?' <span class="sm ok" style="font-weight:400;margin-left:4px">정산 완료</span>':''}</div>`:''}</div>`;
const naGb=`${head('모임','3개','새 모임')}<div class="g2">${G.map(g=>gtile(g)).join('')}</div><div style="padding:18px 8px 0">${gb('초대 링크 입력')}</div>`;
const naG=(th='day')=>phone({th,body:naGb});
const tl2=`<div class="line2"><span class="where">모두 2,361,600원</span>${gb('정산 기록 2개','ac')}</div>`;
const naT=(th='day')=>phone({th,tab:'trips',body:`${head('여행','4번','새 여행')}${tl2}<div class="g2" style="margin-top:8px">${T.map(t=>ttile(t)).join('')}</div>`});
const fl2=`<div class="line2"><span class="where">내 ID MG-7K2P9D4T</span>${gb('공유','ac')}</div>`;
const naF=phone({tab:'friends',body:`${head('친구','8명','친구 추가')}${fl2}<div class="tabs"><span class="on">친구 8</span><span>받은 요청 1</span><span>보낸 요청 0</span></div><div class="fg">${F.map(f=>`<div>${av(f[0])}<div class="b">${f[0]}</div><div class="sm">${f[1]}</div></div>`).join('')}</div>`});

/* 0개 */
const em=(s,m,b)=>`<div class="px" style="padding-top:18px"><div class="s">${s}</div><div class="where" style="margin-top:4px">${m}</div></div>${long(b,'margin-top:24px')}`;
const E=[['groups','모임','첫 모임을 만들어 볼까요?','친구 이름만 넣어도 시작할 수 있어요.','첫 모임 만들기','초대 링크 입력'],['trips','여행','아직 다녀온 여행이 없어요','날짜와 총무를 정하면 첫 여행이 여기에 걸려요.','새 여행 만들기',''],['friends','친구','아직 연결된 친구가 없어요','친구 ID로 찾거나 내 ID를 보내 보세요.','친구 추가','내 ID 공유']];
const e1=E.map(e=>fig(`가 <span>${e[1]}</span>`,phone({tab:e[0],photo:1,hd:hdRoot('onph'),cls:'cut',body:`${im('',300)}${em(e[2],e[3],e[4])}${e[5]?`<div class="c" style="margin-top:4px">${gb(e[5])}</div>`:''}`}))).join('');
const e2=E.map(e=>fig(`나 <span>${e[1]}</span>`,phone({tab:e[0],cls:'cut',body:`<div class="top2"><div class="t">${e[1]}</div></div>${im('',187,'margin-top:16px')}${em(e[2],e[3],e[4])}${e[5]?`<div class="c" style="margin-top:4px">${gb(e[5])}</div>`:''}`}))).join('');

/* 여행 상세 */
const photos=(pad=24)=>`<div class="s" style="padding:0 ${pad}px;margin:30px 0 12px">첫째 날</div>${im('feet',250)}<div style="padding:12px ${pad}px 0"><div class="b">파도가 발자국을 다 지웠다</div><div class="sm">하린</div></div><div style="margin-top:36px">${im('cafe',250)}</div><div style="padding:12px ${pad}px 0"><div class="b">비 와서 두 시간 앉아 있었다</div><div class="sm">민준</div></div>`;
const exp=(pad=24)=>`<div class="s" style="padding:0 ${pad}px;margin:48px 0 8px">지출 내역 <span class="m">4건</span></div>${[['저녁 장보기','민준 냄, 모두 함께','86,000원'],['안목 카페','하린 냄, 도윤 빼고','42,000원'],['숙소','서아 냄, 모두 함께','160,000원'],['버스','지우 냄, 모두 함께','30,000원']].map(r=>`<div class="row" style="padding:12px ${pad}px"><div><div class="b">${r[0]}</div><div class="m">${r[1]}</div></div><span class="won end">${r[2]}</span></div>`).join('')}`;
const oldD=phone({tab:'trips',hd:hdIn,body:`<div class="px c" style="padding-top:12px"><div class="t">강릉 바다</div><div class="m" style="margin-top:6px">강원 강릉시 · 안목해변길 17</div><div class="m">2026. 10. 16 — 10. 18 · 대학 동기</div><div class="m">총무 서아, 민준 하린 도윤 지우</div><div class="m"><span class="won">318,000원</span>&nbsp; 1인 평균 63,600원</div><div class="sm ac">여행 중</div></div><div class="c" style="margin-top:8px">${gb('내기 하기')}${gb('여행 종료')}</div><div class="c" style="margin-top:12px">${gb('지출 내역으로')}</div><div class="c">${photos()}</div>`,bar:`<div class="oldbar">${gb('정산')}<div class="long">지출 추가</div>${gb('사진')}</div>`});
const info=(o,pad=24)=>`<div style="padding:0 ${pad}px">${nm(o.n,o.d)}<div class="when" style="margin-top:6px">${o.full}</div><div class="where">${o.pl}</div><div style="display:flex;align-items:center;gap:10px;margin-top:8px">${faces(o.ns)}<span class="where">${o.g} ${o.ns.length}명, 총무 서아</span></div></div>`;
const amt=(n,s,b,acts,pad=24)=>`<div class="amt" style="padding:0 ${pad}px"><div><div class="n">${n}</div><div class="sm">${s}</div></div>${b}</div><div class="acts" style="padding:0 ${pad-14}px">${acts.map(a=>gb(a)).join('')}</div>`;
const GR={n:'강릉 바다',d:'둘째 날',full:T[1].full,pl:'강원 강릉시 안목해변길 17',g:'대학 동기',ns:U};
const newD=(noBtn,pad=24)=>`${info(GR,pad)}${amt('318,000원','한 사람 평균 63,600원',noBtn?'':cb('지출 추가'),['정산 보기','사진 넣기','내기','여행 종료'],pad)}`;
const hdScroll=`<div class="hd">${ib('back')}<span class="ttl">강릉 바다</span><div class="r">${cb('지출 추가','height:40px;padding:0 16px')}${ib('more')}</div></div>`;
const D1=(th='day')=>phone({th,tab:'trips',hd:hdIn,body:newD()+photos()+exp()});
const D2=(th='day')=>phone({th,tab:'trips',hd:hdScroll,y:560,body:newD()+photos()+exp()});
const D3=phone({tab:'trips',hd:hdIn,body:newD(1)+photos()+exp(),over:`<span class="cb fab">${ic('plus')}지출 추가</span>`});

/* 상태 */
const st=(cap,o,a,extra='')=>fig(cap,phone({tab:'trips',hd:hdIn,cls:'cut2',body:info(o)+a+extra}));
const PL={n:'북한산 산행',d:'D-7',full:T[0].full,pl:'서울 강북구 우이동',g:'회사 산악회',ns:SAN},YS={n:'여수 밤바다',d:'',full:T[2].full,pl:'전남 여수시 돌산읍',g:'대학 동기',ns:U};
const gtop=(n,ns)=>`<div class="ga-top"><div class="t">${n}</div><div class="f">${faces(ns,'')}<span class="b">멤버 ${ns.length}명</span><span class="gb ac">초대 링크</span></div></div>`;
const gNow=phone({hd:hdIn,cls:'cut3',body:`${gtop('회사 산악회',SAN)}${im('',187)}<div class="px"><div class="t" style="margin-top:18px">북한산 산행까지 7일</div><div class="m" style="margin-top:4px">10월 24일 토요일, 1박 2일 · 서울 강북구 우이동</div></div>${long('새 여행 만들기','margin-top:32px')}`});
const gNew=phone({hd:hdIn,cls:'cut3',body:`${gtop('회사 산악회',SAN)}${im('',187)}<div class="px"><div style="margin-top:18px">${nm('북한산 산행','D-7')}</div><div class="when" style="margin-top:4px">10월 24일 토 — 25일 일, 1박 2일</div><div class="where">서울 강북구 우이동</div></div>${long('새 여행 만들기','margin-top:26px')}`});

/* 펼침 */
const openT=`<div class="ph open day"><div class="sc" style="padding-top:94px"><div style="padding:0 8px">${head('여행','4번','새 여행')}${tl2}</div><div class="g2 w3" style="margin-top:8px">${T.map(t=>ttile(t,224)).join('')}</div></div><div class="stat"><span>2:40</span><i></i></div>${hdRoot()}${nav('trips')}<div class="home-ind"></div></div>`;
const openD=`<div class="ph open day"><div class="lp" style="top:24px;bottom:88px">${im('aerial_t',740)}<div class="shade" style="height:110px"></div></div><div class="rp"><div class="sc" style="padding-top:94px">${newD(0,28)}${photos(28)}</div></div><div class="stat"><span>2:40</span><i></i></div><div class="hd"><span class="onph">${ib('back')}</span><div class="r">${ib('more')}</div></div>${nav('trips')}<div class="home-ind"></div></div>`;

const board=(id,h,p,...sets)=>`<section class="board" id="${id}"><h2>${h}</h2><p>${p}</p>${sets.map(s=>`<div class="set">${s}</div>`).join('')}</section>`;
document.getElementById('app').innerHTML=[
board('b1','남은 날은 이름에서 떼어 오른쪽 끝에','이름은 이름만 쓰고, 날짜는 늘 같은 자리에 둡니다. 홈, 모임, 여행 탭, 여행 상세가 모두 같은 규칙이에요.',fig('지금',homeNow())+fig('새 안',homeNew)+fig('경우마다 이렇게 보여요',rules)),
board('b2','모임 탭의 위쪽','가는 큰 사진 하나로 시작하고, 나는 제목과 버튼을 한 줄에 두고 바로 앨범이 이어져요.',fig('지금',nowG)+fig('가 <span>큰 사진으로 시작</span>',gaG)+fig('나 <span>앨범으로 시작, 추천</span>',naG())),
board('b3','여행 탭의 위쪽','나는 첫 화면에서 여행 네 개가 한눈에 들어와요. 가는 홈 화면과 모습이 비슷해져요.',fig('지금',nowT)+fig('가 <span>큰 사진으로 시작</span>',gaT)+fig('나 <span>앨범으로 시작, 추천</span>',naT())),
board('b4','친구 탭의 위쪽','친구 ID 대신 함께 다녀온 여행 수를 보여 줘요. 이미 앱에 있는 모임과 여행 기록으로 셉니다. ID는 친구를 누르면 나와요.',fig('지금',nowF)+fig('가 <span>큰 사진으로 시작</span>',gaF)+fig('나 <span>앨범으로 시작, 추천</span>',naF)),
board('b5','아직 아무것도 없을 때','빈 화면에서는 큰 버튼 하나만 둬요. 기록이 생기면 큰 버튼은 오른쪽 위 작은 버튼으로 바뀝니다.',e1,e2),
board('b6','여행 상세, 지출 추가를 위로','쓴 돈 바로 옆에 지출 추가를 두고, 아래 메뉴 막대는 늘 보이게 합니다. 화면을 내리면 버튼이 맨 윗줄로 따라와요.',fig('지금 <span>메뉴 막대가 없음</span>',oldD)+fig('추천 <span>처음 들어왔을 때</span>',D1())+fig('추천 <span>아래로 내렸을 때</span>',D2())+fig('대안 <span>오른쪽 아래에 떠 있는 버튼</span>',D3)),
board('b7','날짜와 장소를 읽기 쉽게, 그리고 여행 상태별 버튼','흐린 한 줄에 몰려 있던 날짜와 장소를 두 줄로 나누고 진하게 했어요. 여행 상세의 버튼은 상태에 따라 할 일로 바뀌어요.',fig('지금 <span>모임 화면</span>',gNow)+fig('새 안 <span>모임 화면</span>',gNew),
 st('여행 전, 지출 0원',PL,amt('0원','아직 지출이 없어요',cb('지출 추가'),['<span style="color:var(--dis)">정산 보기</span>','사진 넣기','내기']),im('',187,'margin-top:22px'))+st('여행이 끝났을 때',YS,amt('1,301,600원','한 사람 평균 260,320원',cb('정산 보기'),['지출 추가','사진 넣기','내기']),`<div style="margin-top:22px">${im('bridge',222)}</div>`)+st('정산까지 마쳤을 때',YS,amt('1,301,600원','<span class="ok">10월 20일 정산 완료</span>, 지출은 잠겼어요',cb('정산 결과'),['사진 넣기','내기']),`<div style="margin-top:22px">${im('bridge',222)}</div>`)),
board('b8','추천안을 노을, 밤, 펼친 화면에서','왼쪽부터 노을 모임 탭, 밤 여행 상세, 펼친 여행 탭, 펼친 여행 상세예요.',fig('노을',naG('dusk'))+fig('밤',D1('night'))+fig('펼침, 낮 <span>여행 탭</span>',openT)+fig('펼침, 낮 <span>여행 상세</span>',openD)),
].join('');
