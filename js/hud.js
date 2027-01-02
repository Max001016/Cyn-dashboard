/* The line drawing behind each mode. The Absolute Solver's sign is the main shape in every one, and the mode decides
   what it is doing there: the sun of Planning's orbits, the spokes of Engineering's gear, the seal on Library's book.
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
  const hazard=(x,y,wide,tall) => Array.from({length:Math.floor((wide-tall)/(tall*1.3))},(_,i) => `M${n(x+i*tall*1.3+tall)} ${n(y)}h${n(tall*0.65)}l${n(-tall)} ${n(tall)}h${n(-tall*0.65)}z`).join('');
  const wave=(x,y,wide,tall,turns,jagged=false) => { let d='';for (let i=0;i<=160;i++) { const t=i/160,beat=jagged ? Math.exp(-(((t*turns)%1-0.5)**2)*120)*(Math.sin(t*turns*TAU*3)) : Math.sin(t*turns*TAU);d+=`${i ? 'L' : 'M'}${n(x+t*wide)} ${n(y+beat*tall)}`; } return d; };
  const callout=(x,y,dx,dy,text) => path(`M${n(x)} ${n(y)}l${dx} ${dy}h${dx > 0 ? 46 : -46}`,{o:0.7})+path(ring(x,y,5),{o:0.8})+words(dx > 0 ? x+dx+52 : x+dx-52-text.length*8.6,y+dy+4,text,10);

  /* The Solver's sign, two across and centred on 0,0. The arm is the one js/solver.js draws in the corner. */
  const ARM='M-.065-.24Q-.03-.42-.032-.6L-.135-.66L0-1L.135-.66L.032-.6Q.03-.42.065-.24z', HEX=size => `M${[0,1,2,3,4,5].map(i => `${(Math.sin(i*TAU/6)*size).toFixed(3)} ${(-Math.cos(i*TAU/6)*size).toFixed(3)}`).join('L')}z`;
  const placed=(x,y,size,turn,inside) => `<g class="sign" transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(size)})">${inside}</g>`;
  const ink=(d,o,more='') => `<path d="${d}" fill="currentColor" fill-rule="evenodd" opacity="${o}"${more}/>`;
  /* tip: 'arrow', 'ring' (a circle around each arrow) or 'hex' (a small hexagon instead of it). four: the crossed sign with four arms.
     A wide faint outline under it stands in for a glow: real blur would be slow on a phone. */
  function sign(x,y,size,{turn=0,tip='arrow',four=false,o=0.9,glow=size > 40}={}) {
    const arm=tip === 'hex' ? `M-.06-.24L-.03-.66H.03L.06-.24z${HEX(0.17).replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,a,b) => `${a} ${(b-0.83).toFixed(3)}`)}${HEX(0.11).replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,a,b) => `${a} ${(b-0.83).toFixed(3)}`)}` : ARM;
    const body=`${HEX(0.3)}${HEX(0.245)}`;let arms='',halo='';
    for (const at of four ? [60,120,240,300] : [0,120,240]) {
      arms+=`<g transform="rotate(${at})">${ink(arm,1)}${tip === 'ring' ? '<circle cy="-.8" r=".25" fill="none" stroke="currentColor" stroke-width=".022" opacity=".75"/>' : ''}</g>`;
      halo+=`<path d="${arm}" transform="rotate(${at})"/>`;
    }
    if (four) for (const at of [0,90,180,270]) arms+=`<path d="M-.1-.36L0-.46L.1-.36L0-.4z" transform="rotate(${at})" fill="currentColor"/>`;
    return placed(x,y,size,turn,`${glow ? [[0.16,0.10],[0.07,0.16]].map(([w,faint]) => `<g fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round" opacity="${faint}">${halo}<path d="${HEX(0.3)}"/></g>`).join('') : ''}<g opacity="${o}">${arms}${ink(body,1)}${ink(HEX(0.19),1)}</g>`);
  }
  /* A ribbed arm that bends from one place to another and ends in a claw, or in a six-sided eye. */
  function limb(x,y,bendX,bendY,toX,toY,wide,end='claw',o=0.5) {
    const steps=16,left=[],right=[];let ribs='';
    const spot=t => [(1-t)**2*x+2*t*(1-t)*bendX+t*t*toX,(1-t)**2*y+2*t*(1-t)*bendY+t*t*toY];
    for (let i=0;i<=steps;i++) {
      const t=i/steps,[a,b]=spot(t),[c,d]=spot(t+0.01),way=Math.atan2(d-b,c-a)+TAU/4,w=wide*(1-t*0.72)*(i%2 ? 0.78 : 1),p=at(a,b,w,way),q=at(a,b,-w,way);
      left.push(p);right.unshift(q);if (i && i < steps) ribs+=`M${p.map(n).join(' ')}L${q.map(n).join(' ')}`;
    }
    const skin=`M${[...left,...right].map(pair => pair.map(n).join(' ')).join('L')}z`,[a,b]=spot(0.99),way=Math.atan2(toY-b,toX-a),size=wide*1.5;let tip='';
    if (end === 'eye') tip=solid(shape(toX,toY,size,6,way),o*0.3)+path(shape(toX,toY,size,6,way),{o:o*1.5,w:2})+path(ring(toX,toY,size*0.55),{o:o*1.5})+solid(ring(toX,toY,size*0.28),Math.min(1,o*1.9));
    else for (const turn of [-0.75,0,0.75]) { const [c,d]=at(toX,toY,size*2.1,way+turn*0.55),[e,f]=at(toX,toY,size*1.1,way+turn*1.5),[g,h]=at(toX,toY,size*0.45,way+turn*1.5+0.9);tip+=solid(`M${n(toX)} ${n(toY)}Q${n(e)} ${n(f)} ${n(c)} ${n(d)}Q${n(g)} ${n(h)} ${n(toX)} ${n(toY)}z`,Math.min(1,o*1.5)); }
    return solid(skin,o*0.32)+path(skin,{o,w:1.3})+path(ribs,{o:o*0.8})+tip;
  }
  /* Six-sided cells growing out of one spot, thinner the further they get. */
  function cells(x,y,size,reach) {
    let lines='',full='';const stepX=size*1.732,stepY=size*1.5;
    for (let row=-reach;row<=reach;row++) for (let i=-reach;i<=reach;i++) {
      const a=x+(i+(row&1)/2)*stepX,b=y+row*stepY,far=Math.hypot(a-x,b-y)/(reach*stepX),luck=random();
      if (luck < far*0.95) continue;
      const cell=shape(a,b,size*0.86,6,TAU/12);if (luck > 0.86) full+=cell; else lines+=cell;
    }
    return path(lines,{o:0.5,w:1.3})+solid(full,0.4);
  }
  /* One of the Solver's message windows, with torn corners. */
  function notice(x,y,w,h,title,line) {
    const size=Math.min(h*0.3,w*0.14),left=x+size*2.5,room=x+w-left-12,big=Math.min(h*0.2,room/(title.length*0.62));
    const text=(at,words,px,o,wide=words.length*px*0.6) => `<text x="${n(left)}" y="${n(at)}" font-size="${n(px)}" font-weight="700" textLength="${n(Math.min(room,wide))}" lengthAdjust="spacingAndGlyphs" font-family="ui-monospace,Menlo,monospace" fill="currentColor" opacity="${o}">${words}</text>`;
    let torn='';for (let i=0;i<4;i++) torn+=box(x-12+random(0,10),y+20+i*4,random(18,34),2)+box(x+w-26+random(0,10),y-7+i*4,random(16,30),2)+box(x-14+random(0,16),y+h+5+i*4,random(30,70),1.6);
    return `<path d="${box(x,y,w,h)}" fill="#080703" opacity="0.6"/>`+path(box(x,y,w,h)+`M${n(x)} ${n(y+22)}h${n(w)}`,{o:0.9,w:2.4})+path(box(x,y,w,h),{o:0.18,w:8})+words(x+9,y+15.5,'SYS//:',11,0.95)+solid(torn,0.75)
      +sign(x+size*1.3,y+22+(h-22)*0.53,size,{glow:false})+text(y+22+(h-22)*0.48,title,big,0.95)+text(y+22+(h-22)*0.48+big*0.95,line,Math.max(8,big*0.52),0.8);
  }
  const caption=(x,y,text,size=11) => `<path d="${cutBox(x-text.length*(size*0.3+1.5)-9,y-size*1.15,text.length*(size*0.6+3)+15,size*1.65,5)}" fill="#080703" opacity="0.8"/><text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="700" letter-spacing="3" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" fill="currentColor">${text}</text>`;

  /* Each scene: what stands still, and what turns around the middle. W and H are the window, x and y the middle of the
     main drawing, r its size. tight is true when the drawing fills the chat's whole width; span is that width. */
  const SCENES={
    base(W,H,x,y,r,tight) {
      let globe=path(ring(x,y,r*1.02),{o:0.5,w:1.6});
      for (const part of [0.35,0.75]) globe+=oval(x,y,r*part,r*1.02,16,{o:0.3});
      for (const part of [-0.7,-0.35,0,0.35,0.7]) { const wide=r*1.02*Math.sqrt(1-part*part);globe+=`<g transform="rotate(16 ${n(x)} ${n(y)})">${path(`M${n(x-wide)} ${n(y+part*r)}a${n(wide)} ${n(wide*0.16)} 0 0 0 ${n(2*wide)} 0`,{o:0.28})}</g>`; }
      const side=tight ? 1.25 : 1.95;
      return [globe+limb(x-r*side,y+r*1.15,x-r*1.25,y-r*0.1,x-r*0.62,y-r*0.28,r*0.085)+limb(x+r*side,y+r*1.15,x+r*1.25,y-r*0.1,x+r*0.62,y-r*0.28,r*0.085)
        +path(ring(x,y,r*0.4),{o:0.6,w:2})+sign(x,y,r*1.04,{tip:'ring'})+caption(x,y+r*0.86,tight ? 'SOLVER.SYS' : 'ABSOLUTE_SOLVER.SYS'),
        path(spokes(x,y,r*1.1,r*1.16,72),{o:0.6})+path(arc(x,y,r*1.22,0.2,1.5)+arc(x,y,r*1.22,2.4,3.3)+arc(x,y,r*1.22,4.2,5.6),{o:0.7,w:5})];
    },
    night(W,H,x,y,r) {
      // A moon being eaten: the crescent is what is left of it around the hole.
      let sky='';
      for (let i=0;i<46;i++) { const a=random(0,W),b=random(0,H);sky+=i%7 === 0 ? sign(a,b,random(9,15),{turn:random(0,120),o:0.8}) : i%3 ? solid(ring(a,b,random(0.8,1.8)),0.7) : path(shape(a,b,random(3,6),6),{o:0.7}); }
      sky+=solid(`M${n(x+r*0.30)} ${n(y-r*0.95)}A${n(r)} ${n(r)} 0 1 0 ${n(x+r*0.95)} ${n(y+r*0.30)}A${n(r*0.86)} ${n(r*0.86)} 0 1 1 ${n(x+r*0.30)} ${n(y-r*0.95)}z`,0.5);
      for (const [wide,tall,o,w] of [[1.5,0.3,0.35,1.4],[1.3,0.23,0.6,2.4],[1.12,0.16,0.4,1.4]]) sky+=oval(x,y,r*wide,r*tall,-18,{o,w,dash:w > 2 ? `${n(r*0.9)} ${n(r*0.08)}` : ''});
      return [`${sky}<circle cx="${n(x)}" cy="${n(y)}" r="${n(r*0.68)}" fill="#05050a"/>`+path(ring(x,y,r*0.68),{o:0.16,w:14})+path(ring(x,y,r*0.68),{o:0.95,w:3.5})
        +sign(x,y-r*0.02,r*0.5)+caption(x,y+r*0.47,'[NULL]',Math.max(10,r*0.085)),path(ring(x,y,r*1.15),{o:0.5,dash:'3 12'})];
    },
    planning(W,H,x,y,r,tight) {
      // The sign is the sun. Each arm holds on to one world: one step of the plan.
      let sky=path(ring(x,y,r*0.27),{o:0.5});
      [[1.5,0.46,-14,''],[1.25,0.36,-14,'12 9'],[1.35,0.5,-52,'']].forEach(([wide,tall,tilt,dash]) => { sky+=oval(x,y,r*wide,r*tall,tilt,{o:0.5,dash}); });
      [0,1,2].forEach(i => {
        const [a,b]=at(x,y,r*0.98,-TAU/4+i*TAU/3),size=r*[0.15,0.19,0.17][i];
        sky+=`<circle cx="${n(a)}" cy="${n(b)}" r="${n(size)}" fill="#0b0a04"/>`+solid(ring(a,b,size),0.3)+path(ring(a,b,size),{o:0.9,w:2})+path(ring(a,b,size*1.45),{o:0.5,dash:'5 5'})+sign(a,b,size*0.72,{glow:false,turn:i*40+15,o:0.95});
        if (!tight) sky+=callout(a,b,i === 2 ? -40 : 40,-24,`STEP ${i+1}`);
      });
      const low=tight ? y+r*1.02 : H*0.94;
      return [sky+sign(x,y,r*0.86)+(tight ? caption(x,low,'SOLVE // TODAY') : '')+path(ruler(W*0.06,H*0.955,W*0.5),{o:0.6})+solid(`M${n(W*0.3)} ${n(H*0.955-4)}l-6 -10h12z`,0.9),
        path(spokes(x,y,r*0.52,r*0.56,48),{o:0.6})+path(arc(x,y,r*0.6,0,1.9)+arc(x,y,r*0.6,3.2,4.4),{o:0.6,w:3})];
    },
    engineering(W,H,x,y,r,tight) {
      // A gear whose spokes are the sign, bolted down at the three tips.
      const teeth=18;let gear='';
      for (let i=0;i<teeth;i++) { const t=i*TAU/teeth,w=TAU/teeth;[[0.9,0],[0.9,0.25],[1.04,0.34],[1.04,0.66],[0.9,0.75],[0.9,1]].forEach(([far,part]) => { const [a,b]=at(x,y,r*far,t+w*part);gear+=`${gear ? 'L' : 'M'}${n(a)} ${n(b)}`; }); }
      let bolts='';for (let i=0;i<3;i++) { const [a,b]=at(x,y,r*0.58,TAU/12+i*TAU/3);bolts+=ring(a,b,r*0.11)+shape(a,b,r*0.065,6); }
      const low=y+r*1.16;
      return [path(`M${n(x-r*1.25)} ${n(y)}h${n(r*2.5)}M${n(x)} ${n(y-r*1.25)}v${n(r*2.5)}`,{o:0.4,dash:'18 5 4 5'})
        +path(`M${n(x-r*1.04)} ${n(y)}V${n(low+8)}M${n(x+r*1.04)} ${n(y)}V${n(low+8)}M${n(x-r*1.04)} ${n(low)}h${n(2.08*r)}`,{o:0.6})+solid(`M${n(x-r*1.04)} ${n(low)}l12 -4v8zM${n(x+r*1.04)} ${n(low)}l-12 -4v8z`,0.8)+caption(x,low-7,'[ROTATE]')
        +(tight ? '' : callout(x+r*0.72,y-r*0.72,r*0.45,-r*0.2,'[EDIT]')+callout(x-r*0.72,y-r*0.72,-r*0.45,-r*0.2,'[SCALE]'))
        +path(cutBox(W*0.03,H*0.945,W*0.52,22),{o:0.7})+solid(hazard(W*0.03+12,H*0.945+4,W*0.52-20,14),0.5),
        solid(`${gear}z${ring(x,y,r*0.76)}`,0.16)+path(`${gear}z`,{o:0.85,w:2})+path(ring(x,y,r*0.76),{o:0.8,w:2})+path(bolts,{o:0.6})+sign(x,y,r*0.78,{tip:'hex'})];
    },
    library(W,H,x,y,r,tight,span) {
      // One sealed book in the middle, facing out. The rest carry the same mark on their backs.
      const wide=r*0.66,top=y-r*0.98,low=y+r*0.86,end=Math.min(r*2,tight ? W/2-14 : r*2,span/2-4);let shelf='';
      const row=(left,right) => { while (left < right-9) { const w=Math.min(random(13,30),right-left),tall=random(1.15,1.75)*r,b=low-tall;shelf+=path(box(left,b,w,tall)+`M${n(left+2)} ${n(b+tall*0.12)}h${n(w-4)}M${n(left+2)} ${n(b+tall*0.86)}h${n(w-4)}`,{o:0.65})+(w > 17 && random() > 0.3 ? sign(left+w/2,b+tall*0.34,w*0.36,{glow:false}) : solid(box(left+w*0.3,b+tall*0.25,w*0.4,tall*0.3),0.35));left+=w+3; } };
      row(x-end,x-wide-8);row(x+wide+8,x+end);
      const corners=[[-1,top,1],[1,top,1],[-1,low,-1],[1,low,-1]].map(([side,b,down]) => `M${n(x+side*wide)} ${n(b)}h${n(-side*r*0.22)}L${n(x+side*wide)} ${n(b+down*r*0.22)}z`).join('');
      return [shelf+`<path d="${box(x-wide,top,wide*2,low-top)}" fill="#0b0a04" opacity="0.75"/>`+path(box(x-wide,top,wide*2,low-top),{o:0.95,w:3})+path(box(x-wide+7,top+7,wide*2-14,low-top-14)+`M${n(x-wide+16)} ${n(top)}V${n(low)}`,{o:0.5})+solid(corners,0.55)
        +path(ring(x,y-r*0.14,r*0.56),{o:0.45,dash:'2 7',w:4})+sign(x,y-r*0.12,r*0.52)+caption(x+3,y+r*0.62,'ABSOLUTE',Math.max(10,r*0.1))
        +path(`M${n(x-end-10)} ${n(low+3)}H${n(x+end+10)}`,{o:0.9,w:3})+path(ruler(x-end,low+9,end*2),{o:0.4}),''];
    },
    martialArts(W,H,x,y,r,tight) {
      // The crossed sign, locked on, with three claw marks through it.
      let hit=path(ring(x,y,r)+ring(x,y,r*0.66),{o:0.55,w:1.6});
      for (const shift of [-0.34,0,0.34]) { const a=x+shift*r,w=r*0.05;hit+=solid(`M${n(a+r*0.62)} ${n(y-r*1.15)}L${n(a-r*0.5+w)} ${n(y+r*0.95)}L${n(a-r*0.62)} ${n(y+r*1.18)}L${n(a-r*0.5-w)} ${n(y+r*0.9)}z`,0.3); }
      const wide=Math.min(r*1.7,250),low=y+r*0.72;
      return [hit+sign(x,y,r*1.08,{four:true})
        +`<path d="${cutBox(x-wide/2,low,wide,30)}" fill="#0b0a04" opacity="0.85"/>`+path(cutBox(x-wide/2,low,wide,30),{o:0.9,w:2})+solid(hazard(x-wide/2+4,low+24,wide-4,4),0.8)+caption(x,low+17,'YOU ARE IN RANGE',Math.min(12,wide*0.053))
        +(tight ? '' : path(wave(0,H*0.955,W*0.6,H*0.03,4,true),{o:0.7,w:2})),
        path(arc(x,y,r*1.14,-0.5,0.5)+arc(x,y,r*1.14,2.64,3.64),{o:0.8,w:6})+path(spokes(x,y,r*1,r*1.06,36),{o:0.6})];
    },
    index(W,H,x,y,r,tight) {
      // Everything it has collected hangs off the sign, and the eyes keep watch.
      const side=tight ? 1.22 : 1.9;let net='';
      for (let i=0;i<9;i++) {
        const turn=-TAU/4+(Math.floor(i/3)+0.5)*TAU/3+(i%3-1)*0.42,[a,b]=at(x,y,r*(i%3 === 1 ? 0.62 : 0.9),turn),[c,d]=at(x,y,r*0.28,turn);
        net+=path(`M${n(c)} ${n(d)}L${n(a)} ${n(b)}`,{o:0.5,dash:'4 4'})+path(shape(a,b,r*0.1,6,TAU/12),{o:0.85})+(i%3 === 1 ? sign(a,b,r*0.08,{glow:false}) : solid(shape(a,b,r*0.05,6,TAU/12),0.6));
      }
      return [limb(x-r*side,y-r*1.5,x-r*1.5,y+r*0.3,x-r*0.95,y-r*0.12,r*0.07,'eye')+limb(x+r*side,y-r*1.5,x+r*1.5,y+r*0.3,x+r*0.95,y-r*0.12,r*0.07,'eye')
        +net+sign(x,y,r*1.06,{tip:'hex'})+caption(x,y+r*0.98,'[MAT_COLLECTION]'),
        solid(`M${n(x)} ${n(y)}L${at(x,y,r*1.22,-0.5).map(n).join(' ')}A${n(r*1.22)} ${n(r*1.22)} 0 0 1 ${at(x,y,r*1.22,0).map(n).join(' ')}z`,0.14)+path(ring(x,y,r*1.22),{o:0.5,dash:'2 9',w:4})];
    }
  };
  // What the message window says in each mode.
  const NOTICES={base:['CALLBACKPING','HOST CONNECTED. HELLO.'],night:['[NULL]','LIGHTS OUT. STILL WATCHING.'],planning:['SOLVING_DAY','STEP 1 OF 3. DO NOT RESIST.'],engineering:['EDIT_MATTER','ROTATE / SCALE / TRANSLATE'],
    library:['ARCHIVE.SYS','ALL PAGES RETAINED'],martialArts:['TARGET_LOCK','ATTEMPTING TO SPAR'],index:['MAT_COLLECTION','SEARCHING ALL MATTER']};
  /* Right of the chat on a wide screen, around the corner Solver and never under it: a limb and cells beside it, and
     a window above it when the side panel leaves that much room (free), so its words never show through the panel's. */
  function beside(name,W,H,chat,corner,free) {
    const left=chat.right+14,top=H-corner.h-6,edge=W-corner.w-6,gap=edge-left,room=W-left-46,h=Math.min(132,room*0.38,free),w=Math.min(room,h*2.9);
    return (free ? notice(W-w-22,top-h-28,w,h,...NOTICES[name]) : '')+(gap > 60 ? cells(left+gap*0.45,top+corner.h*0.30,Math.min(15,gap*0.11),4)+limb(left+gap*0.1,H+10,left+gap*0.05,H-corner.h*0.35,left+gap*0.6,H-corner.h*0.42,Math.min(13,gap*0.11),'eye',0.7) : '');
  }
  /* Empty space left and right of the main drawing, when the chat is wide enough to have any. */
  function flanks(x,y,r,chat) {
    const room=(chat.right-chat.left)/2-r*1.35;if (room < 110) return '';
    const left=chat.left+14,right=chat.right-room+24,low=y+r*0.55;let numbers='';
    for (let row=0;row<5;row++) numbers+=words(left,low+row*14,Array.from({length:Math.floor((room-20)/44)},() => Math.floor(random(0,16)).toString(2).padStart(4,'0')).join(' '),9,0.55);
    return numbers+['[TRANSLATE]','[ROTATE]','[SCALE]','[EDIT]','[NULL]'].map((text,i) => path(shape(right,low+i*15-4,5,6,TAU/12),{o:0.8})+(i === 4 ? solid(shape(right,low+i*15-4,3,6,TAU/12),0.9) : '')+words(right+13,low+i*15,text,10,0.7)).join('')
      +cells(left+40,y-r*0.45,13,3);
  }
  /* The same rim around every scene: a top scale, cells down the right, corner marks. */
  const rim=(W,H) => path(ruler(W*0.28,6,W*0.44),{o:0.45})+path(Array.from({length:9},(_,i) => shape(W-9,H*0.24+i*H*0.032,5,6)).join(''),{o:0.55})
    +path(`M4 34V4H34M${W-34} 4h30v30M4 ${H-34}v30h30M${W-34} ${H-4}h30v-30`,{o:0.7,w:2});

  let shown='',middle=0,layer=null,corner=null;
  const chat=document.getElementById('chat-box'),panel=document.querySelector('main > .card:last-child');
  function show(mode='base') {
    const name=Object.hasOwn(SCENES,mode) ? mode : 'base',W=stage.clientWidth,H=stage.clientHeight;
    if (!W) return;
    if (!layer) { layer=document.createElement('div');layer.id='hud-art';corner=document.createElement('div');corner.className='hud-corner';stage.append(corner,layer);stage.classList.add('has-hud'); }
    layer.dataset.scene=name;
    // The main drawing sits behind the chat, the largest space with nothing printed on it.
    const phone=W < 700 || document.body.dataset.device === 'iphone',seen=chat.getBoundingClientRect(),top=seen.top+scrollY,wide=seen.width,tall=seen.height;
    const gap=H-corner.offsetHeight-6-28-(panel.getBoundingClientRect().bottom+scrollY)-22,free=phone || gap < 76 ? 0 : Math.min(132,Math.floor(gap/12)*12);
    // A phone's chat grows and shrinks a little as Safari's bars come and go; that alone is no reason to draw again.
    const key=[name,W,H,phone,free,Math.round(wide/8)].join(' '),centre=top+tall/2;
    if (key === shown && Math.abs(centre-middle) < (phone ? 60 : 12)) return;
    shown=key;middle=centre;seed=name.length*7919;
    const x=seen.left+wide/2,r=Math.min(wide*0.41,Math.max(tall*0.42,phone ? 96 : 0)),y=centre+Math.min(14,tall*0.03),tight=wide < r*3.8;
    const [still,turning]=SCENES[name](W,H,x,y,r,tight,wide),around=phone ? '' : (name === 'library' ? '' : flanks(x,y,r,seen))+beside(name,W,H,seen,{w:corner.offsetWidth,h:corner.offsetHeight},free);
    // Dark behind the sign, as on her own screens, so it stands out without being brighter.
    const shade=`<radialGradient id="hud-dark"><stop offset=".55" stop-color="#060502" stop-opacity=".78"/><stop offset="1" stop-color="#060502" stop-opacity="0"/></radialGradient><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(Math.max(r*1.5,wide*0.56))}" ry="${n(r*1.5)}" fill="url(#hud-dark)"/>`;
    // The turning part is a square just big enough for itself: less for the screen to keep in memory and redraw than a whole window.
    const reach=r*1.34,square=`left:${n(x-reach)}px;top:${n(y-reach)}px;width:${n(reach*2)}px;height:${n(reach*2)}px`;
    layer.innerHTML=`<svg viewBox="0 0 ${W} ${H}">${rim(W,H)+shade+around+still}</svg>${turning ? `<svg class="hud-turn" viewBox="${n(x-reach)} ${n(y-reach)} ${n(reach*2)} ${n(reach*2)}" style="${square}">${turning}</svg>` : ''}`;
  }
  const again=() => { if (layer) show(layer.dataset.scene); };
  window.addEventListener('resize',again);const sizes=new ResizeObserver(again);sizes.observe(chat);sizes.observe(panel);
  return {show,scenes:Object.keys(SCENES)};
})();
