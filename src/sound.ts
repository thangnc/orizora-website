// Optional, locally synthesized wind and a gently decaying bronze chime.
export function installSound(button:HTMLButtonElement) {
  if (!window.AudioContext) return;
  let audio:AudioContext | undefined;
  let noise:AudioBuffer;
  let active=false;
  let timer=0;
  function chime(ctx:AudioContext) {
    const tone=[196,220,293.66,329.63,392][Math.floor(Math.random()*5)];
    for(const [ratio,volume] of [[1,.08],[2.01,.022],[3.96,.01],[5.48,.003]]) {
      const note=ctx.createOscillator(), gain=ctx.createGain();
      const t=ctx.currentTime;
      note.frequency.value=tone*ratio;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(volume,t+.04);
      gain.gain.exponentialRampToValueAtTime(.00001,t+6);
      note.connect(gain).connect(ctx.destination);
      note.start();note.stop(t+6);
    }
    timer=window.setTimeout(()=>chime(ctx),3500+Math.random()*4000);
  }
  function start() {
    const ctx=new AudioContext();
    const length=4*ctx.sampleRate;
    noise=ctx.createBuffer(1,length,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
    const air=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    air.buffer=noise;
    air.loop=true;
    filter.type='lowpass';
    filter.frequency.value=430;
    gain.gain.value=.135;
    air.connect(filter).connect(gain).connect(ctx.destination);
    air.start();
    return ctx;
  }
  function sync() {
    clearTimeout(timer);
    if(!audio)return;
    if(active && !document.hidden) {
      void audio.resume();
      chime(audio);
    } else void audio.suspend();
  }
  button.hidden=false;
  button.onclick=()=>{
    audio??=start();
    active=!active;
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('span')!.textContent=active?'Sound on':'Sound off';
    sync();
  };
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{clearTimeout(timer);void audio?.suspend()});
  window.addEventListener('pageshow',e=>{if(e.persisted)sync()});

  // Reuse the wind noise for a brief paper sound as the speaker changes.
  let next=0;
  return function rustle(){
    if(!active || !audio || audio.state!=='running' || document.hidden)return;
    const t=audio.currentTime;
    if(t<next)return;
    next=t+.35;
    const paper=audio.createBufferSource(), filter=audio.createBiquadFilter(), gain=audio.createGain();
    paper.buffer=noise;
    filter.type='bandpass';
    filter.frequency.setValueAtTime(2400,t);
    filter.frequency.exponentialRampToValueAtTime(800,t+.23);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.045,t+.035);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.24);
    paper.connect(filter).connect(gain).connect(audio.destination);
    paper.start(t,0,.25);
  };
}
