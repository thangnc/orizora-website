async function decode(ctx:AudioContext, file:string) {
  const response=await fetch('/audio/'+file);
  if(!response.ok)throw new Error('Audio unavailable');
  return ctx.decodeAudioData(await response.arrayBuffer());
}

// Create the audio graph and request both clips only after a user gesture.
function createPlayer() {
  const ctx=new AudioContext();
  const level=ctx.createGain();
  level.gain.value=0;
  level.connect(ctx.destination);
  let theme:Promise<AudioBuffer> | undefined;
  let playing=false;
  let turn:AudioBuffer | undefined;
  let paper:AudioBufferSourceNode | undefined;
  let revision=0, timer=0;

  async function play() {
    const id=++revision;
    clearTimeout(timer);
    const resumed=ctx.resume();
    if(!theme){
      theme=decode(ctx,'kagemichi.mp3');
      // A missing effect should never interrupt the music.
      void decode(ctx,'page-turn.mp3').then(buffer=>{turn=buffer}).catch(()=>{});
    }
    try {
      const [buffer]=await Promise.all([theme,resumed]);
      if(id!==revision)return;
      if(!playing){
        const music=ctx.createBufferSource();
        music.buffer=buffer;
        music.loop=true;
        // The export repeats its first 300 ms after a 37.05 s crossfaded
        // phrase. Loop inside that overlap to skip MP3 padding at both ends.
        music.loopStart=.08;
        music.loopEnd=37.13;
        const gain=ctx.createGain();
        gain.gain.value=.30;
        music.connect(gain).connect(level);
        music.start(0,music.loopStart);
        playing=true;
      }
      level.gain.setTargetAtTime(1,ctx.currentTime,.12);
    } catch(error) {
      if(!playing)theme=undefined;
      if(id===revision)throw error;
    }
  }

  function pause(immediate:boolean) {
    ++revision;
    clearTimeout(timer);
    paper?.stop();
    paper=undefined;
    const suspend=()=>{ void ctx.suspend().catch(()=>{}) };
    if(immediate){
      level.gain.setValueAtTime(0,ctx.currentTime);
      suspend();
    } else {
      level.gain.setTargetAtTime(0,ctx.currentTime,.012);
      timer=window.setTimeout(suspend,80);
    }
  }

  function pageTurn() {
    if(!turn || paper || !playing || ctx.state!=='running')return;
    const source=ctx.createBufferSource();
    source.buffer=turn;
    source.connect(level);
    paper=source;
    source.onended=()=>{if(paper===source)paper=undefined};
    source.start();
  }
  return {play,pause,pageTurn};
}

export function installSound(button:HTMLButtonElement) {
  if(!window.AudioContext)return;
  let player:ReturnType<typeof createPlayer> | undefined;
  let enabled=false;

  function toggle(on:boolean) {
    enabled=on;
    button.setAttribute('aria-pressed',String(on));
    button.querySelector('span')!.textContent=on?'Sound on':'Sound off';
  }
  async function sync() {
    if(!enabled || document.hidden){
      player?.pause(document.hidden);
      return;
    }
    try {
      player??=createPlayer();
      await player.play();
    } catch {
      player?.pause(true);
      toggle(false);
      button.title='Sound unavailable. Try again';
    }
  }
  button.hidden=false;
  button.onclick=()=>{
    button.removeAttribute('title');
    toggle(!enabled);
    void sync();
  };
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>player?.pause(true));
  window.addEventListener('pageshow',e=>{if(e.persisted)void sync()});

  return ()=>{
    if(enabled && !document.hidden)player?.pageTurn();
  };
}
