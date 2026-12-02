// Smoke test runtime: stubba il DOM, esegue lo <script> di index.html e chiama tutte le viste + openSheet su ogni brano.
// Uso: node tests/smoke.js  (da qualsiasi cartella)
const fs=require('fs');
const path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const body=h.match(/<script>([\s\S]*?)<\/script>/)[1];

function makeEl(){
  const el={
    style:new Proxy({},{get:()=>'',set:()=>true}), dataset:{}, attributes:{},
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    children:[], childNodes:[], firstChild:null, parentNode:null,
    innerHTML:'', outerHTML:'', content:{firstChild:null}, textContent:'', value:'', checked:false, scrollLeft:0, scrollWidth:0, clientWidth:300, offsetWidth:300, offsetHeight:300,
    appendChild(c){return c}, append(){}, prepend(){}, insertBefore(c){return c}, insertAdjacentHTML(){},
    setAttribute(k,v){this.attributes[k]=v}, getAttribute(k){return this.attributes[k]??null}, removeAttribute(){}, hasAttribute(){return false},
    addEventListener(){}, removeEventListener(){}, dispatchEvent(){return true},
    querySelector(){return makeEl()}, querySelectorAll(){return []},
    closest(){return makeEl()}, matches(){return false}, contains(){return false},
    getBoundingClientRect(){return {top:0,left:0,width:300,height:300,bottom:300,right:300}},
    getContext(){return {fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},createLinearGradient(){return {addColorStop(){}}},save(){},restore(){},translate(){},rotate(){},scale(){}}},
    focus(){}, blur(){}, click(){}, remove(){}, scrollIntoView(){}, scrollTo(){}, cloneNode(){return makeEl()}, replaceChildren(){}
  };
  return el;
}
const doc={
  createDocumentFragment(){return makeEl()},
  getElementById(){return makeEl()}, querySelector(){return makeEl()}, querySelectorAll(){return []},
  createElement(){return makeEl()}, createElementNS(){return makeEl()}, createTextNode(){return makeEl()},
  addEventListener(){}, removeEventListener(){}, body:makeEl(), head:makeEl(), documentElement:makeEl(),
  getElementsByClassName(){return []}, getElementsByTagName(){return []}
};
global.document=doc;
global.window=global; global.addEventListener=global.addEventListener||(()=>{}); global.removeEventListener=global.removeEventListener||(()=>{});
global.localStorage={_d:{},getItem(k){return this._d[k]??null},setItem(k,v){this._d[k]=String(v)},removeItem(k){delete this._d[k]}};
global.location={hash:'',href:'http://x/',search:'',pathname:'/'};
global.history={replaceState(){},pushState(){}};
global.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
global.Audio=function(){return {play(){return Promise.resolve()},pause(){},addEventListener(){}, removeEventListener(){},load(){},currentTime:0,duration:0,paused:true,volume:1}};
global.requestAnimationFrame=cb=>{return 0};
global.cancelAnimationFrame=()=>{};
global.getComputedStyle=()=>new Proxy({},{get:()=>''});
global.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
global.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
global.MutationObserver=class{observe(){}disconnect(){}};
global.scrollTo=()=>{};
global.navigator={userAgent:'node',clipboard:{writeText(){return Promise.resolve()}}};
global.addEventListener=()=>{};
global.fetch=()=>Promise.resolve({json:()=>Promise.resolve({}),text:()=>Promise.resolve('')});

const fails=[];
function report(where,e){fails.push(where+': '+(e&&e.message||e));}

const smoke=`
;(function(){
  const views=['render','renderFlow','renderMood','renderFeatured','renderShelves','renderTagbar','renderStats','renderTimeline','renderLezioni','renderGlossario','renderInfo','renderCostellazione','newQuiz'];
  for(const fn of views){ try{ if(typeof eval(fn)==='function') eval(fn)(); }catch(e){ report(fn,e); } }
  try{
    if(typeof BRANI!=='undefined' && typeof openSheet==='function'){
      for(let i=0;i<BRANI.length;i++){ try{ openSheet(i); if(typeof closeModal==='function') closeModal(); }catch(e){ report('openSheet#'+i+' ('+(BRANI[i]&&BRANI[i].titolo)+')',e); if(report.__n=(report.__n||0)+1, report.__n>5) break; } }
      report.__ok='openSheet x'+BRANI.length;
    }
  }catch(e){ report('openSheet-loop',e); }
  try{ if(typeof moodGrad==='function'){ const seen={}; BRANI.forEach(b=>(b.mood||[]).forEach(m=>{ if(!seen[m]){seen[m]=1; moodGrad(m);} })); } }catch(e){ report('moodGrad',e); }
})();
`;
try{
  new Function('report', body+smoke)(report);
}catch(e){
  report('TOP-LEVEL/init', e);
}
if(fails.length){ console.log('FAIL ('+fails.length+'):'); fails.forEach(f=>console.log('  - '+f)); process.exit(1); }
else console.log('runtime smoke OK — tutte le viste + openSheet su tutti i brani senza eccezioni');
