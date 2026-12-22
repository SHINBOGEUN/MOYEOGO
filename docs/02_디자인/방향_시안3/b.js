/* B. 봉고 */
(()=>{
const I='#16324F',Y='#FFC820',SKIN=['#F6C9A0','#FBD8B8','#EDBB90','#F9D2AE','#F3C49B'],SH=['#2F6FDE','#E8475F','#2A9A6A','#8A5AD0','#F2811D'],HA=['#2B2420','#3A2720','#1F1D24','#5A3423','#40281E'];
/* 얼굴: 중심 0,0 반지름 약 20 */
const hairBack=i=>[``,`<path d="M-23 14V-4a23 22 0 0 1 46 0v18q-6 6-12 2h-22q-6 4-12-2z" fill="${HA[1]}"/>`,``,`<circle cx="0" cy="-25" r="9" fill="${HA[3]}"/>`,`<g fill="${HA[4]}"><circle cx="-18" cy="-6" r="10"/><circle cx="18" cy="-6" r="10"/><circle cx="-19" cy="6" r="8"/><circle cx="19" cy="6" r="8"/></g>`][i];
const hair=i=>[
 `<path d="M-20-4a20 19 0 0 1 40 0z" fill="${SH[0]}"/><path d="M0-7h27q2 6-4 6H0z" fill="#1F55B8"/><path d="M-20-4h4v8q-4 0-4-4z" fill="${HA[0]}"/>`,
 `<path d="M-20 0a20 20 0 0 1 40 0q-8-2-11-9-10 9-29 9z" fill="${HA[1]}"/>`,
 `<path d="M-20-1Q-24-22-4-22q22-4 24 21-4-1-5-8-14 3-26-2-4 3-4 10z" fill="${HA[2]}"/><g fill="none" stroke="${I}" stroke-width="2"><circle cx="-7.5" cy="2" r="5.5"/><circle cx="7.5" cy="2" r="5.5"/><path d="M-2 2h4"/></g>`,
 `<path d="M-20 1a20 20 0 0 1 40 0q-10-1-20-13-10 12-20 13z" fill="${HA[3]}"/>`,
 `<g fill="${HA[4]}"><circle cx="-12" cy="-14" r="9"/><circle cx="0" cy="-18" r="10"/><circle cx="12" cy="-14" r="9"/></g>`][i];
const head=(i,s=1,x=0,y=0)=>`<g transform="translate(${x} ${y}) scale(${s})">${hairBack(i)}<circle r="20" fill="${SKIN[i]}"/><g fill="${I}"><circle cx="-7.5" cy="2" r="2.2"/><circle cx="7.5" cy="2" r="2.2"/></g><path d="M-5 9q5 5 10 0" stroke="${I}" stroke-width="2.2" fill="none" stroke-linecap="round"/><g fill="#F0846E" opacity=".55"><circle cx="-13" cy="8" r="3.2"/><circle cx="13" cy="8" r="3.2"/></g>${hair(i)}</g>`;
const face=(i,s=34)=>`<svg class="fa" width="${s}" height="${s}" viewBox="-30 -36 60 60" role="img" aria-label="${F[i].n}">${head(i,1,0,-4)}</svg>`;
const person=(i,x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 52v24M8 52v24" stroke="${I}" stroke-width="9" stroke-linecap="round"/><path d="M-18 58V34q0-14 18-14t18 14v24z" fill="${SH[i]}"/><path d="M-17 34l-6 18M17 34l6 18" stroke="${SH[i]}" stroke-width="8" stroke-linecap="round"/>${head(i)}</g>`;
/* 봉고 옆모습 340x180. 오른쪽이 앞 */
const van=(seats,drv=1)=>`<ellipse cx="170" cy="170" rx="160" ry="7" fill="#16324F" opacity=".25"/>
 <path d="M14 146V46Q14 14 46 14H236q22 0 34 18l26 44 26 10q10 4 10 16v44z" fill="${Y}"/>
 <path d="M14 84V46Q14 14 46 14H236q22 0 34 18l26 44 4 8z" fill="#fff"/>
 <g fill="#A9D5EC"><path id="w1" d="M28 76V44q0-14 14-14h60v46z"/><path d="M110 30h84v46h-84z"/><path d="M204 30h28q14 0 22 12l20 34h-70z"/></g>
 <svg x="28" y="24" width="166" height="52" viewBox="28 24 166 52">${[[48,62],[84,62],[130,62],[172,62]].map((p,k)=>seats[k]==null?`<path d="M${p[0]-13} 80V60q0-8 13-8t13 8v20z" fill="#6E9DB8"/>`:`<path d="M${p[0]-16} 92q0-14 16-14t16 14z" fill="${SH[seats[k]]}"/><g data-seat="${seats[k]}">${head(seats[k],.86,p[0],p[1])}</g>`).join('')}</svg>
 ${drv==null?`<path d="M212 76V60q0-7 11-7t11 7v16z" fill="#6E9DB8"/>`:`<svg x="204" y="26" width="72" height="50" viewBox="204 26 72 50">${head(drv,.82,230,62)}</svg>`}
 <path d="M102 26v50h8V26zM194 26v50h10V26z" fill="#fff"/>
 <path d="M106 84v62M199 84v62" stroke="#D89F00" stroke-width="2"/><path d="M180 98h12M212 98h12" stroke="${I}" stroke-width="4" stroke-linecap="round"/>
 <text x="32" y="122" font-family="Do Hyeon" font-size="27" fill="${I}">모여Go</text>
 <path d="M306 100h26v14h-20q-6 0-6-6z" fill="#fff"/><path d="M8 140h326q4 0 4 5t-4 5H8q-4 0-4-5t4-5z" fill="${I}"/>
 <g class="wh"><circle cx="72" cy="150" r="22" fill="${I}"/><circle cx="72" cy="150" r="9" fill="#fff"/><path d="M72 143v14M65 150h14" stroke="${I}" stroke-width="2.5"/></g><g class="wh"><circle cx="264" cy="150" r="22" fill="${I}"/><circle cx="264" cy="150" r="9" fill="#fff"/><path d="M264 143v14M257 150h14" stroke="${I}" stroke-width="2.5"/></g>`;
const sign=(t,s,cls='')=>`<span class="sign ${cls}"><b>${t}</b>${s?`<small>${s}</small>`:''}</span>`;
/* 창밖 풍경 사진 (직접 그린 그림) */
const V={
 sea:`<rect width="160" height="110" fill="#F7B98B"/><circle cx="116" cy="44" r="15" fill="#FFF1C9"/><path d="M0 60q30-22 60-4t50-6 50 6v20H0z" fill="#7C6C9C"/><rect y="66" width="160" height="44" fill="#3E6FA8"/><path d="M12 66h136" stroke="#fff" stroke-width="3"/><path d="M44 30v44M112 30v44" stroke="#fff" stroke-width="4"/><path d="M44 32 12 66M44 32l34 34M112 32 78 66M112 32l36 34M44 32 28 66M44 32l17 34M112 32 95 66M112 32l18 34" stroke="#fff" stroke-width="1.3"/><path d="M100 80h32M20 92h40M84 98h24" stroke="#F9D9A8" stroke-width="2.5" stroke-linecap="round"/>`,
 beach:`<rect width="160" height="110" fill="#9ED8F0"/><circle cx="34" cy="26" r="11" fill="#fff"/><path d="M0 50h160v30H0z" fill="#1F86B5"/><path d="M0 74q20-9 40 0t40 0 40 0 40 0v36H0z" fill="#fff"/><path d="M0 82q20-9 40 0t40 0 40 0 40 0v28H0z" fill="#F1D9A4"/><path d="M118 98 126 62" stroke="#fff" stroke-width="3"/><path d="M98 66q28-24 54 8z" fill="#E8475F"/><path d="M112 62q14-9 24 5" stroke="#fff" stroke-width="5" fill="none"/>`,
 oreum:`<rect width="160" height="110" fill="#CFEBD9"/><path d="M0 74 58 30h22l80 46v34H0z" fill="#6FA8A0"/><path d="M0 84q50-26 96 0t64-6v32H0z" fill="#4C9A56"/><g fill="#8597E8"><circle cx="16" cy="98" r="13"/><circle cx="42" cy="104" r="12"/><circle cx="134" cy="100" r="14"/></g><g fill="#F3B5D4"><circle cx="66" cy="102" r="11"/><circle cx="110" cy="105" r="11"/></g>`,
 tomb:`<rect width="160" height="110" fill="#FBE3E8"/><path d="M0 80q38-46 76 0 32-34 84 0v30H0z" fill="#8BBF62"/><path d="M0 90h160v20H0z" fill="#6FA64C"/><path d="M128 0q-20 20-60 22" stroke="#6B4636" stroke-width="5" fill="none"/><g fill="#F59DB6"><circle cx="66" cy="22" r="13"/><circle cx="88" cy="14" r="14"/><circle cx="110" cy="22" r="15"/><circle cx="134" cy="10" r="19"/><circle cx="152" cy="28" r="15"/></g>`,
 snow:`<rect width="160" height="110" fill="#BFD6EA"/><path d="M0 70 44 26l34 34 30-26 52 44v32H0z" fill="#8AA7C6"/><path d="M44 26l-15 15 9 4 7-6 9 7 6-4zM108 34l-11 10 8 5 6-4 8 5 4-3z" fill="#fff"/><path d="M0 86q60-18 160 0v24H0z" fill="#fff"/><path d="M26 98l12-32 12 32zM120 100l10-26 10 26z" fill="#2E6A5A"/>`,
 cafe:`<rect width="160" height="110" fill="#F4D9A8"/><path d="M18 12h124v56H18z" fill="#7FC4DE"/><path d="M18 50q40-12 124 0v18H18z" fill="#2E86AE"/><path d="M80 12v56M18 12h124v56H18z" stroke="#fff" stroke-width="5" fill="none"/><path d="M0 84h160v26H0z" fill="#9A5B34"/><path d="M52 66h26v12q0 10-10 10h-6q-10 0-10-10zM96 62h16l-3 26H99z" fill="#fff"/><path d="M98 70h12l-2 16h-8z" fill="#5A3423"/>`,
 crab:`<rect width="160" height="110" fill="#2A4A66"/><ellipse cx="80" cy="60" rx="62" ry="38" fill="#fff"/><ellipse cx="80" cy="60" rx="48" ry="28" fill="#DDE8EE"/><g stroke="#C4471D" stroke-width="5" stroke-linecap="round" fill="none"><path d="M60 62 42 60M61 69l-17 5M66 76l-12 9M100 62l18-2M99 69l17 5M94 76l12 9M64 52 52 42M96 52l12-10"/></g><ellipse cx="80" cy="64" rx="24" ry="17" fill="#D9531F"/><path d="M54 44q-14-6-5-19l5 8 7-6q3 13-7 17zM106 44q14-6 5-19l-5 8-7-6q-3 13 7 17z" fill="#D9531F"/><circle cx="73" cy="55" r="2.5" fill="#16324F"/><circle cx="87" cy="55" r="2.5" fill="#16324F"/><circle cx="24" cy="20" r="14" fill="#F2811D"/><circle cx="140" cy="94" r="14" fill="#6FA64C"/>`};
const shot=(k,l)=>`<span class="win"><svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${l} 사진">${V[k]}</svg></span>`;
window.SCENES=V;
const cloud=(x,y,s)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 20q0-12 12-12Q16-4 30-2q12 1 14 12 14-2 14 10z" fill="#fff"/>`;
const flag=`<svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><path d="M8 4v34" stroke="#16324F" stroke-width="4" stroke-linecap="round"/><path d="M10 6h24l-6 8 6 8H10z" fill="#E8475F"/></svg>`;
/* 여행 길 좌표 */
const rows=[];let yy=20;DAYS.forEach((d,di)=>{rows.push({day:di,y:yy});yy+=62;EX.filter(e=>e.d===di).forEach(e=>{const ph={crab:'crab',coffee:'cafe',cable:'sea'}[e.k];rows.push({e,ph,y:yy});yy+=ph?206:112});});const LEN=yy+30;
const stops=rows.filter(r=>r.e);const X=i=>i%2?70:34;
const road=(()=>{let d=`M52 -10`,px=52,py=-10;stops.forEach((r,i)=>{const x=X(i),y=r.y+34,m=(py+y)/2;d+=` C${px} ${m} ${x} ${m} ${x} ${y}`;px=x;py=y});const m=(py+LEN)/2;return d+` C${px} ${m} 52 ${m} 52 ${LEN}`})();
const out=new Set();
const sendersLeft=()=>[0,3,4].filter(f=>TX.some((t,i)=>t.f===f&&!out.has(i)));
const scene=()=>{const s=sendersLeft(),got=[0,3,4].filter(f=>!s.includes(f));
 return `<svg viewBox="0 0 390 300" width="100%" role="img" aria-label="차에 남은 사람 ${s.length}명">
 <rect width="390" height="300" fill="#BFE4F7"/>${cloud(20,22,1)}${cloud(300,14,.8)}<path d="M0 150q80-50 160-10t230-20v90H0z" fill="#8CC98A"/><rect y="196" width="390" height="30" fill="#E3E7EA"/><rect y="222" width="390" height="78" fill="#4B5763"/><path d="M0 288h390" stroke="#FFD84A" stroke-width="5" stroke-dasharray="34 22"/>
 <g transform="translate(6 84) scale(.76)">${van([null,s.includes(4)?4:null,s.includes(3)?3:null,s.includes(0)?0:null],null)}</g>
 ${person(2,298,146,.86)}${person(1,350,146,.86)}
 ${got.map((f,k)=>`<g class="hop">${person(f,40+k*62,206,.86)}</g>`).join('')}</svg>`};
PLAN.b={icons:'fill',
story:'친구들이 한 차를 타고 다니는 앱입니다. 쓴 돈은 길 위의 정류장이 되고, 정산은 돈을 보낸 사람부터 차에서 내리는 것으로 끝납니다.',
home:()=>`<div class="sc"><svg viewBox="0 0 390 400" width="100%" aria-hidden="true"><rect width="390" height="400" fill="#BFE4F7"/><circle cx="330" cy="76" r="26" fill="#FFF0B0"/>${cloud(24,96,1.1)}${cloud(196,58,.8)}
 <path d="M0 236q50-52 108-22t96-14 186 30v60H0z" fill="#8CC98A"/><rect y="250" width="390" height="70" fill="#3C8FC2"/><path d="M200 262h70M40 274h50M300 280h60" stroke="#BFE4F7" stroke-width="3" stroke-linecap="round"/>
 <path d="M0 252h390" stroke="#fff" stroke-width="5"/><path d="M296 178v80M296 180 214 250M296 180l82 70M296 180l-44 70M296 180l44 70" stroke="#fff" stroke-width="3" fill="none"/>
 <path d="M52 196v124" stroke="#8b97a1" stroke-width="7"/><rect y="306" width="390" height="94" fill="#4B5763"/><rect y="306" width="390" height="6" fill="#E3E7EA"/><path d="M0 388h390" stroke="#FFD84A" stroke-width="5" stroke-dasharray="34 22"/></svg>
 <h1>느린거북이</h1><div class="onpole">${sign('여수','2박 3일')}</div>
 <button class="ride" data-go="trip" aria-label="여수 여행 열기"><svg viewBox="0 0 340 180">${van([4,3,2,0],1)}</svg></button></div>
 <div class="tar">${PLAN.b.fin?`<p>모두 돈을 보냈어요</p><div><strong><small>여수 여행</small>정산 완료</strong><button class="cta" data-go="trip">여행 보기</button></div>`:`<p>아직 세 명이 돈을 안 보냈어요</p><div><strong><small>내가 받을 돈</small>${won(57000)}</strong><button class="cta" data-go="settle">정산 보기</button></div>`}</div>
 <section><h2>다음 여행</h2><div class="next"><div class="nt">${sign('태백','12월 19일')}<button class="lnk" data-say="이번 시안에는 없는 화면이에요">빈자리에 친구 태우기</button></div><div class="seats">${[1,2,0,4].map(i=>`<div>${face(i,52)}<span>${F[i].n}</span></div>`).join('')}<div class="empty"><i></i><span>빈자리</span></div></div></div></section>
 <section><h2>지나온 곳</h2><div class="past">${[...(PLAN.b.fin?[['sea','여수','10월, 사진 48장']]:[]),['beach','강릉','8월, 사진 62장'],['oreum','제주','6월, 사진 131장'],['tomb','경주','4월, 사진 40장'],['snow','평창','2월, 사진 27장']].map(p=>`<div>${shot(p[0],p[1])}<b>${p[1]}</b><span>${p[2]}</span></div>`).join('')}</div></section>`,
trip:()=>`<div class="thead">${back('여행 길','home')}<div class="ti">${sign('여수','10월 16일부터 3일')}<div class="tot"><p>모두 쓴 돈</p><strong>${won(TOTAL)}</strong></div></div></div>
 <div class="way" style="height:${LEN}px"><svg width="120" height="${LEN}" viewBox="0 0 120 ${LEN}" aria-hidden="true"><path d="${road}" stroke="#fff" stroke-width="42" fill="none"/><path id="rd" d="${road}" stroke="#4B5763" stroke-width="35" fill="none"/><path d="${road}" stroke="#FFD84A" stroke-width="3" stroke-dasharray="13 10" fill="none"/>${stops.map((r,i)=>`<path d="M${X(i)+20} ${r.y+34}H122" stroke="#8b97a1" stroke-width="4"/>`).join('')}<g id="car"><rect x="-14" y="-23" width="28" height="46" rx="8" fill="${Y}" stroke="${I}" stroke-width="2.5"/><path d="M-9 9h18l-2 7H-7zM-9-14H9v14H-9z" fill="#fff"/><path d="M-9 9h18l-2 7H-7z" fill="#A9D5EC"/></g></svg>
 ${rows.map(r=>r.e?`<button class="stop" style="top:${r.y}px" data-say="${r.e.t}, 한 사람에 ${won(r.e.w/r.e.p.length)}씩"><span class="l1"><b>${r.e.t}</b><strong>${won(r.e.w)}</strong></span><span class="l2">${iga(r.e.by)} 냈어요</span><span class="rid">${r.e.p.map(i=>face(i,31)).join('')}</span>${r.ph?shot(r.ph,r.e.t):''}</button>`:`<h2 class="dday" style="top:${r.y}px">${DAYS[r.day]} <span>${DATES[r.day]}</span></h2>`).join('')}</div>
 <div class="end">${flag}<p>여기서 다 내렸어요</p></div><div class="acts"><button class="cta" data-go="settle">정산 보기</button><button class="sub" data-go="game">내기 한 판</button></div>`,
settle:()=>`${back('여수 정산','trip')}<div class="bsc">${scene()}</div><div class="tar flat"><h2 id="b-say">세 명이 아직 차에 있어요</h2><p id="b-sub">돈을 보내면 차에서 내려요. ${NAIVE}번 보낼 것을 네 번으로 줄였어요.</p></div>
 <div class="list">${TX.map((t,i)=>`<div class="tx" data-i="${i}">${face(t.f,46)}<div><strong>${won(t.w)}</strong><span>${iga(t.f)} ${F[t.t].n}에게</span></div><button aria-pressed="false">보냄 확인</button></div>`).join('')}</div>
 <div class="acts"><button class="cta" id="b-ask">송금 요청 보내기</button></div>`,
game:()=>`${back('내기','trip')}${gameKinds('달리기')}<h2 class="q">꼴찌가 커피 사기</h2><div class="track">${F.map((f,i)=>`<div class="lane"><span class="nm">${f.n}</span><svg class="kart" data-i="${i}" viewBox="0 0 74 66" width="74" height="66" aria-hidden="true"><path d="M4 56V44q0-5 6-5h42q12 0 18 10v7z" fill="${SH[i]}"/>${head(i,.72,34,26)}<path d="M12 46h44" stroke="#fff" stroke-width="3"/><circle cx="18" cy="57" r="8" fill="${I}"/><circle cx="54" cy="57" r="8" fill="${I}"/><circle cx="18" cy="57" r="3" fill="#fff"/><circle cx="54" cy="57" r="3" fill="#fff"/></svg></div>`).join('')}<i class="fin"></i></div><p class="res" role="status">다 같이 출발선에 섰어요</p><div class="acts"><button class="cta" id="b-go">출발</button></div>`,
init:{
 trip(p){const sc=p.querySelector('.scroll'),r=p.querySelector('#rd'),c=p.querySelector('#car'),L=r.getTotalLength();
  const f=()=>{const t=Math.min(1,sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight||900));const at=60+(L-90)*t,a=r.getPointAtLength(at),b=r.getPointAtLength(at+2);c.setAttribute('transform',`translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI-90})`)};sc.addEventListener('scroll',f,{passive:true});f()},
 settle(p){out.clear();const up=()=>{const s=sendersLeft(),n=s.length;p.querySelector('.bsc').innerHTML=scene();p.querySelector('#b-say').textContent=n?`${['','한','두','세'][n]} 명이 아직 차에 있어요`:'모두 내렸어요. 정산 완료';p.querySelector('#b-sub').textContent=n?`돈을 보내면 차에서 내려요. ${NAIVE}번 보낼 것을 네 번으로 줄였어요.`:'여수 여행이 지나온 곳에 들어갔어요.';p.querySelector('#b-ask').textContent=n?'송금 요청 보내기':'지나온 곳 보러 가기';setDone(!n)};up();
  p.querySelectorAll('.tx button').forEach((b,i)=>b.onclick=()=>{const on=!out.has(i);on?out.add(i):out.delete(i);b.setAttribute('aria-pressed',on);b.textContent=on?'확인됨':'보냄 확인';up()});
  const ask=p.querySelector('#b-ask');ask.onclick=()=>{if(out.size===TX.length){view='home';mark()}else toast(ask,'송금 요청을 보냈어요')}},
 game(p){const k=[...p.querySelectorAll('.kart')],go=p.querySelector('#b-go'),res=p.querySelector('.res');let run=0;
  go.onclick=()=>{if(run)return;run=1;go.textContent='달리는 중';const max=k[0].parentElement.clientWidth-74-50-24;const pos=k.map(()=>0),sp=k.map(()=>.8+Math.random()*.4),done=[];let last=performance.now();
   const step=t=>{const dt=Math.min(40,t-last);last=t;k.forEach((e,i)=>{if(pos[i]>=1)return;if(Math.random()<.05)sp[i]=.6+Math.random()*.9;pos[i]=Math.min(1,pos[i]+dt/3400*sp[i]);if(pos[i]>=1)done.push(i);e.style.transform=`translate(${pos[i]*max}px,${Math.sin(t/45+i)*1.5}px)`});
    if(done.length<4)requestAnimationFrame(step);else{const l=[0,1,2,3,4].find(i=>!done.includes(i))??done[4];res.textContent=`커피는 ${iga(l)} 삽니다`;go.textContent='다시 달리기';run=0}};requestAnimationFrame(step)}}
}};
})();
