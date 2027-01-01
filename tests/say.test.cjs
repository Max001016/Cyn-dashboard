const test=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const say=require('../js/say.js'),{robot,pitchTrack}=require('../js/robot-voice.js'),persona=require('../js/persona.js');
const words=say.parseWords(readFileSync('vendor/voice/words.txt','utf8'));
const tidy=text => say.spoken(text).replace(/\s+/g,' ').replace(/ ([.,])/g,'$1').trim();
test('numbers, times, prices and sums are said as words',() => {
  for (const [text,want] of [
    ['It is 3:45 PM.','It is three forty five pee em'],['It is 9:05 AM','It is nine oh five ay em'],['3:00','three'],
    ['2 + 3 × 4 equals 14.','two plus three times four equals fourteen.'],['10 - 4 = 6','ten minus four equals six'],['-5°F','minus five degrees'],
    ['$3.99','three dollars and ninety nine cents'],['1,250','one thousand two hundred fifty'],['0.5','zero point five'],['29%','twenty nine percent'],
    ['in 1965','in nineteen sixty five'],['in 2027','in two thousand twenty seven'],['January 1st','January first'],['the 22nd','the twenty second'],
    ['p.120/412','page one hundred twenty of four hundred twelve'],['a 90s timer','a ninety seconds timer'],['Dune: page 30','Dune: page thirty']
  ]) assert.equal(tidy(text),want,text);
});
test('every built-in line and odd text becomes sounds her voice AI knows, and no word is silent',() => {
  const all=[...Object.values(persona.chatter).flat(),...Object.values(persona.hellos).flat(),...persona.asides,...persona.actions,persona.timerDone,persona.stretch(45)];
  assert.ok(all.length > 90);
  for (const line of all) {
    const spoken=say.sounds(line,words);
    assert.equal(say.tokens(spoken).length,[...spoken].length,line);
    for (const word of say.spoken(line).match(/[A-Za-z']+/g)) assert.ok(say.sounds(word,words),`${word} in ${line}`);
  }
  for (const name of ['Cyn','Yotei','Taizo','capoeira','ChatGPT','watchlist','PETG','NASA','Łukasz','brr']) assert.ok(say.tokens(say.sounds(name,words)).length > 1,name);
  for (const empty of ['','   ','...','🎙️','()']) assert.equal(say.sentences(empty).length ? say.sounds(empty,words) : '','',empty);
});
test('long answers are cut into speakable pieces and nothing is lost',() => {
  const long='word '.repeat(400)+'end.';
  const parts=say.sentences(long);assert.ok(parts.every(part => part.length <= 240));assert.equal(parts.join(' ').replace(/\s+/g,' '),long);
  assert.deepEqual(say.sentences('Giggle. It is 3.5 miles. I see you'),['Giggle. It is 3.5 miles.','I see you']);
});
test('the robot effect is low and flat with a turn at the end, and survives silence',() => {
  const rate=24000,voice=Float32Array.from({length:rate*2},(_,i) => { const hz=180+60*Math.sin(i/rate*3);let v=0;for (let k=1;k<9;k++) v+=Math.sin(2*Math.PI*hz*k*i/rate)/k;return v*0.2; });
  const out=robot(voice,rate),heard=pitchTrack(out,rate).f.filter(Boolean).sort((a,b) => a-b),at=share => heard[Math.floor(heard.length*share)];
  assert.ok(at(0.5) > 210 && at(0.5) < 235,at(0.5));const spread=at(0.75)/at(0.25);assert.ok(spread < 1.1,String(spread)); // 1.6 going in
  const end=seed => pitchTrack(robot(voice,rate,{seed,glitch:0}),rate).f.filter(Boolean).slice(-6)[0];assert.ok(end(1)/end(3) > 1.1,'up on some lines, down on others');
  assert.ok(out.every(v => Number.isFinite(v) && Math.abs(v) <= 0.86));
  assert.equal(robot(new Float32Array(rate),rate).length,0);
  const clean=robot(voice,rate,{glitch:0}).length;let stuck=0;
  for (let seed=1;seed<=60;seed++) { const extra=robot(voice,rate,{seed:seed*7919}).length-clean;if (extra > 500) stuck++;assert.ok(extra < rate*0.08,'sticks once at most'); }
  assert.ok(stuck < 15,`${stuck} of 60 sentences stutter`);
});
