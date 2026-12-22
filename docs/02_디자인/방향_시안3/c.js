/* C. 다섯 가닥 */
(()=>{
const S=['#2B55D6','#E33E30','#F2AB00','#0B9A78','#C23A92'],I='#1B2547',NS='http://www.w3.org/2000/svg';
/* 팔찌 무늬: 여행마다 간 사람의 색과 무늬 규칙이 다르다 */
const PT={chev:(c,r,m)=>Math.floor((c+Math.abs(r-m))/2),dia:(c,r,m)=>Math.floor((Math.abs(c%14-7)+Math.abs(r-m))/2),stripe:(c,r)=>Math.floor((c+r)/2),zig:(c,r)=>Math.floor((Math.abs(c%12-6)+r)/2),x:(c,r,m)=>Math.floor(Math.abs(Math.abs(c%16-8)-Math.abs(r-m)*1.5)/2)};
const weave=(w,rows,who,pt,sw=9,sh=9)=>{let o='';const m=(rows-1)/2,n=Math.ceil(w/sw);for(let c=0;c<n;c++)for(let r=0;r<rows;r++){const col=S[who[PT[pt](c,r,m)%who.length]],up=r<=m;const x=c*sw+sw/2,y=r*sh+sh/2+1;o+=`<rect x="${(x-sw*.62).toFixed(1)}" y="${(y-sh*.36).toFixed(1)}" width="${(sw*1.24).toFixed(1)}" height="${(sh*.74).toFixed(1)}" rx="${(sh*.37).toFixed(1)}" fill="${col}" transform="rotate(${up?34:-34} ${x} ${y})"/>`}return o};
const bandS=(who,pt,rows=7,l='')=>`<svg class="bd" viewBox="0 0 390 ${rows*9+2}" width="100%" role="img" aria-label="${l}"><rect width="390" height="${rows*9+2}" fill="${I}"/>${weave(390,rows,who,pt)}</svg>`;
const ALL=[0,1,2,3,4];
const half=()=>{const H=119;let o='';const ys=[30,78,126,174,222];
 ALL.forEach(i=>{const y0=18+i*21;o+=`<path class="ls" fill="none" d="M176 ${y0}C230 ${y0+(i%2?26:-22)} 236 ${ys[i]+(i%2?-34:30)} 316 ${ys[i]}" stroke="#fff" stroke-width="12"/><path class="ls" fill="none" d="M176 ${y0}C230 ${y0+(i%2?26:-22)} 236 ${ys[i]+(i%2?-34:30)} 316 ${ys[i]}" stroke="${S[i]}" stroke-width="7"/><text x="328" y="${ys[i]+6}" font-family="Gowun Dodum" font-size="17" fill="${I}">${F[i].n}</text>`});
 return `<svg viewBox="0 0 390 250" width="100%" role="img" aria-label="아직 다 엮이지 않은 여수 팔찌"><g transform="translate(0 0)">${o}<rect width="186" height="${H}" fill="${I}"/><svg width="190" height="${H}">${weave(180,13,ALL,'dia')}</svg></g></svg>`};
/* 여행 화면: 친구별 세로 실 */
const PX=i=>26+i*32,rows=[];let y=34;DAYS.forEach((d,di)=>{rows.push({day:di,y});y+=di?72:58;EX.filter(e=>e.d===di).forEach(e=>{rows.push({e,y:y+36});y+=106})});const LEN=y+16;
const strands=()=>{const kn=rows.filter(r=>r.e);const path=i=>{let d=`M${PX(i)} 0`;kn.forEach(k=>{if(!k.e.p.includes(i))return;const kx=PX(k.e.by),x=PX(i),yy=k.y,off=(i-k.e.by)*3;if(i===k.e.by)return;d+=`V${yy-42}C${x} ${yy-18} ${kx+off} ${yy-24} ${kx+off} ${yy}C${kx+off} ${yy+24} ${x} ${yy+18} ${x} ${yy+42}`});return d+`V${LEN}`};
 return ALL.map(i=>`<path d="${path(i)}" stroke="#fff" stroke-width="9" fill="none"/><path d="${path(i)}" stroke="${S[i]}" stroke-width="5" fill="none"/>`).join('')+kn.map(k=>{const x=PX(k.e.by),c=S[k.e.by];return `<g transform="translate(${x} ${k.y})"><circle r="16" fill="#fff"/><circle r="13" fill="${c}"/><path d="M-9-5Q0 3 9-5M-10 2q10 8 20 0" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`}).join('')};
/* 정산: 한 올에 만 원 */
const SY=[58,176,286],SI=[0,3,4],GEO=TX.map((t,i)=>({n:Math.round(t.w/10000)}));
const L0={0:0,3:0,4:0},R0={2:0,1:0};const Rb={2:116,1:286};
const sum=(k,v)=>TX.reduce((s,t,i)=>s+(t[k]===v?GEO[i].n:0),0);
TX.forEach((t,i)=>{const g=GEO[i];g.y0=SY[SI.indexOf(t.f)]-sum('f',t.f)*1.7+L0[t.f]*3.4;L0[t.f]+=g.n;g.y1=Rb[t.t]-sum('t',t.t)*1.7+R0[t.t]*3.4;R0[t.t]+=g.n;g.s=Array.from({length:g.n},(_,k)=>[Math.sin(k*2.3+i)*34,Math.cos(k*1.7+i*2)*34])});
const pd=(i,k,q)=>{const g=GEO[i],a=g.y0+k*3.4+1.7,b=g.y1+k*3.4+1.7,s=g.s[k];return `M76 ${a.toFixed(1)}C${(170).toFixed(0)} ${(a+s[0]*q).toFixed(1)} 220 ${(b+s[1]*q).toFixed(1)} 314 ${b.toFixed(1)}`};
const done=new Set();
PLAN.c={icons:'line',
story:'친구마다 실 한 가닥을 가집니다. 함께 쓴 돈에서 실이 만나고, 모두 보내면 여행마다 무늬가 다른 팔찌가 하나 완성됩니다.',
home:()=>`<div class="ch"><p>느린거북이</p><h1>${PLAN.c.fin?'여수 팔찌를<br>다 엮었어요':'여수 팔찌를<br>마저 엮어 주세요'}</h1></div><button class="now" data-go="trip" aria-label="여수 여행 열기">${PLAN.c.fin?bandS(ALL,'dia',13,'완성된 여수 팔찌'):half()}</button>
 <div class="due">${PLAN.c.fin?`<div><p>주고받을 돈이 없어요</p><strong>정산 완료</strong></div><button class="cta" data-go="trip">여행 보기</button>`:`<div><p>정산에서 받을 돈</p><strong>${won(57000)}</strong></div><button class="cta" data-go="settle">정산 보기</button>`}</div>
 <section><h2>엮은 팔찌</h2>${[['강릉','8월',[0,1,3,4],'chev','사진 62장'],['제주','6월',ALL,'x','사진 131장'],['경주','4월',[1,2,3],'zig','사진 40장'],['평창','2월',[0,1,2,4],'stripe','사진 27장']].map(b=>`<button class="old" data-say="이번 시안에는 없는 화면이에요">${bandS(b[2],b[3],7,b[0]+' 팔찌')}<span class="on"><b>${b[0]}</b><span>${b[1]}, ${b[2].length===5?'다섯이 모두':b[2].map(i=>F[i].n).join(' ')}</span><span class="r">${b[4]}</span></span></button>`).join('')}</section>`,
trip:()=>`${back('여수','home')}<div class="tsum"><p>10월 16일부터 18일까지, 총무 서윤</p><strong>${won(TOTAL)}</strong><p>실이 만난 곳이 함께 쓴 돈이에요. 매듭 색은 돈을 낸 사람이에요.</p></div>
 <div class="names">${F.map((f,i)=>`<span style="left:${PX(i)}px">${f.n}</span>`).join('')}</div>
 <div class="loom" style="height:${LEN}px"><svg width="180" height="${LEN}" aria-hidden="true">${strands()}</svg>${rows.map(r=>r.e?`<button class="k" style="top:${r.y-38}px" data-say="${r.e.t}, 한 사람에 ${won(r.e.w/r.e.p.length)}씩"><b>${r.e.t}</b><strong>${won(r.e.w)}</strong><span>${iga(r.e.by)} 냄, ${r.e.p.length===5?'모두 함께':r.e.p.length+'명 함께'}</span></button>`:`<h2 style="top:${r.y+2}px">${DAYS[r.day]} <span>${DATES[r.day]}</span></h2>`).join('')}</div>
 <section class="ph"><h2>사진 48장</h2><div class="pics">${['sea','crab','cafe'].map((k,i)=>`<svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" role="img" aria-label="여행 사진">${SCENES[k]}</svg>`).join('')}</div></section>
 <div class="acts"><button class="cta" data-go="settle">정산 보기</button><button class="sub" data-go="game">내기 한 판</button></div>`,
settle:()=>`${back('여수 정산','trip')}<div class="sh"><h2 id="c-say">네 번 보내면 다 엮여요</h2><p id="c-sub">실 한 올이 만 원이에요. 보내면 느슨한 실이 팽팽해져요.</p></div>
 <svg class="flow" viewBox="0 0 390 336" width="100%" role="img" aria-label="누가 누구에게 보내는지 보여 주는 실 그림">${TX.map((t,i)=>GEO[i].s.map((_,k)=>`<path data-t="${i}" data-k="${k}" d="${pd(i,k,1)}" stroke="${S[t.f]}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`).join('')).join('')}
 ${SI.map((f,k)=>{const h=sum('f',f)*3.4+6;return `<rect x="68" y="${SY[k]-h/2}" width="8" height="${h}" rx="4" fill="${I}"/><text x="58" y="${SY[k]+6}" text-anchor="end" class="nn">${F[f].n}</text>`}).join('')}
 ${[2,1].map(r=>{const h=sum('t',r)*3.4+6;return `<rect x="314" y="${Rb[r]-h/2}" width="8" height="${h}" rx="4" fill="${I}"/><text x="332" y="${Rb[r]+6}" class="nn">${F[r].n}</text>`}).join('')}</svg>
 <div class="list">${TX.map((t,i)=>`<div class="tx"><i style="background:${S[t.f]}"></i><div><strong>${won(t.w)}</strong><span>${iga(t.f)} ${F[t.t].n}에게</span></div><button aria-pressed="false">보냄 확인</button></div>`).join('')}</div>
 <div class="fb">${bandS(ALL,'dia',9,'완성된 여수 팔찌')}</div><div class="acts"><button class="cta" id="c-ask">송금 요청 보내기</button></div>`,
game:()=>`${back('내기','trip')}${gameKinds('사다리')}<h2 class="q">커피 누가 살까?</h2><div class="lad"><div class="tops">${F.map((f,i)=>`<button data-i="${i}" style="--s:${S[i]}"><span>${f.n}</span></button>`).join('')}</div><svg viewBox="0 0 390 330" width="100%" id="lad" aria-hidden="true"></svg><div class="bots"></div></div><p class="res" role="status">이름을 누르면 실이 내려가요</p><div class="acts"><button class="cta" id="c-all">모두 내려보내기</button><button class="sub" id="c-re">다시 걸기</button></div>`,
init:{
 trip(p){const n=p.querySelector('.names');},
 settle(p){done.clear();const q=TX.map(()=>1);p.querySelectorAll('.tx button').forEach((b,i)=>b.onclick=()=>{const on=!done.has(i);on?done.add(i):done.delete(i);b.setAttribute('aria-pressed',on);b.textContent=on?'확인됨':'보냄 확인';
   const ps=p.querySelectorAll(`[data-t="${i}"]`),a=q[i],z=on?0:1,t0=performance.now();const st=t=>{const u=calm?1:Math.min(1,(t-t0)/520),e=1-Math.pow(1-u,3)*Math.cos(u*9);q[i]=a+(z-a)*e;ps.forEach((x,k)=>x.setAttribute('d',pd(i,k,q[i])));if(u<1)requestAnimationFrame(st)};requestAnimationFrame(st);
   const n=TX.length-done.size;p.querySelector('#c-say').textContent=n===4?'네 번 보내면 다 엮여요':n?`${['','한','두','세'][n]} 번 더 보내면 다 엮여요`:'여수 팔찌를 다 엮었어요';p.querySelector('#c-sub').textContent=n?'실 한 올이 만 원이에요. 보내면 느슨한 실이 팽팽해져요.':'정산이 끝났어요. 엮은 팔찌에서 다시 볼 수 있어요.';p.classList.toggle('fin',!n);setDone(!n);p.querySelector('#c-ask').textContent=n?'송금 요청 보내기':'엮은 팔찌 보러 가기';if(!n)setTimeout(()=>{const s=p.querySelector('.scroll');s.scrollTo({top:s.scrollHeight,behavior:calm?'auto':'smooth'})},450)});
  const ask=p.querySelector('#c-ask');ask.onclick=()=>{if(done.size===TX.length){view='home';mark()}else toast(ask,'송금 요청을 보냈어요')}},
 game(p){const sv=p.querySelector('#lad'),bots=p.querySelector('.bots'),res=p.querySelector('.res'),LX=i=>39+i*78;let rung,lose;
  const deal=()=>{rung=[];let pv=-1;for(let k=0;k<10;k++){let c;do c=Math.floor(Math.random()*4);while(c===pv);pv=c;rung.push({c,y:24+k*31})}lose=Math.floor(Math.random()*5);
   sv.innerHTML=`<g stroke="#CDD5E3" stroke-width="5" fill="none" stroke-linecap="round">${ALL.map(i=>`<path d="M${LX(i)} 0V330"/>`).join('')}${rung.map(r=>`<path d="M${LX(r.c)} ${r.y}q39 12 78 0"/>`).join('')}</g><g id="tr"></g>`;bots.innerHTML=ALL.map(i=>`<span class="${i===lose?'lo':''}">${i===lose?'커피':'통과'}</span>`).join('');res.textContent='이름을 누르면 실이 내려가요'};
  const go=i=>{if(sv.querySelector(`[data-r="${i}"]`))return;let c=i,d=`M${LX(c)} 0`;rung.forEach(r=>{if(r.c===c){d+=`V${r.y}q39 12 78 0`;c++}else if(r.c+1===c){d+=`V${r.y}q-39 12 -78 0`;c--}});d+='V330';const e=document.createElementNS(NS,'path');e.setAttribute('d',d);e.dataset.r=i;e.setAttribute('style',`stroke:${S[i]};stroke-width:7;fill:none;stroke-linecap:round;stroke-linejoin:round`);sv.querySelector('#tr').append(e);const L=e.getTotalLength();if(!calm)e.animate([{strokeDasharray:L,strokeDashoffset:L},{strokeDasharray:L,strokeDashoffset:0}],{duration:1300,easing:'ease-in-out'});if(c===lose)setTimeout(()=>res.textContent=`커피는 ${iga(i)} 삽니다`,calm?0:1300)};
  p.querySelectorAll('.tops button').forEach(b=>b.onclick=()=>go(+b.dataset.i));p.querySelector('#c-all').onclick=()=>ALL.forEach(i=>setTimeout(()=>go(i),i*160));p.querySelector('#c-re').onclick=deal;deal()}
}};
})();
