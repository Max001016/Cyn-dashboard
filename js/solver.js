/* The Absolute Solver in the bottom right corner, inside a ring of piano keys.
   Idle: it turns slowly. He talks or types: it jumps left and snaps into place. She talks: the keys
   slide out with her voice and the symbol glitches. It is only a picture: taps go straight through.
   Around the ring sit small instruments: two scales with sliding pointers, bars, a tilted screen, rows of
   numbers and arcs. They drift while idle, jump left when he talks, and follow her voice when she talks. */
const SolverRing=(() => {
  const TAU=Math.PI*2, OCTAVES=4, WHITES=OCTAVES*7, BLACK_AFTER=[0,1,3,4,5]; // C D F G A
  const ROWS=10, ROW_H=12, IDLE_FRAME_MS=50, HOLD_MS=700, TYPING_MS=900, WORD_MS=1200, SMALL=236, LEAST=150;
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

  let size=0, width=0, height=0, place=null, plate=null, digits=null, ratio=1, color='#ffe633', symbol=null, lastFrame=0;
  let angle=0, ringAngle=0, turn=null, nextTurnAt=0, shove=0, glitchUntil=0, slices=[];
  // Instrument readings, 0 to 1. Each slides to where it is headed and then gets a new place to go.
  const gauges=Array.from({length:14},() => ({now:0.5,to:0.5,next:0})), [topPointer,sidePointer,block,sweep,...levels]=gauges;
  let rolled=0;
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
  /* Where everything goes. A phone gets a narrow column of instruments; a bigger screen has them all around. */
  function arrange() {
    if (height < SMALL) {
      size=Math.min(height-4,width-62);
      const edge=width-size-4, tall=height-24;
      place={x:width-size/2-2,y:height/2,top:{x:2,y:2,w:edge+14,h:11},side:{x:2,y:20,w:9,h:tall},screen:{x:17,y:22,w:edge-19,h:tall*0.46},bars:{x:17,y:height-4,w:edge-19,h:tall*0.38,count:4}};
      return;
    }
    size=Math.min(height-84,width*0.64);
    const edge=(width-size)/2, ringTop=26, low=ringTop+size;
    place={x:width/2,y:ringTop+size/2,top:{x:width*0.24,y:3,w:width*0.52,h:16},side:{x:4,y:low-size*0.72,w:13,h:size*0.72},
      bars:{x:24,y:low,w:edge*0.62,h:size*0.24,count:4},hung:{x:width-edge*0.72-4,y:4,w:edge*0.72,h:size*0.24,count:5},
      screen:{x:width-edge*0.8-4,y:ringTop+size*0.36,w:edge*0.8,h:size*0.5},numbers:{x:4,y:height-40,w:width-8,h:36},title:{x:4,y:height-46},notes:true};
  }
  const outline=(pen,{x,y,w,h}) => pen.strokeRect(x,y,w,h);
  /* The parts that never move, drawn once: frames, tick marks, labels, and a dark backing so they read over anything. */
  function drawPlate() {
    plate=document.createElement('canvas');plate.width=canvas.width;plate.height=canvas.height;
    const pen=plate.getContext('2d'),cut=14;
    pen.scale(ratio,ratio);pen.fillStyle='rgba(6, 5, 4, 0.72)';
    pen.beginPath();pen.moveTo(cut,0);pen.lineTo(width,0);pen.lineTo(width,height-cut);pen.lineTo(width-cut,height);pen.lineTo(0,height);pen.lineTo(0,cut);pen.fill();
    pen.strokeStyle=pen.fillStyle=color;pen.lineWidth=1.2;pen.globalAlpha=0.8;
    const {top,side,screen,numbers,notes}=place;
    outline(pen,top);outline(pen,side);if (numbers) outline(pen,numbers);
    pen.beginPath();
    for (let i=1;i<8;i++) { pen.moveTo(top.x+top.w*i/8,top.y);pen.lineTo(top.x+top.w*i/8,top.y+top.h*(i === 4 ? 0.5 : 0.3)); }
    for (let i=1;i<8;i++) { pen.moveTo(side.x,side.y+side.h*i/8);pen.lineTo(side.x+side.w*(i === 4 ? 0.5 : 0.3),side.y+side.h*i/8); }
    pen.moveTo(screen.x,screen.y+screen.h*0.06);pen.lineTo(screen.x+screen.w,screen.y);pen.lineTo(screen.x+screen.w,screen.y+screen.h);pen.lineTo(screen.x,screen.y+screen.h*0.94);pen.closePath();
    pen.stroke();
    if (notes) {
      const reach=size*0.5;pen.font='9px ui-monospace, Menlo, monospace';
      [['SOLVER',-0.80,26],['KEYS 48',-0.94,38]].forEach(([text,turn,y]) => {
        const x=place.x+Math.cos(-Math.PI/2+turn)*reach,tip=place.y+Math.sin(-Math.PI/2+turn)*reach,end=4+pen.measureText(text).width+4;
        pen.fillText(text,4,y);pen.beginPath();pen.moveTo(end,y-3);pen.lineTo(Math.max(end+3,x-12),y-3);pen.lineTo(x,tip);pen.stroke();
      });
    }
    // A strip of number rows, rolled past the window at the bottom.
    digits=null;if (!numbers) return;
    digits=document.createElement('canvas');digits.width=Math.round((numbers.w-8)*ratio);digits.height=Math.round(ROWS*ROW_H*ratio);
    const ink=digits.getContext('2d');ink.scale(ratio,ratio);ink.fillStyle=color;ink.font='10px ui-monospace, Menlo, monospace';ink.textBaseline='middle';
    for (let row=0;row<ROWS;row++) for (let x=2;x<numbers.w-32;x+=34) ink.fillText(String(Math.floor(random(0,10000))).padStart(4,'0'),x,(row+0.5)*ROW_H);
  }
  function refresh() {
    const ink=getComputedStyle(document.body).getPropertyValue('--accent').trim() || color,sharp=Math.min(3,window.devicePixelRatio || 1);
    if (symbol && ink === color && sharp === ratio && canvas.clientWidth === width && canvas.clientHeight === height) return;
    color=ink;ratio=sharp;width=canvas.clientWidth;height=canvas.clientHeight;
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    if (!width) { size=0;return; }
    arrange();drawSymbol();drawPlate();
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
    const now=performance.now(),notch=TAU/12,to=(Math.round(angle/notch)-Math.round(step))*notch;
    topPointer.to=random(0,0.3);topPointer.next=now+700;sweep.to=Math.random();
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

  function moveGauges(now,passed,state) {
    if (calm.matches && state !== 'talking') return;
    const talking=state === 'talking';
    for (const gauge of gauges) if (now >= gauge.next) { gauge.to=Math.random();gauge.next=now+random(500,talking ? 900 : 2600); }
    if (talking) {
      topPointer.to=clamp(level*1.1);
      levels.forEach((gauge,at) => { gauge.to=keys[at*4+2].out; });
      sidePointer.to=clamp(Math.max(...levels.map(gauge => gauge.to)));
    }
    for (const gauge of gauges) gauge.now+=(gauge.to-gauge.now)*(1-Math.exp(-passed/(talking ? 60 : state === 'listening' ? 110 : 420)));
    if (!calm.matches) rolled=(rolled+passed*(talking ? 0.05 : state === 'listening' ? 0.02 : 0.006))%(ROWS*ROW_H);
  }
  function drawGauges(now,state) {
    const {top,side,screen,bars,hung,numbers,title}=place;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.globalAlpha=1;ctx.drawImage(plate,0,0);
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=color;
    const px=top.x+6+(top.w-12)*topPointer.now,py=side.y+6+(side.h-12)*(1-sidePointer.now);
    ctx.beginPath();
    ctx.moveTo(px-5,top.y+2);ctx.lineTo(px+5,top.y+2);ctx.lineTo(px,top.y+top.h-2);
    ctx.moveTo(side.x+2,py-5);ctx.lineTo(side.x+2,py+5);ctx.lineTo(side.x+side.w-1,py);
    const stand=(box,from,down) => { const step=box.w/box.count;for (let i=0;i<box.count;i++) { const tall=Math.max(2,box.h*(0.12+0.88*levels[from+i].now));ctx.rect(box.x+i*step,down ? box.y : box.y-tall,step*0.62,tall); } };
    stand(bars,0,false);if (hung) stand(hung,4,true);
    // The tilted screen: a few rows that change length, and a block riding up and down.
    const row=screen.h*0.065;
    for (let i=0;i<4;i++) ctx.rect(screen.x+4,screen.y+screen.h*0.12+i*row*1.5,(screen.w*0.62)*(0.2+0.8*levels[(i*3+1)%levels.length].now),row*0.7);
    ctx.rect(screen.x+4,screen.y+screen.h*(0.52+0.28*block.now),screen.w*(0.34+0.3*sweep.now),screen.h*0.12);
    ctx.fill();
    if (numbers) {
      const shift=rolled,rowsHigh=numbers.h-4,first=Math.min(rowsHigh,ROWS*ROW_H-shift),wide=digits.width;ctx.globalAlpha=0.75;
      ctx.drawImage(digits,0,shift*ratio,wide,first*ratio,numbers.x+4,numbers.y+2,numbers.w-8,first);
      if (first < rowsHigh) ctx.drawImage(digits,0,0,wide,(rowsHigh-first)*ratio,numbers.x+4,numbers.y+2+first,numbers.w-8,rowsHigh-first);
      ctx.globalAlpha=1;ctx.font='700 10px ui-monospace, Menlo, monospace';
      ctx.fillText(state === 'talking' ? 'CYN TALKING' : state === 'listening' ? 'LISTENING' : 'STANDING BY',title.x+(now < glitchUntil ? 4 : 0),title.y);
    }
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
    drawGauges(now,state);
    ctx.setTransform(ratio,0,0,ratio,place.x*ratio,place.y*ratio);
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
    // Outside those: two arcs that grow and shrink, and a block riding round the rim.
    const lean=ringAngle*1.6+sweep.now*2;
    ctx.globalAlpha=0.9;ctx.lineWidth=Math.max(1.2,half*0.016);
    ctx.beginPath();ctx.arc(0,0,half*0.92,lean,lean+1.6+topPointer.now*2.4);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,half*0.975,lean+2.4,lean+3.6+block.now*2);ctx.stroke();
    ctx.save();ctx.rotate(-lean*1.3);ctx.fillStyle=color;ctx.fillRect(half*0.88,-half*0.045,half*0.11,half*0.09);ctx.restore();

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
    const state=move(now,Math.min(passed,100));moveGauges(now,Math.min(passed,100),state);
    if (canvas.dataset.mode !== state) canvas.dataset.mode=state;
    draw(now,state);
  }

  new ResizeObserver(refresh).observe(canvas);
  new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['class','style','data-theme']});
  document.getElementById('chat-input').addEventListener('input',typed);
  // Next to the chat, a long side panel makes it smaller, down to LEAST; with less room than that it goes behind the panel.
  // On a phone it fades back while he scrolls or the panel reaches under it. Either way it never hides a button or a word.
  const panel=document.querySelector('main > .card:last-child'),chatCard=document.querySelector('main > .card:first-child');
  let fitted=0;
  function fit(room) {
    if (room === fitted) return;
    fitted=room;
    for (const [name,value] of [['--fit-h',room],['--fit-w',room < SMALL ? room+100 : room*1.25]]) room ? canvas.style.setProperty(name,`${Math.round(value)}px`) : canvas.style.removeProperty(name);
  }
  function makeRoom() {
    const theirs=panel.getBoundingClientRect(),beside=document.body.dataset.device !== 'iphone' && theirs.top < chatCard.getBoundingClientRect().bottom && theirs.left > 300;
    const room=Math.floor(window.innerHeight-Math.max(0,theirs.bottom)-16);
    fit(beside ? Math.max(LEAST,Math.min(room,600)) : 0);
    const ours=canvas.getBoundingClientRect(),touching=theirs.bottom > ours.top+4 && theirs.top < ours.bottom && theirs.right > ours.left;
    canvas.classList.toggle('under',beside && touching);canvas.classList.toggle('aside',!beside && (window.scrollY > 60 || touching));
  }
  window.addEventListener('scroll',makeRoom,{passive:true});window.addEventListener('resize',makeRoom);new ResizeObserver(makeRoom).observe(panel);
  window.addEventListener('load',() => { refresh();requestAnimationFrame(frame); },{once:true});
  return {listen,deviceVoice,deviceWord,heard,look:() => ({mode:mode(performance.now()),angle,level,out:keys.map(key => key.out),glitching:performance.now() < glitchUntil,gauges:gauges.map(gauge => gauge.now)})};
})();
