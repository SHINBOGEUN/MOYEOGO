/* 여행내기_예시의 모닥불 친구 8종(같은 저장소 코드 복사) */
const CRIT=[{n:'너구리',c:'#8D939C',d:'#5E646C',b:'#EEE9DF'},{n:'토끼',c:'#FFFFFF',d:'#B9C0C6',b:'#FFE0E8'},{n:'곰',c:'#9A6A43',d:'#6E4A2D',b:'#EBCDA4'},{n:'여우',c:'#E0763A',d:'#A9501F',b:'#FFF4E6'},
  {n:'펭귄',c:'#2A3F57',d:'#162536',b:'#FFFFFF'},{n:'개구리',c:'#79B85A',d:'#4F8A39',b:'#E4F3C8'},{n:'고양이',c:'#E8C46A',d:'#B8913A',b:'#FFF6DC'},{n:'오리',c:'#F4D35E',d:'#C99E22',b:'#FFF8D8'}];
function critter(kind,col,face='normal',pose=0){ // viewBox 40×46
  const K=CRIT[kind],D='#2B1D14',L=pose?[[22,40,5,4],[13,41,5,6]]:[[13,40,5,4],[22,41,5,6]],ay=pose?[-2,2]:[2,-2];
  let s=L.map(([x,y,w,h])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.4" fill="${K.d}"/>`).join('');
  s+=`<ellipse cx="9.5" cy="${33+ay[0]}" rx="3" ry="4" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><ellipse cx="30.5" cy="${33+ay[1]}" rx="3" ry="4" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/>`;
  s+=`<ellipse cx="20" cy="35" rx="9.5" ry="8" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><ellipse cx="20" cy="36.5" rx="5.5" ry="5" fill="${K.b}"/>`;
  s+=`<rect x="10" y="26" width="20" height="4.5" rx="2.2" fill="${col}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/><rect x="23.5" y="28" width="4" height="7" rx="1.5" fill="${col}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>`;
  const ears=[`<circle cx="10.5" cy="7.5" r="4.2" fill="${K.d}"/><circle cx="29.5" cy="7.5" r="4.2" fill="${K.d}"/>`,
    `<ellipse cx="14" cy="3" rx="3.6" ry="9" transform="rotate(-10 14 3)" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><ellipse cx="26" cy="3" rx="3.6" ry="9" transform="rotate(10 26 3)" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><ellipse cx="14" cy="3" rx="1.6" ry="6" transform="rotate(-10 14 3)" fill="${K.b}"/><ellipse cx="26" cy="3" rx="1.6" ry="6" transform="rotate(10 26 3)" fill="${K.b}"/>`,
    `<circle cx="10" cy="8" r="5" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><circle cx="30" cy="8" r="5" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><circle cx="10" cy="8" r="2.4" fill="${K.b}"/><circle cx="30" cy="8" r="2.4" fill="${K.b}"/>`,
    `<path d="M8 13L10 0L18 7Z" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><path d="M32 13L30 0L22 7Z" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><path d="M10 3L10.6 0.5L12.5 2.5Z" fill="${D}"/><path d="M30 3L29.4 .5L27.5 2.5Z" fill="${D}"/>`,
    '',`<circle cx="13.5" cy="7" r="5.6" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><circle cx="26.5" cy="7" r="5.6" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/>`,
    `<path d="M8.5 12L10 0.5L17.5 6Z" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><path d="M31.5 12L30 .5L22.5 6Z" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/><path d="M10.5 8L11 3.5L14.5 6Z" fill="#F4B4C0"/><path d="M29.5 8L29 3.5L25.5 6Z" fill="#F4B4C0"/>`,
    `<path d="M19 4.5Q18 0 21.5 1Q19.5 2 21 4.5" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/>`][kind];
  s+=ears+`<circle cx="20" cy="16" r="12" fill="${K.c}" stroke="${K.d}" stroke-width=".8"/>`;
  s+=['<ellipse cx="20" cy="15.5" rx="11" ry="4.6" fill="#4A4F57"/><ellipse cx="20" cy="21" rx="4.6" ry="3.2" fill="'+K.b+'"/><ellipse cx="20" cy="19.3" rx="1.6" ry="1.1" fill="'+D+'"/>',
    '<ellipse cx="20" cy="20" rx="1.4" ry="1" fill="#F08AA0"/>',
    `<ellipse cx="20" cy="20.5" rx="5" ry="4" fill="${K.b}"/><ellipse cx="20" cy="18.8" rx="1.8" ry="1.2" fill="${D}"/>`,
    `<path d="M9 17Q13 25 20 22Q27 25 31 17Q27 21 20 19Q13 21 9 17Z" fill="${K.b}"/><ellipse cx="20" cy="19" rx="1.6" ry="1.1" fill="${D}"/>`,
    `<ellipse cx="20" cy="17.5" rx="9" ry="8.6" fill="${K.b}"/><path d="M17.5 19.5L22.5 19.5L20 22.5Z" fill="#F08A24"/>`,
    '',`<ellipse cx="20" cy="19.5" rx="1.3" ry=".9" fill="#F08AA0"/><path d="M9 19L4 18M9 21L4 22M31 19L36 18M31 21L36 22" stroke="${K.d}" stroke-width=".7"/>`,
    `<ellipse cx="20" cy="21" rx="6" ry="3" fill="#F08A24" stroke="#C4661A" stroke-width=".6"/>`][kind];
  const [ex1,ex2,ey]=kind===5?[13.5,26.5,7]:[15.5,24.5,15];
  if(kind===5)s+=`<circle cx="${ex1}" cy="${ey}" r="3.4" fill="#fff"/><circle cx="${ex2}" cy="${ey}" r="3.4" fill="#fff"/>`;
  const dot=(x)=>`<circle cx="${x}" cy="${ey}" r="1.9" fill="${kind===0?'#111':D}"/><circle cx="${x-.6}" cy="${ey-.6}" r=".6" fill="#fff"/>`;
  const mouth=kind===4||kind===7?'':null,my=kind===5?22:23;
  if(face==='first')s+=`<path d="M${ex1-1.8} ${ey+1}Q${ex1} ${ey-1.6} ${ex1+1.8} ${ey+1}M${ex2-1.8} ${ey+1}Q${ex2} ${ey-1.6} ${ex2+1.8} ${ey+1}" stroke="${D}" stroke-width="1.4" fill="none" stroke-linecap="round"/>${mouth===''?'':`<path d="M16.5 ${my-1.5}Q20 ${my+3} 23.5 ${my-1.5}Z" fill="${D}"/>`}<path d="M34 1l1 2.4 2.5.3-1.9 1.6.6 2.5-2.2-1.3-2.2 1.3.6-2.5-1.9-1.6 2.5-.3z" fill="#F3C94E" stroke="#B8913A" stroke-width=".5"/>`;
  else if(face==='tired')s+=`<path d="M${ex1-1.8} ${ey}H${ex1+1.8}M${ex2-1.8} ${ey}H${ex2+1.8}" stroke="${D}" stroke-width="1.4" stroke-linecap="round"/>${mouth===''?'':`<path d="M17 ${my}q1 -1 2 0q1 1 2 0q1 -1 2 0" stroke="${D}" stroke-width="1.1" fill="none"/>`}<path d="M33 7q2 3 0 4.5q-2 -1.5 0 -4.5z" fill="#7FC8F0" stroke="#4A9BC8" stroke-width=".5"/>`;
  else if(face==='last')s+=dot(ex1)+dot(ex2)+`<ellipse cx="${ex1}" cy="${ey+3.6}" rx="1" ry="1.8" fill="#7FC8F0"/><ellipse cx="${ex2}" cy="${ey+3.6}" rx="1" ry="1.8" fill="#7FC8F0"/>${mouth===''?'':`<path d="M17.5 ${my+1}Q20 ${my-1.5} 22.5 ${my+1}" stroke="${D}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`}`;
  else if(face==='push')s+=dot(ex1)+dot(ex2)+`<path d="M${ex1-2.5} ${ey-4}L${ex1+2} ${ey-2.6}M${ex2+2.5} ${ey-4}L${ex2-2} ${ey-2.6}" stroke="${D}" stroke-width="1.3" stroke-linecap="round"/>${mouth===''?'':`<ellipse cx="20" cy="${my}" rx="1.7" ry="1.5" fill="${D}"/>`}<path d="M2 30v8M5 33v7M35 30v8M38 33v7" stroke="rgba(255,255,255,.9)" stroke-width="1.2" stroke-linecap="round"/>`;
  else s+=dot(ex1)+dot(ex2)+(mouth===''?'':`<path d="M17.5 ${my-1}Q20 ${my+1.2} 22.5 ${my-1}" stroke="${D}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`);
  return s;
}
function critSVG(kind,col,face,pose,w){return `<svg width="${w}" height="${w*46/40}" viewBox="0 0 40 46">${critter(kind,col,face,pose)}</svg>`}
