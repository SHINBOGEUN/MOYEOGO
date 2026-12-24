// 모임 화면 시안. 앱 코드가 아니다. 수치·색·문구는 B안 규격과 현재 App.tsx에서 가져왔다. 단위 1px = 1dp
const P='../방향_시안4/photos/';
const im=(n,st='',cls='')=>`<div class="im ${cls}" style="background-image:url('${P}${n}.jpg');${st}"></div>`;
const sky=(h,st='')=>`<div class="im sky" style="height:${h}px;${st}"></div>`;
const I={back:'M15 5l-7 7 7 7',more:'M5.5 12h.01M12 12h.01M18.5 12h.01',bell:'M7 10a5 5 0 0 1 10 0v4l1.5 2.5h-13L7 14zM12 19.5h.01',plus:'M12 5v14M5 12h14',ref:'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5',x:'M7 7l10 10M17 7L7 17'};
const ic=(n,s=24)=>`<svg viewBox="0 0 24 24" style="width:${s}px;height:${s}px;${n=='more'?'stroke-width:3.4':''}"><path d="${I[n]}"/></svg>`;
const ib=n=>`<span class="ib">${ic(n)}</span>`;
const NAMES=['서아','민준','하린','도윤','지우'];
const av=n=>`<span class="av">${n[0]}</span>`;
const faces=(ns,c='')=>`<div class="faces ${c}">${ns.map(av).join('')}</div>`;
const brand=(k='both')=>k=='txt'?`<div class="brand txt">모여Go</div>`:`<div class="brand"><span class="mark"></span>${k=='both'?'모여Go':''}</div>`;
const me=`<span class="ib"><span class="av" style="width:32px;height:32px;font-size:14px;color:var(--ink)">서</span></span>`;
const hdIn=`<div class="hd">${ib('back')}<div class="r">${ib('more')}</div></div>`;
const hdRoot=(k,cls='',extra='')=>`<div class="hd ${cls}">${brand(k)}<div class="r">${extra}${ib('bell')}${me}</div></div>`;
const nav=on=>`<div class="nav">${[['groups','모임'],['trips','여행'],['home','홈'],['map','지도'],['friends','친구']].map(([k,l])=>`<div class="${k==on?'on':k=='map'?'off':''}"><b style="--m:url(${NAV[k]})"></b>${l}</div>`).join('')}</div>`;
function phone({th='day',body='',hd=hdIn,tab='groups',y=0,cls='',over='',statCls='',pad=94,bar=''}){
  return `<div class="ph ${th} ${cls}"><div class="sc" style="padding-top:${pad}px;transform:translateY(${-y}px)">${body}<div style="height:188px"></div></div>${y>0?'<div class="band"></div>':''}<div class="stat ${statCls}"><span>2:40</span><i></i></div>${hd}${bar||(tab?nav(tab):'')}${over}<div class="home-ind"></div></div>`;
}
const fig=(cap,h)=>`<figure><figcaption>${cap}</figcaption>${h}</figure>`;
const long=(l,st='')=>`<div class="px" style="${st}"><div class="long">${l}</div></div>`;

/* ── 공통 데이터: 대학 동기 5명, 여행 3개 ── */
const past=[
 {n:'여수 밤바다',d:'2026. 08. 14 — 08. 16',w:'전남 여수시',a:'1,301,600원',p:'d/bridge',k:37},
 {n:'설악산 단풍',d:'2025. 10. 24 — 10. 26',w:'강원 속초시',a:'742,000원',p:'d/seorak',k:22}];

/* ── 지금 화면 (App.tsx renderGroupDetail 그대로) ── */
const nowRow=(p,n,w,s,a,okc)=>`<div style="margin-bottom:34px">${im(p,'height:187px')}<div class="px c" style="padding-top:12px"><div class="b">${n}</div><div class="sm">${w}</div><div style="display:flex;gap:16px;justify-content:center;align-items:baseline"><span class="sm ${okc?'ok':''}">${s}</span><span class="won">${a}</span></div></div></div>`;
const nowBody=`${im('d/aerial_t','height:187px')}
<div class="px c" style="padding-top:26px"><div class="t">대학 동기</div><div class="m" style="margin-top:6px">멤버 5명, 여행 3개</div><div class="long" style="margin-top:20px">새 여행 만들기</div><div style="margin-top:8px"><span class="gb">초대 링크</span><span class="gb">모임 수정</span></div></div>
<div style="margin-top:56px"><div class="s c" style="padding:7px 0;margin-bottom:14px">멤버 <span class="m">5명</span></div><div class="sm c" style="margin-top:8px">멤버를 누르면 사진 날짜 고치기를 맡길 수 있어요</div>
${NAMES.map((n,i)=>`<div class="row">${av(n)}<span class="b">${n}</span>${i?'':'<span class="sm end">모임장 · 나</span>'}</div>`).join('')}</div>
<div style="margin-top:56px"><div class="s c" style="padding:7px 0;margin-bottom:14px">여행 <span class="m">3개</span></div>
${nowRow('d/aerial_t','강릉 바다','2026. 10. 16 — 10. 18 · 강원 강릉시','여행 중','318,000원')}
${past.map(t=>nowRow(t.p,t.n,`${t.d} · ${t.w}`,'정산 완료',t.a,1)).join('')}</div>`;

/* ── 가: 이번 여행 먼저 ── */
const gaTop=(name='대학 동기',ns=NAMES,px=24)=>`<div class="ga-top" style="padding-left:${px}px;padding-right:${px}px"><div class="t">${name}</div><div class="f">${faces(ns)}<span class="b">멤버 ${ns.length}명</span><span class="gb ac">초대 링크</span></div></div>`;
const gaHero=(px,h)=>`${im('d/aerial_t',`height:${h}px;background-position:center 30%`)}
<div style="padding:16px ${px}px 0"><div class="b">파도가 발자국을 다 지웠다</div><div class="sm">하린</div>
<div class="t" style="margin-top:16px">강릉 바다, 둘째 날</div><div class="m" style="margin-top:4px">사진 14장, <span class="won">318,000원</span></div></div>`;
const strip=h=>`<div class="g3" style="margin-top:20px">${im('d/feet',`height:${h}px`)}${im('a/cheers',`height:${h}px`)}${im('d/cafe',`height:${h}px`)}</div>`;
const gaBody=`${gaTop()}${gaHero(24,430)}${strip(170)}${long('새 여행 만들기','margin-top:36px')}
<div class="s px" style="margin-top:56px;margin-bottom:12px">지난 여행 <span class="m">2개</span></div>
${past.map(t=>`<div class="past">${im(t.p)}<div class="x"><div class="b">${t.n}</div><div class="sm">${t.d}</div><div class="won">${t.a}</div><div class="sm ok">정산 완료</div></div></div>`).join('')}`;
const gaBodyOpen=`${gaTop('대학 동기',NAMES,32)}${gaHero(32,330)}${strip(148)}<div style="padding:32px 32px 0"><div class="long">새 여행 만들기</div></div>
<div class="s" style="margin:48px 32px 16px">지난 여행 <span class="m">2개</span></div>
<div class="pair">${past.map(t=>`<div>${im(t.p)}<div class="b">${t.n}</div><div class="sm">${t.d.slice(0,12)}</div><div class="won">${t.a}</div><div class="sm ok">정산 완료</div></div>`).join('')}</div>`;
const emptyBody=`${gaTop('회사 산악회',['서아','지호','수빈'])}${sky(187)}
<div class="px"><div class="t" style="margin-top:18px">첫 여행을 떠나 볼까요?</div><div class="m" style="margin-top:4px">날짜와 총무를 정해 첫 여행을 만들어 보세요.</div><div class="long" style="margin-top:32px">첫 여행 만들기</div></div>`;
const planBody=`${gaTop('회사 산악회',['서아','지호','수빈'])}${sky(187)}
<div class="px"><div class="t" style="margin-top:18px">북한산 산행까지 7일</div><div class="m" style="margin-top:4px">10월 24일 토요일, 1박 2일</div><div class="m">서울 강북구</div><div class="long" style="margin-top:32px">새 여행 만들기</div></div>`;
const memberSheet=`<div class="scrim"></div><div class="sheet"><i></i><div class="s c">멤버 <span class="m">5명</span></div><div class="sm c" style="margin:8px 24px 4px">멤버를 누르면 사진 날짜 고치기를 맡길 수 있어요</div>${NAMES.map((n,i)=>`<div class="row">${av(n)}<div><div class="b">${n}</div>${i==2?'<div class="m">사진 날짜를 고칠 수 있어요</div>':''}</div>${i?'':'<span class="sm end">모임장 · 나</span>'}</div>`).join('')}</div>`;

/* 펼침: 왼쪽 모임 목록 / 오른쪽 가 */
const lrow=(on,p,n,ns,tr)=>`<div class="lrow ${on?'on':''}">${p?im(p):sky(84)}<div><div class="b" style="margin-bottom:4px">${n}</div>${faces(ns,'s24')}<div class="sm" style="margin-top:4px">멤버 ${ns.length}명 · 여행 ${tr}개</div></div></div>`;
const openPhone=(th,y=0)=>`<div class="ph open ${th}"><div class="lp"><div style="padding:94px 24px 24px"><div class="t">모임</div><div class="m" style="margin-top:4px">친구 모임을 나누어 여행과 지출을 관리해요.</div></div>${lrow(1,'d/aerial_t','대학 동기',NAMES,3)}${lrow(0,'','회사 산악회',['서아','지호','수빈'],1)}${lrow(0,'d/train','고향 친구들',['서아','예준','다은','시우'],2)}<div class="c" style="margin-top:14px"><span class="gb">새 모임 만들기</span><span class="gb">초대 링크 입력</span></div></div>
<div class="rp"><div class="sc" style="padding-top:94px;transform:translateY(${-y}px)">${gaBodyOpen}<div style="height:188px"></div></div>${y?'<div class="band"></div>':''}</div>
<div class="stat"><span>2:40</span><i></i></div>${hdRoot('both','',ib('more'))}${nav('groups')}<div class="home-ind"></div></div>`;

/* ── 나: 모임 앨범 ── */
const chap=(n,l,a,ok)=>`<div class="px" style="padding-top:16px"><div class="s">${n}</div><div class="m">${l}, <span class="won">${a}</span>${ok?' <span class="sm ok">정산 완료</span>':''}</div></div>`;
const naBody=`<div class="px c" style="padding-bottom:18px"><div class="t">대학 동기</div><div style="display:flex;justify-content:center;align-items:center;gap:12px;margin-top:8px;height:44px">${faces(NAMES)}<span class="b">멤버 5명</span></div></div>
<div style="display:grid;grid-template-columns:2fr 1fr;grid-template-rows:176px 176px 150px;gap:2px">${im('d/aerial_t','grid-row:1/3')}${im('d/feet')}${im('d/cafe')}<div style="grid-column:1/3;display:grid;grid-template-columns:1fr 1fr;gap:2px">${im('a/cheers')}${im('d/pale')}</div></div>
${chap('강릉 바다, 둘째 날','사진 14장','318,000원')}<div class="px b" style="padding-top:8px">파도가 발자국을 다 지웠다 <span class="sm">하린</span></div>
${long('새 여행 만들기','margin-top:32px')}
<div style="margin-top:56px;display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:230px 136px;gap:2px">${im('d/bridge','grid-column:1/4')}${im('d/oyster')}${im('d/alley')}${im('d/spark2')}</div>
${chap('여수 밤바다','사진 37장','1,301,600원',1)}<div class="px b" style="padding-top:8px">다리 불이 꺼질 때까지 앉아 있었다 <span class="sm">민준</span></div>
<div style="margin-top:56px;display:grid;grid-template-columns:1fr 2fr;grid-template-rows:150px 150px;gap:2px">${im('d/train')}${im('d/seorak','grid-row:1/3;grid-column:2')}${im('d/grill')}</div>
${chap('설악산 단풍','사진 22장','742,000원',1)}`;

/* ── 다: 사람 먼저 ── */
const tl=(y,mo,p,n,l,a,st,ok,e)=>`<div class="tl ${e?'end':''}"><div class="w"><div class="b">${mo}</div><div class="sm">${y}</div></div>${im(p)}<div class="b">${n}</div><div class="sm">${l}</div><div><span class="won">${a}</span> <span class="sm ${ok?'ok':'ac'}" style="margin-left:8px">${st}</span></div></div>`;
const daBody=`<div class="big">${NAMES.map((n,i)=>`<div>${av(n)}<div class="b" style="font-size:16px">${n}</div><div class="sm" style="height:21px">${i?'':'모임장 · 나'}</div></div>`).join('')}</div>
<div class="px" style="padding-top:26px"><div class="m">대학 동기</div><div class="t">다섯 명이 함께한<br>세 번의 여행</div><div class="long" style="margin-top:26px">새 여행 만들기</div></div>
<div style="height:12px"></div>${tl('2026','10월','d/aerial_t','강릉 바다','16일 — 18일, 사진 14장','318,000원','여행 중')}
${tl('2026','8월','d/bridge','여수 밤바다','14일 — 16일, 사진 37장','1,301,600원','정산 완료',1)}
${tl('2025','10월','d/seorak','설악산 단풍','24일 — 26일, 사진 22장','742,000원','정산 완료',1,1)}`;

/* ── 흐름 ── */
const homeBody=(k='both')=>`<div style="position:relative">${im('d/pale','height:520px;background-position:center 70%')}<div class="shade"></div></div><div class="px c" style="padding-top:26px"><div class="t">강릉 바다까지 12일</div><div class="m" style="margin-top:6px">10월 16일 금요일, 2박 3일</div><div class="long" style="margin-top:20px">새 여행 만들기</div></div><div class="s c" style="margin-top:56px">내 여행</div>`;
const home=(o={})=>phone({body:homeBody(),pad:0,hd:hdRoot(o.k||'both','onph'),tab:'home',statCls:'onph',over:o.over||'',th:o.th||'day'});
const gline=(n,ns,tr)=>`<div class="row" style="min-height:68px"><div><div class="b">${n}</div><div class="sm">멤버 ${ns.length}명 · 여행 ${tr}개</div></div><div class="end">${faces(ns,'s24')}</div></div>`;
const pickSheet=`<div class="scrim"></div><div class="sheet"><i></i><div class="s c" style="margin-bottom:8px">어느 모임의 여행인가요?</div>${gline('대학 동기',NAMES,3)}${gline('고향 친구들',['서아','예준','다은','시우'],2)}<div style="height:1px;background:var(--line);margin:8px 24px"></div><div class="row b ac" style="gap:12px">${ic('plus')}새 모임 만들기</div></div>`;
const newGroup=phone({tab:'',bar:'<div class="bar"><div class="long">모임 만들기</div></div>',hd:`<div class="hd">${ib('back')}</div>`,body:`<div class="px c" style="padding-top:12px"><div class="t">친구 모임 만들기</div><div class="m" style="margin-top:6px">내 닉네임은 자동으로 멤버에 들어가요. 이름을 직접 쓰거나 연결된 친구를 여러 명 선택해 주세요.</div></div>
<div class="fld" style="margin-top:20px"><span class="sm">모임 이름</span><div class="b">회사 산악회</div></div>
<div class="s c" style="margin-top:44px;margin-bottom:14px">함께할 사람 <span class="m">3명</span></div>
<div class="row">${av('서아')}<span class="b">서아</span><span class="sm end">자동 포함</span></div>${['지호','수빈'].map(n=>`<div class="row">${av(n)}<span class="b">${n}</span><span class="end" style="margin-right:-10px">${`<span class="ib">${ic('x',20)}</span>`}</span></div>`).join('')}
<div style="display:flex;align-items:flex-end"><div class="fld" style="flex:1;padding-right:0"><span class="sm">친구 닉네임 또는 이름</span><div class="b hint">친구 닉네임 또는 이름</div></div><span class="gb" style="margin:0 8px 24px">추가</span></div><div class="sm px">앱 친구에서 선택</div><div class="sm c px" style="margin-top:12px">연결된 앱 친구가 없어요. 이름을 직접 입력해 추가할 수 있어요.</div>`});
const newTrip=phone({tab:'',bar:'<div class="bar"><div class="long">여행 만들기</div></div>',hd:`<div class="hd">${ib('back')}</div>`,body:`<div class="px c" style="padding-top:12px"><div class="t">여행을 준비해요</div><div class="m" style="margin-top:6px">회사 산악회의 첫 여행이에요.</div></div>
<div class="fld" style="margin-top:20px"><span class="sm">여행 이름</span><div class="b">북한산 산행</div></div>
<div class="fld"><span class="sm" style="display:flex;justify-content:space-between">여행 지역<span style="color:var(--ink)">직접 입력</span></span><div class="b">서울 강북구<span class="hint">›</span></div></div>
<div class="fld"><span class="sm">상세 주소 (선택)</span><div class="b hint">예: 경포로 365 또는 숙소·장소 이름</div></div>
<div class="fld" style="margin-bottom:0"><span class="sm">여행 날짜</span><div class="b">10월 24일 토 — 10월 25일 일</div><span class="sm">1박 2일</span></div>
<div class="sm c" style="margin:22px 0 8px">총무</div><div class="pills b"><span class="on">서아</span><span>지호</span><span>수빈</span></div>`});

/* ── 로고 ── */
const lg=(th,k,kind)=>{const on=kind!='bg';return `<div class="ph crop ${th}"><div class="sc">${on?`<div style="position:relative">${im(kind,'height:260px;background-position:center 60%')}<div class="shade"></div></div>`:`<div class="px c" style="padding-top:94px"><div class="t">모임</div><div class="m" style="margin-top:6px">친구 모임을 나누어 여행과 지출을 관리해요.</div></div>`}</div><div class="stat ${on?'onph':''}"><span>2:40</span><i></i></div>${hdRoot(k,on?'onph':'')}</div>`};
const logoRow=(k,cap)=>`<div style="margin-top:26px"><div style="font-size:21px;font-weight:600;margin-bottom:-14px">${cap}</div><div class="set">${fig('<span>낮 바탕</span>',lg('day',k,'bg'))}${fig('<span>아주 밝은 사진 위 (홈)</span>',lg('day',k,'d/pine'))}${fig('<span>밤 바탕</span>',lg('night',k,'bg'))}</div></div>`;

const B={};
const board=(id,h,p,html)=>{B[id]=`<section class="board" id="${id}"><h2>${h}</h2><p>${p}</p>${html}</section>`};
const set=(...a)=>`<div class="set">${a.join('')}</div>`;
const G=(body,y,th)=>phone({body,y,th});

board('b01','지금 화면과 가 안','같은 모임, 같은 사진으로 그렸어요. 왼쪽은 앱을 찍은 것이 아니라 지금 코드대로 다시 그린 재현이에요.',
 set(fig('지금 <span>첫 화면 (재현)</span>',G(nowBody,0)),fig('가 <span>첫 화면</span>',G(gaBody,0)))+set(fig('지금 <span>아래로 내리면 (재현)</span>',G(nowBody,732)),fig('가 <span>아래로 내리면</span>',G(gaBody,664))));
board('b02','모임 화면 세 가지, 첫 화면','모두 같은 모임(대학 동기 5명, 여행 3개)이에요.',set(fig('가. 이번 여행 먼저 <span>추천</span>',G(gaBody,0)),fig('나. 모임 앨범',G(naBody,0)),fig('다. 사람 먼저',G(daBody,0))));
board('b03','가. 이번 여행 먼저 (추천)','지금 떠나 있는 여행 하나를 크게, 지난 여행은 작게 보여요.',set(fig('첫 화면',G(gaBody,0)),fig('아래로 내리면',G(gaBody,664))));
board('b04','나. 모임 앨범','모든 여행의 사진을 크고 작게 섞어 이어 봐요.',set(fig('첫 화면',G(naBody,0)),fig('아래로 내리면',G(naBody,690)),fig('맨 아래',G(naBody,1130))));
board('b05','다. 사람 먼저','함께한 얼굴이 먼저, 여행은 최근부터 한 줄로 이어져요.',set(fig('첫 화면',G(daBody,0)),fig('아래로 내리면',G(daBody,560))));
board('b06','가, 노을과 밤','배치는 같고 색만 바뀌어요. 사진 색은 바꾸지 않아요.',set(fig('노을',G(gaBody,0,'dusk')),fig('노을, 아래로 내리면',G(gaBody,664,'dusk')))+set(fig('밤',G(gaBody,0,'night')),fig('밤, 아래로 내리면',G(gaBody,664,'night'))));
board('b07','가, 폴드8을 펼쳤을 때','왼쪽은 모임 목록, 오른쪽은 고른 모임이에요. 두 쪽은 따로 움직여요.',set(fig('첫 화면',openPhone('day')),fig('오른쪽을 아래로 내리면',openPhone('day',566))));
board('b08','가, 사진이 없을 때와 멤버 보기','사진이 없으면 앱에 있는 하늘색이 낮게 들어가요. 얼굴이나 "멤버 5명"을 누르면 멤버 목록이 올라와요.',set(fig('방금 만든 모임 <span>여행 0개</span>',phone({body:emptyBody})),fig('여행만 있고 사진은 없음',phone({body:planBody})),fig('얼굴을 눌렀을 때',phone({body:gaBody,over:memberSheet}))));
board('b09','새 여행을 만들다가 새 모임까지 (1, 2)','모임 고르기 맨 아래에 "새 모임 만들기"가 생겨요.',set(fig('1. 홈 <span>새 여행 만들기를 눌러요</span>',home()),fig('2. 모임 고르기 <span>새 모임도 만들 수 있어요</span>',home({over:pickSheet}))));
board('b10','새 여행을 만들다가 새 모임까지 (3, 4)','모임을 저장하면 그 모임의 새 여행 화면으로 바로 이어져요.',set(fig('3. 새 모임 <span>지금 화면 그대로</span>',newGroup),fig('4. 새 여행 <span>방금 만든 모임으로</span>',newTrip),fig('4에서 뒤로 가면 <span>모임은 남아요</span>',phone({body:emptyBody,over:'<div class="toast">모임은 만들어졌어요.<br>여행은 나중에 만들어도 돼요</div>'}))));
board('b11','왼쪽 위 로고','앱에 있는 로고 파일을 그대로 썼어요. 그림 둘레에 얇은 흰 선을 넣어 어두운 곳에서도 구분돼요.',logoRow('both','그림 + 모여Go (추천)')+logoRow('mark','그림만')+logoRow('txt','지금 (재현)'));
document.getElementById('app').innerHTML=Object.values(B).join('');
