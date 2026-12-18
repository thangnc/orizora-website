import {
  Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three';
import { makeCrane } from './crane';

const depth = [2300, 1900, 1150, 610];
const clamp = (value:number) => Math.max(0, Math.min(1,value));
const ease = (value:number) => value*value*(3-2*value);

// Normalized screen coordinates keep each landing in the open part of its print.
const wideRoute = [[.668,.41,1], [.757,.323,.68], [.605,.42,.61], [.555,.30,.51]];
const tallRoute = [[.478,.604,1], [.647,.562,.78], [.344,.59,.71], [.247,.536,.56]];

export function createView(
  host:HTMLElement, sections:HTMLElement[], flyButton:HTMLButtonElement,
  showChapter:(index:number)=>void, fail:()=>void,
) {
  const names=sections.map(section=>section.id);
  const copies=sections.map(section=>section.querySelector<HTMLElement>('.copy')!);
  const canvas=document.createElement('canvas');
  // High-density displays already supersample the edges of the paper.
  const antialias=devicePixelRatio<1.5;
  const context=canvas.getContext('webgl2',{antialias,alpha:false});
  if(!context)throw new Error('WebGL unavailable');
  const renderer=new WebGLRenderer({canvas,context,antialias,alpha:false});
  const camera=new PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,1,5,3000);
  const scene=new Scene();
  const crane=makeCrane();
  const sheet=new PlaneGeometry();
  const loader=new TextureLoader();
  scene.add(crane.root);
  // The screen at distance 1000 is exactly 1000 units high. Place each print
  // on its own depth plane and let perspective supply the relative movement.
  const cuts=depth.map((distance,layer)=>names.map((_,index)=>{
    const mesh=new Mesh(sheet,new MeshBasicMaterial({transparent:true,depthWrite:false}));
    mesh.position.z=-distance;
    mesh.renderOrder=layer*names.length+index;
    scene.add(mesh);
    return mesh;
  }));
  let width=0, height=0, portrait:boolean|undefined, disposed=false;
  let generation=0, progress=0, mouseX=0, mouseY=0, targetX=0, targetY=0;
  let frame=0, last=0, launch=-Infinity;
  let ready=false;
  let target=0;
  let density=1.5, slowFrames=0;

  function draw(time:number) {
    frame=0;
    if (!ready || disposed || document.hidden) return;
    const elapsed=time-last;
    // Ignore gaps between interactions. Reduce fill cost for sustained slow frames.
    slowFrames=elapsed>33.5 && elapsed<160 ? slowFrames+1 : 0;
    if(slowFrames===6 && renderer.getPixelRatio()>1){
      density=1;
      renderer.setPixelRatio(density);
    }
    const dt=Math.min(48,elapsed);
    last=time;
    // Follow the native scroll without replaying individual wheel or touch events.
    // Bound each step so a stalled GPU cannot flip the wings in one frame.
    const gap=target-progress;
    const step=gap*(1-Math.exp(-dt/65));
    progress=Math.abs(gap)<.0005 ? target : progress+Math.max(-.072,Math.min(.072,step));
    const speed=1-Math.exp(-dt/145);
    mouseX+=(targetX-mouseX)*speed;
    mouseY+=(targetY-mouseY)*speed;
    const span=1000*width/height;
    const part=progress%1;
    const slide=Math.sin(part*Math.PI)**2;
    const bank=slide*Math.sin(progress*2*Math.PI);
    camera.position.set(mouseX*Math.min(16,span*.022)+bank*12,mouseY*10+slide*15,-slide*110);
    for(const [layer,meshes] of cuts.entries()){
      for(const [index,mesh] of meshes.entries()){
        const delta=progress-index;
        mesh.visible=Math.abs(delta)<1;
        if (!mesh.visible) continue;
        // Keep the outgoing sky opaque until its successor covers the frame.
        const cut=.5+(layer-1)*.065;
        const blend=ease(clamp((part-cut+.18)/.36));
        mesh.material.opacity=delta<0 ? blend : layer===0 ? 1 : 1-blend;
        mesh.visible=mesh.material.opacity>0;
        const scale=depth[layer]/1000;
        const printWidth=portrait?555:1600;
        const width=span*(1+100/printWidth);
        mesh.scale.set(width*scale,1100*scale,1);
        mesh.position.x=layer*delta*slide*18;
        // Keep the sun circular, anchored above the pagoda as the screen widens.
        if(layer===0){
          const texture=mesh.material.map!;
          const anchor=(printWidth*(portrait?.72:.764)+50)/(printWidth+100);
          texture.repeat.x=span/printWidth;
          texture.offset.x=anchor*(1-texture.repeat.x);
        }
      }
    }
    const bird=crane.root;
    const seconds=(time-launch)/1000;
    const pulse=seconds<2?Math.sin(seconds*Math.PI/2)**2:0;
    const flap=seconds<2 ? pulse*Math.sin(seconds*2*Math.PI) : 0;
    const route=portrait?tallRoute:wideRoute;
    const start=Math.floor(progress);
    const a=route[start], b=route[start+1] ?? a;
    const mix=(i:number)=>a[i]+(b[i]-a[i])*ease(part);
    const size=Math.min(portrait?.54:1.06,span*(portrait?.001:.00071))*mix(2);
    // The crane rides an arc in screen space while the landscape moves in depth.
    const x=mix(0)-slide*(portrait?.085:.095)+mouseX*.009;
    const y=mix(1)-slide*(portrait?.066:.09)-size*(pulse*.075+mouseY*.02);
    const distance=850+camera.position.z;
    const scale=size*(1+.17*pulse+.09*slide);
    bird.position.set(camera.position.x+(x-.5)*span*distance/1000, camera.position.y+(.5-y)*distance,-850);
    bird.scale.setScalar(scale*distance/1000);
    bird.rotation.set(.29+mouseY*.09+bank*.075,(portrait?.65:.2)+mouseX*.16+bank*.2,-.09+bank*.13+.08*flap);
    crane.pose(.79+.32*flap-.28*slide+.045*mouseY);
    renderer.render(scene,camera);
    if(!canvas.isConnected)host.append(canvas);
    showChapter(Math.round(progress));

    // A keyboard or touch activation must follow the crane, even between stops.
    flyButton.hidden=false;
    flyButton.style.left=x*100+'%';
    flyButton.style.top=(y-.078*scale)*100+'%';
    flyButton.style.width=Math.min(width*.8,scale*height*.48)+'px';
    flyButton.style.height=scale*height*.285+'px';
    copies.forEach((copy,i)=>{
      const delta=progress-i;
      const opacity=1-ease(clamp((Math.abs(delta)-.16)/.34));
      // The speaker and the caption always belong to the same rendered frame.
      sections[i].style.setProperty('--presence',String(opacity));
      copy.style.pointerEvents=opacity<.5?'none':'';
      copy.style.transform='translateY('+(-.12*delta*height)+'px)';
    });
    if(progress!==target || seconds<2 || Math.abs(targetX-mouseX)+Math.abs(targetY-mouseY)>.002) invalidate();
  }
  function invalidate(){
    if(!frame && !disposed) frame=requestAnimationFrame(draw);
  }
  async function load(tall:boolean) {
    const version=++generation;
    ready=false;
    flyButton.hidden=true;
    canvas.remove();
    try {
      await Promise.all(cuts.flatMap((meshes,layer)=>meshes.map(async(mesh,i)=>{
        const tex=await loader.loadAsync('/prints/'+names[i]+(tall?'-tall':'')+'-'+layer+'.webp');
        if(disposed || version!==generation){ tex.dispose(); return }
        tex.colorSpace=SRGBColorSpace;
        tex.generateMipmaps=false;
        mesh.material.map?.dispose();
        mesh.material.map=tex;
        mesh.material.needsUpdate=true;
      })));
      if(version!==generation || disposed) return;
      progress=target;
      ready=true;
      invalidate();
    } catch {
      if(!disposed && version===generation) fail();
    }
  }
  function resize(){
    width=host.clientWidth; height=host.clientHeight;
    if(!width || !height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,density,2000/Math.max(width,height)));
    renderer.setSize(width,height,false);
    if(portrait!==(width<=height)){
      portrait=width<=height;
      void load(portrait);
    }
    invalidate();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  const move=(e:PointerEvent)=>{
    if(e.pointerType==='touch' || e.buttons || e.target===flyButton)return;
    targetX=e.clientX/width*2-1;
    targetY=1-e.clientY/height*2;
    invalidate();
  };
  function reset(){targetX=targetY=0;invalidate()}
  function fly(){
    launch=performance.now();
    invalidate();
  }
  const listeners=new AbortController();
  const options={signal:listeners.signal};
  window.addEventListener('pointermove',move,options);
  document.addEventListener('pointerleave',reset,options);
  document.addEventListener('visibilitychange',invalidate,options);
  canvas.addEventListener('webglcontextlost',fail,options);

  return {
    fly,
    update(value:number){
      if(value===target)return;
      target=value;
      if(!canvas.isConnected)progress=value;
      invalidate();
    },
    dispose(){
      disposed=true;
      observer.disconnect();
      listeners.abort();
      cancelAnimationFrame(frame);
      canvas.remove();
      sections.forEach(section=>section.style.removeProperty('--presence'));
      copies.forEach(copy=>{copy.style.pointerEvents=""});
      for(const mesh of cuts.flat()){
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
      sheet.dispose();
      crane.dispose();
      renderer.dispose();
    },
  };
}
