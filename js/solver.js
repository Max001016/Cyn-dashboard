/* The Absolute Solver in the bottom right corner, inside a ring of piano keys.
   Idle: it turns slowly. He talks or types: it jumps left and snaps into place. She talks: the keys
   slide out with her voice and the symbol glitches. It is only a picture: taps go straight through. */
const SolverRing=(() => {
  const TAU=Math.PI*2, OCTAVES=4, WHITES=OCTAVES*7, BLACK_AFTER=[0,1,3,4,5]; // C D F G A
  const IDLE_FRAME_MS=50, HOLD_MS=700, TYPING_MS=900, WORD_MS=1200;
  const canvas=document.getElementById('solver-ring'),ctx=canvas.getContext('2d');
  const calm=window.matchMedia('(prefers-reduced-motion: reduce)');
  const random=(low,high) => low+Math.random()*(high-low), clamp=value => Math.max(0,Math.min(1,value));
  // One entry per key: where it sits (0 to 1 around the ring) and how far out it is now (0 to 1).
  const keys=[];
  for (let at=0;at<WHITES;at++) {
    keys.push({at:at/WHITES,black:false,out:0});
    if (BLACK_AFTER.includes(at%7)) keys.push({at:(at+0.5)/WHITES,black:true,out:0});
  }
  // Left and right halves mirror each other, low sounds at the bottom and high ones at the top.
  for (const key of keys) key.pitch=1-Math.abs(1-2*((key.at+0.5)%1));

  let size=0, ratio=1, color='#ffe633', symbol=null, lastFrame=0;
  let angle=0, ringAngle=0, turn=null, nextTurnAt=0, shove=0, glitchUntil=0, slices=[];
  let ear=null, wave=null, spectrum=null, level=0, usual=0, lastLoudAt=-1e9;
  let deviceTalking=false, wordAt=0, lastHeardAt=-1e9, lastTypedAt=-1e9;

  /* The symbol is drawn once with its glow, then only turned. */
  function drawSymbol() {
    const sheet=document.createElement('canvas'),reach=size*0.235*ratio;
    sheet.width=sheet.height=Math.max(2,Math.ceil(size*0.66*ratio));
    const pen=sheet.getContext('2d');
    pen.translate(sheet.width/2,sheet.height/2);pen.scale(reach,reach);
    pen.fillStyle=pen.strokeStyle=color;pen.lineJoin='round';pen.lineWidth=0.05;
    pen.shadowColor=color;pen.shadowBlur=size*0.035*ratio;
    const hexagon=radius => { pen.beginPath();for (let i=0;i<6;i++) pen.lineTo(Math.sin(i*TAU/6)*radius,-Math.cos(i*TAU/6)*radius);pen.closePath(); };
    for (let arm=0;arm<3;arm++) {
      pen.beginPath();
      pen.moveTo(-0.065,-0.24);pen.quadraticCurveTo(-0.03,-0.42,-0.032,-0.6);pen.lineTo(-0.135,-0.66);pen.lineTo(0,-1);
      pen.lineTo(0.135,-0.66);pen.lineTo(0.032,-0.6);pen.quadraticCurveTo(0.03,-0.42,0.065,-0.24);pen.closePath();
      pen.fill();pen.stroke();pen.rotate(TAU/3);
    }
    // The dark gap inside the hexagon is cut out, so it works on any background.
    hexagon(0.3);pen.fill();
    pen.shadowBlur=0;pen.globalCompositeOperation='destination-out';hexagon(0.255);pen.fill();
    pen.globalCompositeOperation='source-over';hexagon(0.2);pen.fill();
    symbol=sheet;
  }
  function refresh() {
    size=canvas.clientWidth;ratio=Math.min(3,window.devicePixelRatio || 1);
    color=getComputedStyle(document.body).getPropertyValue('--accent').trim() || color;
    canvas.width=canvas.height=Math.round(size*ratio);
    if (size) drawSymbol();
  }

  /* Her own voice: hear the same sound the speaker gets. It is a side branch, so it can never mute her. */
  function listen(source) {
    try {
      if (!ear || ear.context !== source.context) {
        ear=source.context.createAnalyser();ear.fftSize=1024;ear.smoothingTimeConstant=0.45;
        wave=new Float32Array(ear.fftSize);spectrum=new Uint8Array(ear.frequencyBinCount);
      }
      source.connect(ear);
    } catch (_) { ear=null; }
  }
  /* The phone's own voices never hand over their sound, so the ring follows their words instead. */
  function deviceVoice(on) { deviceTalking=on;if (on) wordAt=performance.now(); }
  function deviceWord() { wordAt=performance.now(); }
  function heard() { lastHeardAt=performance.now();snap(); }
  function typed() { lastTypedAt=performance.now();snap(); }

  function measure(now) {
    let loud=0;
    if (ear) { ear.getFloatTimeDomainData(wave);loud=Math.sqrt(wave.reduce((sum,value) => sum+value*value,0)/wave.length);ear.getByteFrequencyData(spectrum); }
    const real=loud > 0.006;
    if (real) lastLoudAt=now;
    if (deviceTalking && !window.speechSynthesis?.speaking) deviceTalking=false;
    let target=clamp(loud*6);
    if (!real && deviceTalking) {
      // A beat on each word, and about five a second in between for voices that do not report words.
      target=Math.max(Math.exp((wordAt-now)/130),0.3+0.3*Math.sin(now/32)*Math.sin(now/210));
      lastLoudAt=now;
    }
    level+=(target-level)*(target > level ? 0.6 : 0.25);
    return real;
  }
  function loudness(key,now,real) {
    if (!real) return clamp(level*(0.55+0.75*Math.sin(now/90+key.pitch*9)*Math.sin(now/57+key.pitch*23)));
    const hertz=140*Math.pow(32,key.pitch),bin=Math.round(hertz*ear.fftSize/ear.context.sampleRate);
    return clamp((spectrum[bin]/255*(1+key.pitch*0.5)-0.5)*2.4)**1.5*clamp(0.3+level);
  }

  const micOpen=() => Boolean(micSession?.live);
  function mode(now) {
    if (now-lastLoudAt < HOLD_MS) return 'talking';
    return micOpen() || now-lastTypedAt < TYPING_MS ? 'listening' : 'idle';
  }
  function glitch(now,strength) {
    glitchUntil=now+random(60,120);
    slices=Array.from({length:5},() => Math.random() < 0.6 ? random(-1,1)*strength : 0);
  }
  /* Left, a little too far, then locked into place. */
  function snap(step=random(1,3.4)) {
    if (calm.matches) return;
    const now=performance.now(),place=TAU/12,to=(Math.round(angle/place)-Math.round(step))*place;
    turn={from:angle,to,start:now,time:random(130,210)};
    shove=-1;glitch(now,0.5);nextTurnAt=now+random(260,620);
  }

  function move(now,passed) {
    const real=measure(now),state=mode(now),still=calm.matches;
    if (state === 'listening' && !still && now >= nextTurnAt) {
      if (now-lastHeardAt < WORD_MS) snap();
      else { snap(1);nextTurnAt=now+random(1100,2200); } // waiting for him to speak
    }
    if (turn) {
      const part=Math.min(1,(now-turn.start)/turn.time),back=part-1;
      angle=turn.from+(turn.to-turn.from)*(1+2.9*back**3+1.9*back**2);
      if (part === 1) turn=null;
    } else if (state !== 'listening' && !still) angle+=passed*0.00045;
    if (!still) ringAngle-=passed*(state === 'talking' ? 0.00022 : 0.0001);
    shove*=Math.exp(-passed/55);
    if (state === 'talking' && !still && now > glitchUntil+110 && level > usual*1.25+0.04) {
      glitch(now,0.35+level*0.5);
      if (Math.random() < 0.4) angle+=random(-0.5,0.5);
    }
    usual+=(level-usual)*0.06;
    for (const key of keys) {
      const target=state === 'talking' ? loudness(key,now,real)
        : state === 'listening' ? clamp(Math.exp((lastHeardAt-now)/160)*0.5*(key.black ? 1 : 0.4))
        : still ? 0 : Math.max(0,Math.sin(now/1400+key.at*TAU*2))*0.16;
      key.out+=(target-key.out)*(1-Math.exp(-passed/(target > key.out ? 35 : 110)));
    }
    return state;
  }

  function drawKey(key,half) {
    const inner=half*((key.black ? 0.635 : 0.53)+key.out*0.21),outer=half*((key.black ? 0.765 : 0.75)+key.out*0.21);
    const wide=TAU/WHITES*(key.black ? 0.28 : 0.43),middle=key.at*TAU;
    ctx.beginPath();ctx.arc(0,0,outer,middle-wide,middle+wide);ctx.arc(0,0,inner,middle+wide,middle-wide,true);ctx.closePath();
    if (key.black) { ctx.globalAlpha=1;ctx.fillStyle='#0b0a04';ctx.fill();ctx.lineWidth=Math.max(1,half*0.014);ctx.stroke(); }
    else { ctx.globalAlpha=0.62+key.out*0.38;ctx.fillStyle=color;ctx.fill(); }
  }
  function draw(now,state) {
    const half=size/2;
    ctx.setTransform(ratio,0,0,ratio,half*ratio,half*ratio);
    ctx.clearRect(-half,-half,size,size);
    ctx.strokeStyle=color;

    ctx.save();ctx.rotate(ringAngle);
    for (const key of keys) if (!key.black) drawKey(key,half);
    for (const key of keys) if (key.black) drawKey(key,half);
    ctx.restore();

    // Three thin arcs outside the keys; they open up with her voice and turn the other way.
    ctx.save();ctx.rotate(-ringAngle*2.4);ctx.globalAlpha=0.55;ctx.lineWidth=Math.max(1,half*0.018);
    const open=half*(0.81+(state === 'talking' ? level*0.16 : 0));
    for (let arc=0;arc<3;arc++) { ctx.beginPath();ctx.arc(0,0,open,arc*TAU/3,arc*TAU/3+1.35);ctx.stroke(); }
    ctx.restore();

    if (!symbol) return;
    const wide=symbol.width/ratio,left=-wide/2+shove*half*0.1;
    ctx.globalAlpha=1;
    if (now >= glitchUntil) { ctx.save();ctx.translate(left+wide/2,0);ctx.rotate(angle);ctx.drawImage(symbol,-wide/2,-wide/2,wide,wide);ctx.restore();return; }
    // Glitch: a faint double, and the symbol cut into strips that slide sideways.
    const strip=wide/slices.length;
    slices.forEach((slide,at) => {
      ctx.save();ctx.beginPath();ctx.rect(-half,-wide/2+at*strip,size,strip+0.5);ctx.clip();
      ctx.translate(left+wide/2+slide*half*0.13,0);ctx.rotate(angle);ctx.drawImage(symbol,-wide/2,-wide/2,wide,wide);
      ctx.restore();
    });
    ctx.save();ctx.globalAlpha=0.3;ctx.translate(left+wide/2-slices[2]*half*0.16-half*0.05,0);ctx.rotate(angle);ctx.drawImage(symbol,-wide/2,-wide/2,wide,wide);ctx.restore();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const passed=now-lastFrame;
    // Idle runs at a lower rate to go easy on the battery.
    if (passed < IDLE_FRAME_MS-4 && mode(now) === 'idle' && !turn) return;
    lastFrame=now;
    if (!size) return;
    const state=move(now,Math.min(passed,100));
    if (canvas.dataset.mode !== state) canvas.dataset.mode=state;
    draw(now,state);
  }

  new ResizeObserver(refresh).observe(canvas);
  new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['class','style','data-theme']});
  document.getElementById('chat-input').addEventListener('input',typed);
  // While he scrolls through lists on a small screen it fades back, so it never hides a button.
  window.addEventListener('scroll',() => canvas.classList.toggle('aside',window.scrollY > 60),{passive:true});
  window.addEventListener('load',() => { refresh();requestAnimationFrame(frame); },{once:true});
  return {listen,deviceVoice,deviceWord,heard,look:() => ({mode:mode(performance.now()),angle,level,out:keys.map(key => key.out),glitching:performance.now() < glitchUntil})};
})();
