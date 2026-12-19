import { installSound } from './sound';

const root=document.documentElement;
const host=document.querySelector<HTMLElement>('.stage')!;
const sections=[...document.querySelectorAll<HTMLElement>('main section')];
const footer=document.querySelector<HTMLElement>('footer')!;
const nav=document.querySelector('nav')!;
const stops=[...sections,footer];
const copies=document.querySelectorAll<HTMLElement>('.copy');
const explore=document.querySelector<HTMLAnchorElement>('.explore')!;
const motion=document.querySelector<HTMLButtonElement>('#motion')!;
const fly=document.querySelector<HTMLButtonElement>('.fly')!;
const header=document.querySelector('header')!;
const forcedColors=matchMedia('(forced-colors: active)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const saveData=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
let view:ReturnType<typeof import('./scene').createView> | undefined;
let current=-1, progress=0;
let paused=reduced.matches || Boolean(saveData);
let generation=0;
let reading=false;

const pageTurn=installSound(document.querySelector('#sound')!);
let epilogue=false;

function showChapter(index:number) {
  if(current!==index){
    current=index;
    const section=sections[index];
    root.classList.toggle('dark',section.id==='night');
    document.querySelector('#chapter')!.textContent=section.dataset.label!;
    document.querySelector('#place')!.textContent=section.dataset.place!;
    const title=section.querySelector('h1,h2')!.textContent!.trim();
    const speaker=section.querySelector('figcaption')!.textContent;
    const line=section.querySelector('blockquote')!.textContent;
    document.querySelector('[aria-live]')!.textContent=title+'. '+speaker+'. '+line;
    pageTurn?.();
    explore.href='#'+stops[index+1].id;
    explore.querySelector('span')!.textContent=index===sections.length-1?'Epilogue':'Scroll to explore';
  }
}

function position() {
  const y=Math.max(0,window.scrollY);
  const last=sections.length-1;
  const offsets=sections.map(section=>section.offsetTop);
  const from=offsets.reduce((index,offset,i)=>offset<=y?i:index,0);
  progress=from>=last ? last : from+(y-offsets[from])/(offsets[from+1]-offsets[from]);
  // While the canvas is visible, the rendered frame controls the chapter.
  if(!host.firstElementChild)showChapter(Math.round(progress));
  const closing=Math.max(0,innerHeight+y-footer.offsetTop);
  const inEpilogue=closing>=innerHeight/2;
  if(epilogue!==inEpilogue){
    epilogue=inEpilogue;
    pageTurn?.();
  }
  nav.style.opacity=String(Math.max(0,1-closing/80));
  nav.inert=closing>=80;
  root.style.setProperty('--closing-shift',-closing+'px');
  header.inert=!reading && closing>header.offsetTop+header.offsetHeight;
  fly.inert=closing>innerHeight*.4;
  view?.update(progress);
}

function release(){
  fly.hidden=true;
  view?.dispose();
  view=undefined;
  showChapter(Math.round(progress));
  copies.forEach(copy=>{copy.style.transform=''});
}

function fallback(){
  release();
  motion.hidden=true;
  root.classList.add('still');
}

async function configure(){
  const id=++generation;
  release();
  root.classList.toggle('still',paused);
  motion.classList.toggle('paused',paused);
  const label=paused?'Enable motion':'Pause motion';
  motion.setAttribute('aria-label',label);
  motion.title=label;
  motion.hidden=false;
  if(reading || forcedColors.matches)return fallback();
  if(paused)return;
  try {
    const { createView }=await import('./scene');
    if(id!==generation)return;
    view=createView(host,sections,fly,showChapter,fallback);
    position();
  } catch {fallback()}
}

function layout(){
  root.classList.remove('reading');
  const expanded=parseFloat(getComputedStyle(root).fontSize)>=24
    || sections.some((section,i)=>{
      // Fixed captions don't contribute to the section's intrinsic height.
      const style=getComputedStyle(section);
      return copies[i].offsetHeight+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)>innerHeight+2;
    })
    || header.scrollWidth>innerWidth || nav.scrollWidth>innerWidth;
  root.classList.toggle('reading',expanded);
  if(expanded)root.style.setProperty('--top',header.getBoundingClientRect().bottom+32+'px');
  if(expanded!==reading){
    reading=expanded;
    void configure();
  }
  position();
}
fly.onclick=()=>view?.fly();
motion.onclick=()=>{paused=!paused;void configure()};
forcedColors.onchange=()=>void configure();
reduced.onchange=()=>{paused=reduced.matches || Boolean(saveData);void configure()};
window.addEventListener('scroll',position,{passive:true});
window.addEventListener('resize',layout);
const observer=new ResizeObserver(layout);
copies.forEach(copy=>observer.observe(copy));
window.addEventListener('keydown',e=>{
  if(reading || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    const index=nav.inert?sections.length:current;
    const target=index+(e.key==='ArrowRight'?1:-1);
    if(stops[target])location.hash=stops[target].id;
  }
});
window.addEventListener('pagehide',()=>{generation++;release()});
window.addEventListener('pageshow',e=>{if(e.persisted)void configure()});
layout();
requestAnimationFrame(()=>requestAnimationFrame(()=>void configure()));
