/* 세 안이 함께 쓰는 가상 데이터와 화면 틀 */
const F=[{n:'민재'},{n:'서윤'},{n:'도현'},{n:'하린'},{n:'지우',guest:true}];
const ME=1;
const DAYS=['금요일','토요일','일요일'], DATES=['10월 16일','10월 17일','10월 18일'];
const EX=[
 {d:0,t:'렌터카',by:1,w:180000,p:[0,1,2,3,4],k:'car'},
 {d:0,t:'게장 정식',by:2,w:95000,p:[0,1,2,3,4],k:'crab'},
 {d:0,t:'바다 앞 숙소',by:2,w:300000,p:[0,1,2,3,4],k:'stay'},
 {d:1,t:'언덕 카페',by:3,w:32000,p:[1,2,3,4],k:'coffee'},
 {d:1,t:'해상 케이블카',by:4,w:68000,p:[0,2,3,4],k:'cable'},
 {d:2,t:'휴게소 간식',by:0,w:24000,p:[0,2,4],k:'snack'}];
const TOTAL=EX.reduce((s,e)=>s+e.w,0);
/* 낸 돈 - 써야 할 돈 → 큰 금액부터 맞춰 송금 목록을 만든다 */
const TX=(()=>{const b=F.map(()=>0);EX.forEach(e=>{b[e.by]+=e.w;e.p.forEach(i=>b[i]-=e.w/e.p.length)});
 const out=[];const deb=b.map((v,i)=>({i,v:-v})).filter(x=>x.v>0).sort((x,y)=>y.v-x.v),cre=b.map((v,i)=>({i,v})).filter(x=>x.v>0).sort((x,y)=>y.v-x.v);
 deb.forEach(d=>cre.forEach(c=>{const w=Math.min(d.v,c.v);if(w>0){out.push({f:d.i,t:c.i,w});d.v-=w;c.v-=w}}));return out})();
const NAIVE=EX.reduce((s,e)=>s+e.p.filter(i=>i!==e.by).length,0);
const won=n=>n.toLocaleString('ko-KR')+'원';
const iga=i=>F[i].n+((F[i].n.charCodeAt(1)-44032)%28?'이':'가');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const PLAN={}; let plan='a',view='home';

const IC={
 fill:{
  모임:'<path d="M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8.5 0a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.400ZM1 20c0-4 3-7 7-7s7 3 7 7H1Zm15.5 0H23c0-3.6-2.6-6.2-6-6.2-.7 0-1.3.1-1.9.3 1 1.6 1.5 3.6 1.4 5.900Z"/>',
  여행:'<path d="M9 2h6a2 2 0 0 1 2 2v3h1a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3v1h-3v-1H9v1H6v-1a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3h1V4a2 2 0 0 1 2-2Zm.5 2.500V7h5V4.500h-5Z"/>',
  홈:'<path d="M12 2 1.5 11H4v10h6v-6h4v6h6V11h2.500L12 2Z"/>',
  지도:'<path d="M12 1.500A7.5 7.5 0 0 0 4.5 9c0 5.5 7.5 13.5 7.5 13.500S19.5 14.5 19.5 9A7.5 7.5 0 0 0 12 1.500Zm0 10.300a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.600Z"/>',
  친구:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM8.5 8A1.5 1.5 0 1 1 8.5 11 1.5 1.5 0 0 1 8.5 8Zm7 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM6.5 13.500h11a5.5 5.5 0 0 1-11 0Z"/>'},
 line:{
  모임:'<circle cx="8" cy="8" r="3.5"/><circle cx="16.5" cy="9" r="2.7"/><path d="M1.5 20c0-4 3-6.5 6.5-6.500s6.5 2.5 6.5 6.500M17 14.500c3 0 5 2 5.5 5"/>',
  여행:'<path d="M4 8h16v12H4zM9 8V4h6v4M9 8v12M15 8v12"/>',
  홈:'<path d="M2.5 11.5 12 3l9.5 8.500M5 10v11h14V10M10 21v-6h4v6"/>',
  지도:'<path d="M12 22S5 15 5 9.500a7 7 0 0 1 14 0C19 15 12 22 12 22Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  친구:'<circle cx="12" cy="12" r="9.5"/><path d="M8 14.500c2 3 6 3 8 0M8.5 9v1M15.5 9v1"/>'}};
function tabs(on,kind){return `<nav class="tabs" aria-label="하단 메뉴">`+['모임','여행','홈','지도','친구'].map(t=>`<button data-tab="${t}" class="${t===on?'on':''}${t==='지도'?' off':''}" ${t==='지도'?'aria-disabled="true"':''}><svg viewBox="0 0 24 24" aria-hidden="true" ${kind==='line'?'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"':'fill="currentColor"'}>${IC[kind][t]}</svg>${t==='지도'?'지도 준비 중':t}</button>`).join('')+`</nav>`}
const back=(t,to)=>`<div class="head"><button class="back" data-go="${to}" aria-label="뒤로"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m15 4-8 8 8 8"/></svg></button><h1>${t}</h1></div>`;
function toast(el,msg){const p=el.closest('.phone');let t=p.querySelector('.toast');if(!t){t=document.createElement('div');t.className='toast';t.setAttribute('role','status');p.append(t)}t.textContent=msg;requestAnimationFrame(()=>t.classList.add('on'));clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2200)}
const NAMES={home:'홈',trip:'여행 상세',settle:'정산 결과',game:'내기'};
function render(){
 const P=PLAN[plan];P.fin=false;const st=document.getElementById('stage');
 document.body.dataset.plan=plan;
 st.innerHTML=Object.keys(NAMES).map(v=>`<section class="slot" data-slot="${v}"><h2>${NAMES[v]}</h2><div class="phone ${plan} ${plan}-${v}"><div class="scroll">${P[v]()}</div>${tabs(v==='home'?'홈':'여행',P.icons)}</div></section>`).join('');
 document.getElementById('story').textContent=P.story;
 Object.keys(NAMES).forEach(v=>P.init&&P.init[v]&&P.init[v](st.querySelector(`[data-slot=${v}] .phone`)));
 fit();mark();
}
function mark(){document.querySelectorAll('[data-plan]').forEach(b=>b.tagName==='BUTTON'&&b.setAttribute('aria-pressed',b.dataset.plan===plan));
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));
 document.querySelectorAll('.slot').forEach(s=>s.classList.toggle('on',s.dataset.slot===view));
 history.replaceState(null,'','#'+plan+'-'+view);
 const P=PLAN[plan];if(P.shown)P.shown(view)}
/* 정산을 다 끝내면 홈도 끝난 상태로 바꾼다 */
function setDone(on){const P=PLAN[plan];if(!!P.fin===on)return;P.fin=on;const s=document.querySelector('[data-slot=home] .scroll');if(s){s.innerHTML=P.home();s.scrollTop=0}}
function fit(){const st=document.getElementById('stage');const z=innerWidth>900?Math.min(1,(innerWidth-80-84)/(390*4)):1;st.querySelectorAll('.slot').forEach(s=>s.style.zoom=z)}
function boot(){
 const m=location.hash.match(/^#([abc])-(\w+)$/);if(m&&NAMES[m[2]]){plan=m[1];view=m[2]}
 addEventListener('resize',fit);
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.plan){plan=d.plan;render()}
  else if(d.view){view=d.view;mark()}
  else if(d.go){view=d.go;mark()}
  else if(d.say)toast(b,d.say)
  else if(d.tab){if(d.tab==='홈'||d.tab==='여행'){view=d.tab==='홈'?'home':'trip';mark()}else toast(b,d.tab==='지도'?'다녀온 곳을 지도로 보는 기능을 준비하고 있어요':'이번 시안에는 없는 화면이에요')}
 });
 render();
}
