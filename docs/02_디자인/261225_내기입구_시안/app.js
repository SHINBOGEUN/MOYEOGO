// 시안. 앱 코드가 아니다. 1px = 1dp. 가상 인물·여행. 게임 그림은 art.js(앱 부품에서 그대로 뽑음)
const P='../방향_시안4/photos/d/';
const im=(n,h,st='')=>n?`<div class="im" style="background-image:url('${P}${n}.jpg');height:${h}px;${st}"></div>`:`<div class="im sky" style="height:${h}px;${st}"></div>`;
const sv=(b,st='')=>`<svg viewBox="0 0 24 24" style="${st}">${b}</svg>`,pa=d=>`<path d="${d}"/>`;
const IC={back:pa('M15 5l-7 7 7 7'),bell:pa('M7 10a5 5 0 0 1 10 0v4l1.5 2.5h-13L7 14zM12 19.5h.01'),down:pa('M6 9l6 6 6-6'),go:pa('M9 5l7 7-7 7'),check:pa('M5 12l5 5 9-10'),
calc:'<rect x="5" y="3" width="14" height="18" rx="3"/>'+pa('M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2'),photo:'<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/>'+pa('M8 6l1.5-2h5L16 6'),flag:pa('M6 21V4M6 4h11l-2 4 2 4H6'),
dice:'<rect x="4" y="4" width="16" height="16" rx="4"/>'+[[8.5,8.5],[15.5,15.5],[15.5,8.5],[8.5,15.5],[12,12]].map(c=>`<circle cx="${c[0]}" cy="${c[1]}" r="1.3" style="fill:currentColor;stroke:none"/>`).join('')};
const ib=n=>`<span class="ib">${n=='more'?sv(pa('M5.5 12h.01M12 12h.01M18.5 12h.01'),'stroke-width:3.4'):sv(IC[n])}</span>`;
const U=['서아','민준','하린','도윤','지우'],SAN=['서아','지호','수빈'];
const av=(n,st='')=>`<span class="av" style="${st}">${n[0]}</span>`,faces=ns=>`<div class="faces s24">${ns.map(n=>av(n)).join('')}</div>`;
const hdRoot=(c='')=>`<div class="hd ${c}"><div class="brand"><span class="mark"></span>모여Go</div><div class="r">${ib('bell')}<span class="ib">${av('서아','width:32px;height:32px;font-size:14px;color:var(--ink)')}</span></div></div>`;
const hdIn=`<div class="hd">${ib('back')}<div class="r">${ib('more')}</div></div>`,hdB=`<div class="hd">${ib('back')}</div>`;
const cb=l=>`<span class="cb">${l}</span>`,gb=(l,c='')=>`<span class="gb ${c}">${l}</span>`;
const nav=on=>`<div class="nav">${[['groups','모임'],['trips','여행'],['home','홈'],['map','지도'],['friends','친구']].map(([k,l])=>`<div class="${k==on?'on':k=='map'?'off':''}"><b style="--m:url(${NAV[k]})"></b>${l}</div>`).join('')}</div>`;
const phone=({th='day',body='',hd=hdRoot(),tab='trips',cls='',photo=0,bar,h})=>`<div class="ph ${th} ${cls}" style="${h?`height:${h}px`:''}"><div class="sc" style="padding-top:${photo?0:94}px">${body}<div style="height:160px"></div></div>${photo?'<div class="shade"></div>':''}<div class="stat ${photo?'onph':''}"><span>2:40</span><i></i></div>${hd}${bar??nav(tab)}<div class="home-ind"></div></div>`;
const fig=(c,h)=>`<figure><figcaption>${c}</figcaption>${h}</figure>`;
const long=(l,st='')=>`<div class="px" style="${st}"><div class="long">${l}</div></div>`;
const nm=(n,d)=>`<div class="nm"><div class="t">${n}</div>${d?`<span class="dd">${d}</span>`:''}</div>`;
const S={roulette:[70,70],race:[112,70],ladder:[90,66],draw:[100,66]};
const art=(g,k=1)=>`<div class="art"><div class="plate" style="${k!=1?`zoom:${k}`:''}">${ART[g]}</div></div>`;
const NAME='누가 쏠까?';

/* 입구 */
const line=(t=NAME,s='룰렛, 사다리로 커피 살 사람 뽑기',st='')=>`<div class="gline" style="${st}">${art('roulette',.66)}<div class="x"><div class="b">${t}</div><div class="sm">${s}</div></div>${sv(IC.go)}</div>`;
const G4=[['roulette','룰렛'],['race','달리기'],['ladder','사다리'],['draw','제비뽑기']];
const four=`<div class="gsec"><div class="h"><div class="s">${NAME}</div><span class="sm">커피 살 사람 뽑기</span></div><div class="gfour">${G4.map(([g,l])=>`<div>${art(g,.64)}${l}</div>`).join('')}</div></div>`;
const tools=`<div class="tools">${[['calc','정산 보기'],['photo','사진 넣기'],['dice',NAME],['flag','여행 종료']].map(([i,l])=>`<div>${sv(IC[i])}${l}</div>`).join('')}</div>`;

/* 여행 상세 */
const trip=(mid,pad=24)=>`<div style="padding:0 ${pad}px">${nm('강릉 바다','둘째 날')}<div class="when" style="margin-top:6px">10월 16일 금 — 18일 일, 2박 3일</div><div class="where">강원 강릉시 안목해변길 17</div><div style="display:flex;align-items:center;gap:10px;margin-top:8px">${faces(U)}<span class="where">대학 동기 5명, 총무 서아</span></div></div>
<div class="amt" style="padding:0 ${pad}px"><div><div class="n">318,000원</div><div class="sm">한 사람 평균 63,600원</div><div class="sm see">지출 4건 보기${sv(IC.down)}</div></div>${cb('지출 추가')}</div>${mid}
<div class="s" style="padding:0 ${pad}px;margin:30px 0 12px">첫째 날</div>${im('feet',250)}<div style="padding:12px ${pad}px 0"><div class="b">파도가 발자국을 다 지웠다</div><div class="sm">하린</div></div><div style="margin-top:36px">${im('cafe',250)}</div>`;
const acts=(a,pad=24)=>`<div class="acts" style="padding:0 ${pad-14}px">${a.map(x=>gb(x)).join('')}</div>`;
const A3=['정산 보기','사진 넣기','여행 종료'];
const dNow=phone({hd:hdIn,body:trip(acts(['정산 보기','사진 넣기','내기','여행 종료']))});
const dA=(th='day',cls='')=>phone({th,cls,hd:hdIn,body:trip(acts(A3)+line())});
const dB=phone({hd:hdIn,body:trip(acts(A3)+four)});
const dC=phone({hd:hdIn,body:trip(tools)});

/* 홈 */
const home=(ph,n,d,w,g,btn,rest)=>phone({tab:'home',photo:1,hd:hdRoot('onph'),body:`${im(ph,505)}<div class="px" style="padding-top:22px">${nm(n,d)}<div class="when" style="margin-top:4px">${w}</div><div class="sm">${g}</div></div>${long(btn,'margin-top:18px')}${rest}`});
const hLive=home('aerial_t','강릉 바다','둘째 날','사진 14장, <span class="won">318,000원</span>','대학 동기 · 멤버 5명','지출 추가',acts(['정산','사진 넣기'])+line(NAME,'대학 동기 5명 중 커피 살 사람 뽑기','margin-top:4px'));
const hPlan=home('smount','북한산 산행','D-7','10월 24일 토 — 25일 일, 1박 2일','회사 산악회 · 멤버 3명','새 여행 만들기',line(NAME,'회사 산악회 3명 중 커피 살 사람 뽑기','margin-top:16px'));
const hPast=home('bridge','여수 밤바다','','사진 37장, <span class="won">1,301,600원</span>','대학 동기 · 멤버 5명','새 여행 만들기',line(NAME,'대학 동기 5명 중 커피 살 사람 뽑기','margin-top:16px'));

/* 준비 */
const pills=(a,on)=>`<div class="pl">${a.map((x,i)=>`<span class="${on.includes(i)?'on':''}">${x}</span>`).join('')}</div>`;
const D2={roulette:'바늘에 걸리면 당첨',race:'꼴찌가 사요',ladder:'한 명씩 내려가요',draw:'한 장씩 열어 봐요'};
const lob=(c='',ds=D2)=>`<div class="lob ${c}">${G4.map(([g,l],i)=>`<div class="${i?'':'on'}">${art(g)}${i?'':`<svg class="ck" viewBox="0 0 24 24">${IC.check}</svg>`}<div class="b">${l}</div><div class="sm">${ds[g]}</div></div>`).join('')}</div>`;
D2.roulette='멈춘 칸의 사람이 사요';
const bar=(b,s)=>`<div class="startbar"><div class="sm">${s}</div><div class="long">${b}</div></div>`;
const prep=(o={})=>phone({hd:hdB,...o,body:`<div class="px"><div class="t">${NAME}</div><div class="where" style="margin-top:2px">커피나 점심 살 사람을 게임으로 뽑아요</div></div>${lob()}
<div class="ask"><div class="s">무엇을</div>${pills(['커피','점심','직접 입력'],[0])}</div>
<div class="ask" style="margin-top:14px"><div class="s">누가 <span class="m">5명</span></div><span class="sm">안 온 사람은 눌러서 빼요</span></div><div class="px" style="margin-top:2px">${pills(U,[0,1,2,3,4])}</div>
<div class="ask" style="margin-top:14px"><div class="s">몇 명이 사요?</div><div class="step"><i style="color:var(--dis)">−</i><span class="s">1명</span><i>+</i></div></div>`,bar:bar('룰렛 돌리기','커피 살 사람 1명, 5명 중에서')});
const OD={roulette:'10초 돌다 아슬아슬 멈춰요<br>최대 20명',race:'동물 친구들 역전 레이스, 꼴찌가 사요<br>최대 8명',ladder:'한 명씩 내려가요<br>최대 8명',draw:'한 장씩 두근두근 공개<br>최대 20명'};
const prepNow=phone({cls:'old',hd:hdB,body:`<div class="t c">내기 하기</div><div class="s c" style="margin-top:36px">어떤 게임으로 정할까요?</div>${lob('',OD)}<div class="s c" style="margin:40px 0 20px">무엇을 살까요?</div><div style="display:flex;justify-content:center">${pills(['커피','점심','직접 입력'],[0])}</div>`,bar:bar('시작','커피 살 사람 1명 · 룰렛 · 5명 참가')});
const result=phone({hd:hdB,body:`<div class="res" style="padding-top:150px"><div class="sm">룰렛, 5명 중 1명</div><div class="s" style="color:var(--muted);margin-top:10px">커피 살 사람</div><div class="big1" style="margin:10px 0 14px">민준</div><div class="b ac">민준님, 커피 부탁해요!</div><div class="sm" style="margin-top:8px">결과는 저장되지 않아요.</div></div>${long('확인','margin-top:44px')}<div class="c" style="margin-top:8px">${gb('설정 바꾸기')}${gb('한 번 더')}</div>`,bar:' '});

/* 펼침 */
const open=(l,r,hd,bar)=>`<div class="ph open day">${l}${r}<div class="stat"><span>2:40</span><i></i></div>${hd}${bar}<div class="home-ind"></div></div>`;
const oTrip=open(`<div class="lp" style="top:24px;bottom:88px">${im('aerial_t',740)}<div class="shade" style="height:110px"></div></div>`,`<div class="rp"><div class="sc" style="padding-top:94px">${trip(acts(A3,32)+line(NAME,'커피 살 사람 뽑는 게임','margin-left:32px;margin-right:32px'),32)}</div></div>`,`<div class="hd"><span class="onph">${ib('back')}</span><div class="r">${ib('more')}</div></div>`,nav('trips'));
const col=h=>`<div style="width:492px;margin:0 auto">${h}</div>`;
const oPrep=open('',`<div class="sc" style="padding-top:94px"><div style="padding:0 32px"><div class="t">${NAME}</div><div class="where" style="margin-top:2px">커피나 점심 살 사람을 게임으로 뽑아요</div></div><div style="padding:0 8px">${lob('four')}<div class="ask" style="margin-top:26px"><div class="s">무엇을</div>${pills(['커피','점심','직접 입력'],[0])}</div><div class="ask" style="margin-top:18px"><div class="s">누가 <span class="m">5명</span></div>${pills(U,[0,1,2,3,4])}</div><div class="px sm" style="text-align:right">안 온 사람은 눌러서 빼요</div><div class="ask" style="margin-top:18px"><div class="s">몇 명이 사요?</div><div class="step"><i style="color:var(--dis)">−</i><span class="s">1명</span><i>+</i></div></div></div></div>`,hdB,bar('룰렛 돌리기','커피 살 사람 1명, 5명 중에서'));

/* 이름 */
const N=[
['누가 쏠까?','추천','질문이라 바로 해 보고 싶고, 사는 사람을 뽑는다는 뜻이 이름에 들어 있어요. 말투가 가벼워서 아래에 설명 한 줄이 필요해요.','룰렛, 사다리로 커피 살 사람 뽑기','커피, 누가 쏠까?','커피 살 사람'],
['쏠 사람 뽑기','새 후보','설명이 없어도 뜻이 가장 분명해요. 대신 재미는 덜하고 메뉴 이름처럼 들려요.','룰렛, 사다리로 커피 살 사람 뽑기','커피 쏠 사람 뽑기','커피 쏠 사람'],
['한턱 뽑기','후보','사 준다는 느낌이 따뜻해요. 다만 사람이 아니라 음식을 뽑는 말로도 들려요.','룰렛, 사다리로 커피 살 사람 뽑기','커피 한턱 뽑기','커피 한턱 낼 사람'],
['복불복','후보','짧고 익숙한 예능 말이에요. 벌칙으로 들릴 수 있고, 사는 사람을 뽑는다는 뜻은 안 보여요.','룰렛, 사다리로 커피 살 사람 뽑기','커피 복불복','복불복 결과, 커피'],
['내기','지금','가장 짧지만 돈을 거는 말로 들리고, 줄 안에 있으면 눈에 안 띄어요.','룰렛, 사다리로 커피 살 사람 뽑기','내기 하기','커피 살 사람']];
const cmp=`<table class="cmp day" style="background:none"><tr><th>이름</th><th>여행 화면의 입구</th><th>들어간 화면 제목</th><th>결과 화면</th><th>어울리는지</th></tr>${N.map(n=>`<tr><td class="nmx">${n[0]}<span>${n[1]}, ${[...n[0].replace(/\s/g,'')].length}자</span></td><td><div class="cell">${line(n[0],n[3])}</div></td><td><div class="cell" style="width:318px;padding:0 24px"><div class="t len" data-n="${n[0]}">${n[0]=='내기'?'내기 하기':n[0]}</div><div class="where">커피나 점심 살 사람을 게임으로</div></div></td><td><div class="cell res" style="width:250px"><div class="b" style="color:var(--muted)">${n[5]}</div><div class="s" style="font-size:28px;line-height:36px;font-weight:600">민준</div><div class="sm ac">민준님, 커피 부탁해요!</div></div></td><td class="verd">${n[2]}</td></tr>`).join('')}</table>
<div style="position:absolute;visibility:hidden">${N.map(n=>`<span class="gb gl" style="padding:0" data-n="${n[0]}">${n[0]}</span>`).join('')}</div>`;

const board=(id,h,p,...s)=>`<section class="board" id="${id}"><h2>${h}</h2><p>${p}</p>${s.join('')}</section>`,set=(...a)=>`<div class="set">${a.join('')}</div>`;
document.getElementById('app').innerHTML=[
board('c1','여행 화면에서 어떻게 보이면 좋을까요?','커피나 점심 살 사람을 뽑는 게임의 입구예요. 세 가지 모두 노란 "지출 추가" 버튼보다는 조용합니다.',set(fig('가. 설명이 있는 한 줄 <span>추천. 이름과 하는 일을 같이 보여 줘요</span>',dA()),fig('나. 게임 네 칸 <span>누르면 그 게임이 골라진 채 열려요</span>',dB),fig('다. 그림이 붙은 버튼 줄 <span>다른 버튼과 똑같은 크기로 나란히</span>',dC))),
board('c2','이름을 바꾸면 이렇게 보여요','같은 자리에 이름만 바꿔 넣었어요.',cmp),
board('c3','지금과 추천안','지금은 작은 글자 네 개 중 하나라 지나치기 쉬워요. 추천안은 버튼 줄 바로 아래에 따로 둡니다.',set(fig('지금 <span>"내기"가 버튼 줄 가운데에 있음</span>',dNow),fig('추천, 가 <span>따로 한 줄, 게임 그림과 설명</span>',dA()))),
board('c4','홈 화면의 입구','지금은 여행 중에만 작은 글자로 보여요. 여행 전과 다녀온 뒤에도 같은 자리에 두는 안입니다.',set(fig('여행 중 <span>지출 추가 아래</span>',hLive),fig('여행 전 <span>지금은 안 보임, 새로 보이게</span>',hPlan),fig('다녀온 여행만 있을 때 <span>지금은 안 보임, 새로 보이게</span>',hPast))),
board('c5','들어가면 나오는 준비 화면','게임 네 개와 고를 것이 한 화면에 다 들어와요. 게임 그림은 지금 것 그대로입니다.',set(fig('지금 <span>아래로 내려야 다 보임</span>',prepNow),fig('새 안 <span>내리지 않고 바로 시작</span>',prep()),fig('결과 <span>지금 문구 그대로 어울려요</span>',result))),
board('c6','추천안을 밤과 큰 글자에서','왼쪽 둘은 밤, 오른쪽 둘은 글자를 1.3배로 키운 모습이에요.',set(fig('밤, 여행 화면 <span>그림 뒤에 밝은 판을 깔아요</span>',dA('night')),fig('밤, 준비 화면 <span>카드도 같은 판</span>',prep({th:'night'})),fig('큰 글자, 여행 화면 <span>한 줄 입구는 그대로 들어가요</span>',dA('day','xl')),fig('큰 글자, 준비 화면 <span>조금 내려야 다 보여요</span>',prep({cls:'xl'})))),
board('c7','추천안을 펼친 화면에서','펼치면 게임 네 개가 한 줄로 놓여요.',set(fig('펼침, 여행 화면',oTrip),fig('펼침, 준비 화면',oPrep))),
].join('');
