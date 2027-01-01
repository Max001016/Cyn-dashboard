const test=require('node:test'),assert=require('node:assert/strict');
const {detect}=require('../js/devices.js'),{timerRequest}=require('../js/commands.js'),{pickVoice}=require('../js/persona.js');
const SAFARI='AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/604.1';
test('opens on the tab for the device it is on',() => {
  for (const [userAgent,maxTouchPoints,want] of [
    [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${SAFARI}`,5,'iphone'],
    [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI}`,5,'ipad'], // how an iPad introduces itself
    [`Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) ${SAFARI}`,5,'ipad'],
    [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI}`,0,'computer'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0',10,'computer'], // touch-screen laptop
    ['Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/143.0.0.0 Mobile Safari/537.36',5,'iphone'],
    ['Mozilla/5.0 (Linux; Android 16; Tablet) Chrome/143.0.0.0 Safari/537.36',5,'ipad'],
    ['',0,'computer']
  ]) assert.equal(detect({userAgent,maxTouchPoints}),want,userAgent);
});
test('asks about a running timer are not new timers or list items',() => {
  for (const said of ['stop the timer','Cyn, cancel my timer please','turn off the timer','end timer','remove the timer']) assert.equal(timerRequest(said),'stop',said);
  for (const said of ['how much time is left','how long left on the timer?','time left','how many minutes are left on my timer','how much time do I have left']) assert.equal(timerRequest(said),'left',said);
  for (const said of ['set a 5 minute timer','stop','remove milk from tasks','how long is Dune','stop the music','add a timer to my shopping list','how much time does pasta take']) assert.equal(timerRequest(said),null,said);
});
test('her voice is an English one even when the device lists another language first',() => {
  const v=(name,lang) => ({name,lang,voiceURI:name});
  const majed=v('Majed','ar-001');
  assert.equal(pickVoice([majed,v('Daniel','en-GB'),v('Samantha','en-US')]).name,'Samantha');
  assert.equal(pickVoice([majed,v('Microsoft David - English (United States)','en-US'),v('Microsoft Zira - English (United States)','en-US')]).name,'Microsoft Zira - English (United States)');
  assert.equal(pickVoice([majed,v('Microsoft Zira - English (United States)','en-US'),v('Microsoft Ana Online (Natural) - English (United States)','en-US')]).name,'Microsoft Ana Online (Natural) - English (United States)');
  assert.equal(pickVoice([majed,v('Daniel','en-GB')]).name,'Daniel');
  assert.equal(pickVoice([majed]),null);
  assert.equal(pickVoice([]),null);
});
