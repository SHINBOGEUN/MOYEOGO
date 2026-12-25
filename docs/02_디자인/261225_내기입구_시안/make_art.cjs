// 승인된 게임 그림을 앱 부품(TripBetGameArt·AnimalCharacter)에서 그대로 SVG로 뽑아 art.js로 저장. 앱 코드는 읽기만 한다.
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'../../..'),ts=require(root+'/node_modules/typescript');
const cc=s=>s.replace(/[A-Z]/g,m=>'-'+m.toLowerCase());
const flat=x=>Array.isArray(x)?x.map(flat).join(''):x==null||x===false?'':String(x);
const css=s=>Object.entries(s||{}).map(([k,v])=>`${cc(k)}:${typeof v=='number'?v+'px':v}`).join(';');
const jsx=(t,p={})=>{const {children,style,...r}=p;if(typeof t=='function')return t(p);
 const a=Object.entries(r).map(([k,v])=>` ${k=='viewBox'?k:cc(k)}="${v}"`).join('');const st=style?` style="${css(style)}"`:'';return `<${t}${a}${st}>${flat(children)}</${t}>`};
const svg={__esModule:true,default:'svg',Circle:'circle',Ellipse:'ellipse',G:'g',Path:'path',Rect:'rect',Text:'text'};
const src=fs.readFileSync(root+'/src/theme/themes.ts','utf8'),theme={betSlices:JSON.parse(src.match(/betSlices: (\[[^\]]+\])/)[1].replace(/'/g,'"'))};
for(const m of src.matchAll(/^\s+(bet[A-Z]\w*): '([^']+)'/gm))theme[m[1]]??=m[2];
function load(f){const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:7,jsx:4}}).outputText;
 new Function('require','exports','module',js)(n=>n=='react'?{memo:f=>f}:n.includes('jsx-runtime')?{jsx,jsxs:jsx,Fragment:p=>flat(p.children)}:n=='react-native-svg'?svg:n=='react-native'?{View:'div'}:n.includes('ThemeContext')?{useTheme:()=>({theme})}:n.includes('AnimalCharacter')?load(root+'/src/components/characters/AnimalCharacter.tsx'):{},m.exports,m);return m.exports}
const {TripBetGameArt}=load(root+'/src/components/tripBet/TripBetGameArt.tsx');
const out={};for(const g of ['roulette','race','ladder','draw'])out[g]=jsx(TripBetGameArt,{game:g});
fs.writeFileSync(__dirname+'/art.js','// make_art.cjs가 만든 파일\nconst ART='+JSON.stringify(out)+';\n');console.log(Object.entries(out).map(([k,v])=>k+' '+v.length).join(', '));
