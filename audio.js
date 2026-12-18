const effects=(()=>{
  let ctx,bus,recording
  function paper(){
    const bytes=Uint8Array.from(atob(paperPCM),ch=>ch.charCodeAt(0))
    const pcm=new DataView(bytes.buffer)
    const buffer=ctx.createBuffer(1,bytes.length/2,24000)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++){
      const fade=Math.min(1,i/90,(data.length-1-i)/900)
      data[i]=pcm.getInt16(i*2,true)/32768*fade
    }
    return buffer
  }
  function enable(){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!sound||!Audio)return
    if(!ctx){
      ctx=new Audio()
      bus=ctx.createGain()
      const limiter=ctx.createDynamicsCompressor()
      limiter.threshold.value=-10
      limiter.ratio.value=6
      bus.connect(limiter).connect(ctx.destination)
      recording=paper()
    }
    bus.gain.value=1
    if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }
  function mute(){
    if(bus)bus.gain.value=0
  }
  // Separate fibres along the perforation. Never replay a section on a reverse drag.
  function beginTear(){
    const cuts=[287,325,352,314,340,291,331,359,320,345,290,318,349]
    const gaps=[43,36,32,38,30,34,31,29,35,28,30,35,56]
    const levels=[.70,.51,.42,.66,.52,.64,.49,.53,.67,.48,.65,.67,.88]
    let index=0, next=0
    if(!sound||!ctx)return ()=>0
    const warmth=ctx.createBiquadFilter()
    warmth.type='lowpass'
    warmth.frequency.value=4700
    warmth.Q.value=.52
    const rumble=ctx.createBiquadFilter()
    rumble.type='highpass'
    rumble.frequency.value=370
    rumble.Q.value=.54
    rumble.connect(warmth).connect(bus)
    return progress=>{
      const target=Math.min(cuts.length,1+Math.floor((progress-.1)/.9*cuts.length))
      while(index<target){
        const i=index++, final=i===cuts.length-1
        const start=Math.max(next,ctx.currentTime)
        const length=final ? .053 : gaps[i]*.00092
        const src=ctx.createBufferSource(),gain=ctx.createGain()
        src.buffer=recording
        src.playbackRate.value=final ? .91 : 1.03+(i*7%11)*.021
        const env=gain.gain
        env.setValueAtTime(0,start)
        env.linearRampToValueAtTime(levels[i],start+.0025)
        env.exponentialRampToValueAtTime(levels[i]*.28,start+length*.68)
        env.linearRampToValueAtTime(0,start+length)
        src.connect(gain).connect(rumble)
        src.start(start,cuts[i]/1000)
        src.stop(start+length)
        next=start+gaps[i]/1000
      }
      return Math.max(0,next-ctx.currentTime)*1000
    }
  }
  function reveal(special){
    if(!sound||!ctx)return
    const now=ctx.currentTime
    function bell(freq,delay,duration,volume){
      const start=now+delay
      for(const [multiple,level,tail] of [[1,1,1],[2,.28,.55],[3.01,.09,.24]]){
        const osc=ctx.createOscillator(),env=ctx.createGain()
        osc.frequency.value=freq*multiple
        env.gain.setValueAtTime(0,start)
        env.gain.linearRampToValueAtTime(volume*level,start+.007)
        env.gain.exponentialRampToValueAtTime(.0001,start+duration*tail)
        osc.connect(env).connect(bus)
        osc.start(start);osc.stop(start+duration*tail+.01)
      }
    }
    // Two distinct attacks with a sustained major chord on the second.
    bell(587.33,0,.28,.15)
    bell(880,0,.25,.07)
    bell(392,.145,1.15,.09)
    bell(493.88,.145,1.18,.09)
    bell(783.99,.145,1.3,.16)
    bell(1174.66,.15,.94,.05)
    if(special){
      bell(1567.98,.32,.9,.052)
      bell(1975.53,.405,.82,.036)
      bell(2349.32,.49,.74,.025)
    }
  }
  return {enable,mute,beginTear,reveal}
})()
