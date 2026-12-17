import { installSound } from './sound';

const root=document.documentElement;
const host=document.querySelector<HTMLElement>('.stage')!;
const sections=[...document.querySelectorAll('main section')];
const names=sections.map(section=>section.id);
const labels=['Dawn at the lake','Across the river','The summit bell'];
const copies=document.querySelectorAll<HTMLElement>('.copy');
const arrows=document.querySelectorAll<HTMLAnchorElement>('.arrows a');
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

installSound(document.querySelector('#sound')!);

function position() {
  const y=window.scrollY;
  const start=sections[1].getBoundingClientRect().top+y;
  const end=sections[2].getBoundingClientRect().top+y;
  progress=Math.min(2,Math.max(0,y<start ? y/start : 1+(y-start)/(end-start)));
  const index=Math.round(progress);
  root.style.setProperty('--progress',((1+progress)/3*100)+'%');
  if(current!==index){
    current=index;
    root.classList.toggle('dark',index===2);
    document.querySelector('#number')!.textContent='0'+(index+1);
    document.querySelector('[aria-live]')!.textContent=labels[index];
    arrows[0].href='#'+names[(index+2)%3];
    arrows[1].href='#'+names[(index+1)%3];
    explore.href=arrows[1].href;
    explore.classList.toggle('back',index===2);
    explore.querySelector('span')!.textContent=index===2?'Back to start':'Scroll to explore';
  }
  if(view) view.update(progress);
}

function release(){
  fly.hidden=true;
  view?.dispose();
  view=undefined;
  copies.forEach(copy=>{copy.style.opacity='';copy.style.translate=''});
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
    view=createView(host,names,fallback,()=>{fly.hidden=false;move()});
    position();
  } catch {fallback()}
}

function move(){
  position();
  // As the camera advances, keep the outgoing heading on its patch of sky.
  if(!view || !host.childElementCount)return;
  copies.forEach((copy,i)=>{
    const delta=progress-i;
    copy.style.opacity=String(Math.max(0,1-Math.abs(delta)*2.45));
    copy.style.translate='0 '+(delta*host.clientHeight*.88)+'px';
  });
}

function layout(){
  root.classList.remove('reading');
  const expanded=parseFloat(getComputedStyle(root).fontSize)>=24
    || sections.some(section=>section.clientHeight>innerHeight+2)
    || header.scrollWidth>innerWidth || document.querySelector('nav')!.scrollWidth>innerWidth;
  root.classList.toggle('reading',expanded);
  if(expanded)root.style.setProperty('--top',header.getBoundingClientRect().bottom+32+'px');
  if(expanded!==reading){
    reading=expanded;
    void configure();
  }
  move();
}
fly.onclick=()=>view?.fly();
motion.onclick=()=>{paused=!paused;void configure()};
forcedColors.onchange=()=>void configure();
reduced.onchange=()=>{paused=reduced.matches || Boolean(saveData);void configure()};
window.addEventListener('scroll',move,{passive:true});
window.addEventListener('resize',layout);
const observer=new ResizeObserver(layout);
copies.forEach(copy=>observer.observe(copy));
window.addEventListener('keydown',e=>{
  if(reading || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    arrows[e.key==='ArrowRight'?1:0].click();
  }
});
window.addEventListener('pagehide',()=>{generation++;release()});
window.addEventListener('pageshow',e=>{if(e.persisted)void configure()});
layout();
requestAnimationFrame(()=>requestAnimationFrame(()=>void configure()));
