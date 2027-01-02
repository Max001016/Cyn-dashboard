/* The line drawing behind each mode: Base a globe, Planning orbits, Engineering a gear drawing, and so on.
   Drawn to fit the window, in the theme's colour (currentColor), so it needs no files and works offline.
   It stands still except for one layer that turns slowly on an iPad or computer (styles.css). */
const CynHud=(() => {
  const TAU=Math.PI*2, stage=document.getElementById('bg-media-stage');
  const at=(x,y,radius,turn) => [x+Math.cos(turn)*radius,y+Math.sin(turn)*radius];
  const n=value => Math.round(value*10)/10;
  let seed=1;
  const random=(low=0,high=1) => { seed=seed*16807%2147483647;return low+seed/2147483647*(high-low); }; // the same picture every time

  // Small drawing tools. Each gives back a piece of SVG; o is how strong it is (0 to 1).
  const path=(d,{o=0.6,w=1.4,fill='none',dash=''}={}) => `<path d="${d}" fill="${fill}" stroke="${fill === 'none' ? 'currentColor' : 'none'}" stroke-width="${w}" opacity="${o}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  const solid=(d,o=0.6) => path(d,{o,fill:'currentColor'});
  const box=(x,y,w,h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  const ring=(x,y,r) => `M${n(x-r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2*r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2*r)} 0`;
  const oval=(x,y,rx,ry,tilt,look={}) => `<g transform="rotate(${tilt} ${n(x)} ${n(y)})">${path(`M${n(x-rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2*rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2*rx)} 0`,look)}</g>`;
  function arc(x,y,r,from,to) { const [a,b]=at(x,y,r,from),[c,d]=at(x,y,r,to);return `M${n(a)} ${n(b)}A${n(r)} ${n(r)} 0 ${to-from > Math.PI ? 1 : 0} 1 ${n(c)} ${n(d)}`; }
  const shape=(x,y,r,sides,turn=0) => `${Array.from({length:sides},(_,i) => at(x,y,r,turn+i*TAU/sides)).map(([a,b],i) => `${i ? 'L' : 'M'}${n(a)} ${n(b)}`).join('')}z`;
  const spokes=(x,y,from,to,count,turn=0) => Array.from({length:count},(_,i) => { const t=turn+i*TAU/count,[a,b]=at(x,y,from,t),[c,d]=at(x,y,to,t);return `M${n(a)} ${n(b)}L${n(c)} ${n(d)}`; }).join('');
  const words=(x,y,text,size=11,o=0.7) => `<text x="${n(x)}" y="${n(y)}" font-size="${size}" letter-spacing="2" font-family="ui-monospace,Menlo,monospace" fill="currentColor" opacity="${o}">${text}</text>`;

  // Instruments made from those tools.
  const cutBox=(x,y,w,h,c=10) => `M${n(x+c)} ${n(y)}h${n(w-c)}v${n(h-c)}l${-c} ${c}h${n(c-w)}v${n(c-h)}z`;
  const ruler=(x,y,long,down=false) => Array.from({length:Math.floor(long/8)},(_,i) => { const t=i%5 ? 5 : 11;return down ? `M${n(x)} ${n(y+i*8)}h${t}` : `M${n(x+i*8)} ${n(y)}v${t}`; }).join('');
  const bars=(x,y,count,tall,wide=7) => Array.from({length:count},(_,i) => { const h=random(0.25,1)*tall;return box(x+i*(wide+4),y-h,wide,h); }).join('');
  const rows=(x,y,wide,count) => Array.from({length:count},(_,i) => { let d='',left=x;while (left < x+wide-10) { const w=random(5,26);d+=`M${n(left)} ${n(y+i*9)}h${n(Math.min(w,x+wide-left))}`;left+=w+6; } return d; }).join('');
  const hazard=(x,y,wide,tall) => Array.from({length:Math.floor((wide-tall)/(tall*1.3))},(_,i) => `M${n(x+i*tall*1.3+tall)} ${n(y)}h${n(tall*0.65)}l${n(-tall)} ${n(tall)}h${n(-tall*0.65)}z`).join('');
  const dial=(x,y,r,part) => path(ring(x,y,r),{o:0.25})+path(arc(x,y,r,-TAU/4,-TAU/4+TAU*part),{o:0.8,w:r*0.16})+path(spokes(x,y,r*1.16,r*1.28,24),{o:0.4})+words(x-r*0.42,y+4,`${Math.round(part*100)}%`,Math.max(9,r*0.3));
  const wave=(x,y,wide,tall,turns,jagged=false) => { let d='';for (let i=0;i<=160;i++) { const t=i/160,beat=jagged ? Math.exp(-(((t*turns)%1-0.5)**2)*120)*(Math.sin(t*turns*TAU*3)) : Math.sin(t*turns*TAU);d+=`${i ? 'L' : 'M'}${n(x+t*wide)} ${n(y+beat*tall)}`; } return d; };
  const callout=(x,y,dx,dy,text) => path(`M${n(x)} ${n(y)}l${dx} ${dy}h${dx > 0 ? 46 : -46}`,{o:0.7})+path(ring(x,y,5),{o:0.8})+words(dx > 0 ? x+dx+52 : x+dx-52-text.length*8.6,y+dy+4,text,10);
  /* The Absolute Solver mark: three hooked arms around a hexagon, the same shape as on the ring. */
  const solver=(x,y,size,turn=0,o=0.55) => {
    const arm=[[-.065,-.24],[-.03,-.42],[-.032,-.6],[-.135,-.66],[0,-1],[.135,-.66],[.032,-.6],[.03,-.42],[.065,-.24]];
    const rot=(px,py,a) => [n(x+size*(px*Math.cos(a)-py*Math.sin(a))),n(y+size*(px*Math.sin(a)+py*Math.cos(a)))];
    let d='';
    for (let i=0;i<3;i++) {
      const a=turn+i*TAU/3, p=arm.map(([px,py]) => rot(px,py,a));
      d+=`M${p[0][0]} ${p[0][1]}Q${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]}L${p[3][0]} ${p[3][1]}L${p[4][0]} ${p[4][1]}L${p[5][0]} ${p[5][1]}L${p[6][0]} ${p[6][1]}Q${p[7][0]} ${p[7][1]} ${p[8][0]} ${p[8][1]}Z`;
    }
    return `<g class="solver-mark">${solid(d,o)+path(shape(x,y,size*0.3,6,turn),{o:Math.min(1,o+0.15),w:Math.max(1,size*0.055)})+solid(shape(x,y,size*0.2,6,turn),o)}</g>`;
  };
  /* Absolute Solver marks and hex nodes around every scene, behind its own drawing. */
  const solverField=(W,H,x,y,r) => {
    let marks=solver(x,y,r*1.5,0.2,0.13);
    [[W*0.09,H*0.13],[W*0.9,H*0.17],[W*0.07,H*0.72],[W*0.92,H*0.83],[W*0.75,H*0.08],[W*0.23,H*0.91]].forEach(([a,b],i) => {
      const size=Math.min(W,H)*(i%2 ? 0.038 : 0.052);
      marks+=solver(a,b,size,i*0.45,0.5)+path(ring(a,b,size*1.4),{o:0.32,dash:i%2 ? '3 7' : '12 5'});
    });
    let hexes='';
    for (let i=0;i<22;i++) {
      const a=random(0,W),b=random(0,H),size=random(3.5,7);
      hexes+=`<g transform="rotate(${n(random(0,60))} ${n(a)} ${n(b)})">${path(shape(a,b,size,6),{o:0.4})}</g>`;
    }
    return marks+hexes;
  };

  /* Each scene: what stands still, and what turns around the middle. W and H are the window, r the size of the main drawing. */
  const SCENES={
    base(W,H,x,y,r) {
      let globe=path(ring(x,y,r),{o:0.9,w:2});
      for (const part of [0.25,0.5,0.75]) globe+=oval(x,y,r*part,r,16,{o:0.5});
      for (const part of [-0.75,-0.5,-0.25,0,0.25,0.5,0.75]) { const wide=r*Math.sqrt(1-part*part);globe+=`<g transform="rotate(16 ${n(x)} ${n(y)})">${path(`M${n(x-wide)} ${n(y+part*r)}a${n(wide)} ${n(wide*0.16)} 0 0 0 ${n(2*wide)} 0`,{o:0.45})}</g>`; }
      for (let i=0;i<110;i++) { const t=random(0,TAU),far=Math.sqrt(random())*r*0.96,[a,b]=at(x,y,far,t);globe+=solid(ring(a,b,random(1,2.6)),0.5); }
      for (const wide of [1.1,0.8,0.5]) globe+=oval(x,y+r*1.24,r*wide,r*wide*0.16,0,{o:0.55,w:2,dash:wide === 0.8 ? '14 8' : ''});
      return [globe+dial(W*0.11,H*0.8,Math.min(38,W*0.08),0.75)+dial(W*0.9,H*0.34,Math.min(34,W*0.07),0.4),
        path(spokes(x,y,r*1.08,r*1.14,72),{o:0.6})+path(arc(x,y,r*1.2,0.2,1.5)+arc(x,y,r*1.2,2.4,3.3)+arc(x,y,r*1.2,4.2,5.6),{o:0.7,w:5})];
    },
    night(W,H,x,y,r) {
      let sky=path(`M${n(x+r*0.35)} ${n(y-r*0.8)}A${n(r*0.87)} ${n(r*0.87)} 0 1 0 ${n(x+r*0.8)} ${n(y+r*0.35)}A${n(r*0.74)} ${n(r*0.74)} 0 0 1 ${n(x+r*0.35)} ${n(y-r*0.8)}z`,{o:0.9,w:2});
      for (let i=0;i<60;i++) { const a=random(0,W),b=random(0,H);sky+=i%6 ? solid(ring(a,b,random(0.8,1.8)),0.6) : path(`M${n(a-5)} ${n(b)}h10M${n(a)} ${n(b-5)}v10`,{o:0.7}); }
      return [sky+path(wave(0,H*0.9,W,10,7),{o:0.5}),path(ring(x,y,r*1.15),{o:0.4,dash:'3 12'})];
    },
    planning(W,H,x,y,r) {
      let sky=path(ring(x,y,r*0.34),{o:0.9,w:2})+solid(ring(x,y,r*0.24),0.28)+path(ring(x,y,r*0.44)+spokes(x,y,r*0.4,r*0.48,8),{o:0.6});
      [[1.5,0.46,-14,''],[1.25,0.36,-14,'12 9'],[1.35,0.5,-52,'']].forEach(([wide,tall,tilt,dash]) => { sky+=oval(x,y,r*wide,r*tall,tilt,{o:0.75,dash}); });
      [[1.35,-1.04],[1.22,2.0],[0.98,2.95],[1.2,0.05]].forEach(([far,turn],i) => { const [a,b]=at(x,y,r*far,turn);sky+=solid(ring(a,b,r*[0.11,0.1,0.05,0.04][i]),0.45)+path(ring(a,b,r*0.15),{o:0.5}); });
      const [a,b]=at(x,y,r*0.98,2.95),top=at(x,y,r*0.34,-0.9);
      return [sky+callout(a,b,-26,-40,'STEP 1')+callout(top[0],top[1],30,-r*0.5,'TODAY')+path(ruler(W*0.06,H*0.9,W*0.88),{o:0.6})+solid(`M${n(W*0.4)} ${n(H*0.9-6)}l-6 -10h12z`,0.9),
        path(spokes(x,y,r*0.54,r*0.58,48),{o:0.7})+path(arc(x,y,r*0.62,0,1.9)+arc(x,y,r*0.62,3.2,4.4),{o:0.6,w:3})];
    },
    engineering(W,H,x,y,r) {
      const teeth=18;let gear='';
      for (let i=0;i<teeth;i++) { const t=i*TAU/teeth,w=TAU/teeth;[[0.86,0],[0.86,0.25],[1,0.34],[1,0.66],[0.86,0.75],[0.86,1]].forEach(([far,part]) => { const [a,b]=at(x,y,r*far,t+w*part);gear+=`${gear ? 'L' : 'M'}${n(a)} ${n(b)}`; }); }
      let holes='';for (let i=0;i<6;i++) { const [a,b]=at(x,y,r*0.56,i*TAU/6);holes+=ring(a,b,r*0.1)+shape(a,b,r*0.06,6); }
      const low=y+r*1.16;
      return [path(`M${n(x-r*1.25)} ${n(y)}h${n(r*2.5)}M${n(x)} ${n(y-r*1.25)}v${n(r*2.5)}`,{o:0.45,dash:'18 5 4 5'})
        +path(`M${n(x-r)} ${n(y)}V${n(low+8)}M${n(x+r)} ${n(y)}V${n(low+8)}M${n(x-r)} ${n(low)}h${n(2*r)}`,{o:0.6})+solid(`M${n(x-r)} ${n(low)}l12 -4v8zM${n(x+r)} ${n(low)}l-12 -4v8z`,0.8)+words(x-26,low-7,'Ø 84.00')
        +path(cutBox(W*0.05,H*0.87,W*0.9,24),{o:0.7})+solid(hazard(W*0.05+12,H*0.87+5,W*0.9-20,14),0.5)+path(ruler(4,H*0.2,H*0.55,true),{o:0.6}),
        path(`${gear}z`,{o:0.85,w:2})+path(ring(x,y,r*0.74)+ring(x,y,r*0.3)+shape(x,y,r*0.19,6),{o:0.7,w:1.6})+path(holes,{o:0.65})];
    },
    library(W,H,x,y,r) {
      let shelves='';
      for (const [row,high] of [[0,y-r*0.28],[1,y+r*0.62]]) {
        let left=x-r*1.25;const end=x+r*1.25;
        while (left < end-14) { const wide=random(9,28),tall=random(0.5,0.78)*r,lean=random() > 0.88 ? 7 : 0;shelves+=`<g transform="rotate(${lean} ${n(left)} ${n(high)})">${path(box(left,high-tall,wide,tall),{o:0.7})}${path(`M${n(left+2)} ${n(high-tall*0.8)}h${n(wide-4)}M${n(left+2)} ${n(high-tall*0.2)}h${n(wide-4)}`,{o:0.5})}${random() > 0.6 ? solid(box(left+wide*0.3,high-tall*0.68,wide*0.4,tall*0.36),0.35) : ''}</g>`;left+=wide+3+lean*1.8; }
        shelves+=path(`M${n(x-r*1.35)} ${n(high+3)}h${n(r*2.7)}`,{o:0.9,w:3})+path(ruler(x-r*1.35,high+8,r*2.7),{o:0.35})+words(x-r*1.35,high+32,row ? 'READ' : 'TO WATCH',10);
      }
      return [shelves+path(rows(W*0.05,H*0.86,W*0.4,5),{o:0.5,w:3})+path(cutBox(W*0.6,H*0.85,W*0.34,46),{o:0.6})+solid(box(W*0.6+8,H*0.85+14,(W*0.34-16)*0.62,16),0.45),''];
    },
    martialArts(W,H,x,y,r) {
      let hit=path(ring(x,y,r*0.98)+ring(x,y,r*0.66)+ring(x,y,r*0.34),{o:0.65,w:1.6})+solid(ring(x,y,r*0.07),0.9);
      for (const shift of [-0.3,0,0.3]) { const a=x+shift*r,w=r*0.045;hit+=solid(`M${n(a+r*0.62)} ${n(y-r*1.1)}L${n(a-r*0.5+w)} ${n(y+r*0.95)}L${n(a-r*0.62)} ${n(y+r*1.15)}L${n(a-r*0.5-w)} ${n(y+r*0.9)}z`,0.5); }
      return [hit+path(wave(0,H*0.88,W,H*0.045,5,true),{o:0.8,w:2})+path(`M0 ${n(H*0.88)}h${n(W)}`,{o:0.25})+solid(bars(W*0.06,H*0.8,7,H*0.09),0.45)+dial(W*0.88,H*0.74,Math.min(34,W*0.08),0.6),
        path(arc(x,y,r*1.12,-0.5,0.5)+arc(x,y,r*1.12,2.64,3.64),{o:0.8,w:6})+path(spokes(x,y,r*0.98,r*1.05,36),{o:0.6})];
    },
    index(W,H,x,y,r) {
      const spots=Array.from({length:11},(_,i) => at(x,y,r*(i%3 === 0 ? 0.45 : random(0.75,1.15)),i*TAU/11+random(-0.15,0.15)));
      let net=path(shape(x,y,r*0.24,6,TAU/12),{o:0.9,w:2.4})+path(shape(x,y,r*0.16,6,TAU/12),{o:0.6});
      spots.forEach(([a,b],i) => { const [c,d]=spots[(i+1)%11];net+=path(`M${n(x+(a-x)*0.25)} ${n(y+(b-y)*0.25)}L${n(a)} ${n(b)}${i%2 ? `L${n(c)} ${n(d)}` : ''}`,{o:0.5})+(i%3 ? path(shape(a,b,r*0.085,6,TAU/12),{o:0.8})+solid(ring(a,b,3),0.9) : solid(shape(a,b,r*0.07,6),0.5)); });
      return [net+path(rows(W*0.05,H*0.84,W*0.3,6),{o:0.5,w:3})+path(cutBox(W*0.62,H*0.83,W*0.32,H*0.08),{o:0.6})+solid(bars(W*0.62+10,H*0.91-6,Math.floor((W*0.32-20)/11),H*0.06),0.4),
        solid(`M${n(x)} ${n(y)}L${at(x,y,r*1.3,-0.5).map(n).join(' ')}A${n(r*1.3)} ${n(r*1.3)} 0 0 1 ${at(x,y,r*1.3,0).map(n).join(' ')}z`,0.16)+path(ring(x,y,r*1.3),{o:0.5,dash:'2 9',w:4})];
    }
  };
  /* The same rim around every scene: a top scale, dots down the right, corner marks. */
  const rim=(W,H) => path(ruler(W*0.28,6,W*0.44),{o:0.45})+path(Array.from({length:12},(_,i) => shape(W-9,H*0.3+i*H*0.035,4,8)).join(''),{o:0.45})
    +path(`M4 34V4H34M${W-34} 4h30v30M4 ${H-34}v30h30M${W-34} ${H-4}h30v-30`,{o:0.7,w:2});

  let shown='',layer=null;
  function show(mode='base') {
    const name=Object.hasOwn(SCENES,mode) ? mode : 'base',W=stage.clientWidth,H=stage.clientHeight,key=`${name} ${W} ${H}`;
    if (!W || key === shown) return;
    shown=key;seed=name.length*7919;
    // In the middle on a phone. On a wide screen it sits between the chat and the side panel, where less covers it.
    const wide=W > 900,x=W*(wide ? 0.64 : 0.5),y=H*(wide ? 0.56 : 0.5),r=Math.min(W*(wide ? 0.24 : 0.36),H*0.3),[still,turning]=SCENES[name](W,H,x,y,r);
    const sheet=(inside,extra='') => `<svg viewBox="0 0 ${W} ${H}" ${extra}>${inside}</svg>`;
    if (!layer) { layer=document.createElement('div');layer.id='hud-art';stage.append(layer);stage.classList.add('has-hud'); }
    layer.dataset.scene=name;
    // Solver marks orbit with the turning layer, so the symbol appears in every mode.
    const orbit=turning+solver(x-r*1.42,y,r*0.13,0.5,0.45)+solver(x+r*1.5,y-r*0.15,r*0.17,1.2,0.4);
    layer.innerHTML=sheet(rim(W,H)+solverField(W,H,x,y,r)+still)+sheet(orbit,`class="hud-turn" style="transform-origin:${n(x)}px ${n(y)}px"`);
  }
  window.addEventListener('resize',() => { if (layer) show(layer.dataset.scene); });
  return {show,scenes:Object.keys(SCENES)};
})();
