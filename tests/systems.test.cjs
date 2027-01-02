const test=require('node:test'),assert=require('node:assert/strict');
const {gpsAddress,asksStatus,asksDiagnostics,diagnose,describe}=require('../js/systems.js');

test('GPS voice phrases give the address', () => {
  for (const [said,address] of [
    ['open gps at 123 Main Street','123 Main Street'],
    ['Open GPS at 221B Baker Street.','221B Baker Street.'],
    ['Cyn, open the GPS at the gym','the gym'],
    ['open maps at 10 Downing Street','10 Downing Street'],
    ['Open Apple Maps to London Bridge','London Bridge'],
    ['please open gps for 5 Oak Road','5 Oak Road'],
    ['open GPS at "Central Park"','Central Park']
  ]) assert.equal(gpsAddress(said),address,said);
});
test('GPS phrases need a real address and the GPS words', () => {
  for (const said of ['open gps','open the pod bay doors','show me my tasks','what time is it','open maps','add open gps to my tasks']) assert.equal(gpsAddress(said),null,said);
});
test('system questions are recognised in many wordings', () => {
  for (const said of [
    'check your systems','check systems','check the system please','run a system check','system status','status report',
    'what is your status','how are your systems running','are your systems running','are all systems on',
    'is your voice on','is voice off','is your hearing on','is the mic on','is on-device AI on','is on device ai off',
    'is the AI on','what AI level are you using','what level are you on','what level of the AI are you using',
    'which AI are you using','what level is it currently using','what AI level is it using','are you using genius',
    'what model of the on-device AI is running'
  ]) assert.equal(asksStatus(said),true,said);
});
test('normal questions are not system checks', () => {
  for (const said of ['','hello','what time is it','open gps at 123 Main Street','what model of car is best','check my tasks','is it raining','are you happy','play a game','what is the capital of France']) assert.equal(asksStatus(said),false,said);
});
test('diagnostic phrases are recognised', () => {
  for (const said of ['run diagnostics','run a diagnostic','run a full diagnostic on yourself','run diagnostics on your systems','do a self check','diagnose yourself','diagnostics','check yourself','test your systems','Cyn, run a quick diagnostic please']) assert.equal(asksDiagnostics(said),true,said);
  for (const said of ['','hello','check your systems','run a system check','check my systems','check yourself in the mirror','test my phone','what time is it','is your voice on']) assert.equal(asksDiagnostics(said),false,said);
});
test('diagnose lists every part with OK or PROBLEM', () => {
  const all=diagnose({storageOk:true,dataOk:true,online:true,offlineReady:true,voiceOwn:true,micOn:true,earsReady:true,aiSaved:true,aiOn:true,aiLabel:'Genius',cloudKey:true});
  assert.match(all,/^Self diagnostics: all checks OK\./);
  for (const part of ['- Storage: OK.','- Saved data: OK.','- Internet: online.','- Offline copy: OK.','- Voice: OK (her own voice).','- Microphone: OK (mic is on).',"- Hearing: OK (Cyn's hearing).",'- On-device AI: OK (on). Level: Genius.','- Cloud AI: OK (Gemini key saved).']) assert.ok(all.includes(part),part);
  const bad=diagnose({});
  assert.match(bad,/^Self diagnostics: 6 problems found\./);
  for (const part of ['- Storage: PROBLEM.','- Saved data: PROBLEM.','- Offline copy: PROBLEM.','- Voice: PROBLEM.','- Microphone: PROBLEM.','- Hearing: PROBLEM.','- On-device AI: off. Nothing downloaded.','- Cloud AI: off (no Gemini key). This is optional.']) assert.ok(bad.includes(part),part);
  assert.match(diagnose({storageOk:true,dataOk:true,offlineReady:true,voiceAvailable:true,micApi:true,speechRecognition:true,online:false}),/^Self diagnostics: all checks OK\./);
  assert.match(diagnose({storageOk:true,dataOk:true,offlineReady:true,voiceAvailable:true,micApi:true,speechRecognition:true}),/^Self diagnostics: all checks OK\./);
  assert.match(diagnose({storageOk:true,dataOk:true,offlineReady:true,voiceAvailable:true,micApi:true,speechRecognition:true,aiSaved:true,aiOn:true,aiLabel:'Light'}),/- On-device AI: OK \(on\)\. Level: Light\./);
  assert.match(diagnose({storageOk:true,dataOk:true,offlineReady:true,voiceAvailable:true,micApi:true,speechRecognition:true,aiSaved:true,aiPaused:true,aiLabel:'Clever'}),/- On-device AI: PROBLEM\. It stopped and needs Try Again\. Level: Clever\./);
});
test('the report names voice, mic, hearing, AI level and cloud state', () => {
  const off=describe({voiceAvailable:true,speechRecognition:true});
  assert.match(off,/^Systems check:/);
  assert.match(off,/Voice: on \(device voice\)/);
  assert.match(off,/Mic: off/);
  assert.match(off,/Hearing: off \(the browser writes speech down instead\)/);
  assert.match(off,/On-device AI: off\. Nothing downloaded\./);
  assert.match(off,/Cloud AI: off/);
  const on=describe({voiceOwn:true,voiceAvailable:true,micOn:true,earsReady:true,speechRecognition:true,aiSaved:true,aiOn:true,aiLabel:'Genius',cloudKey:true});
  assert.match(on,/Voice: on \(her own voice\)/);
  assert.match(on,/Mic: on/);
  assert.match(on,/Hearing: on \(Cyn's hearing\)/);
  assert.match(on,/On-device AI: on\. Level: Genius\./);
  assert.match(on,/Cloud AI: Gemini key saved/);
  for (const level of ['Light','Smart','Clever','Genius']) assert.ok(describe({aiSaved:true,aiOn:true,aiLabel:level}).includes(`Level: ${level}.`),level);
  assert.match(describe({aiSaved:true,aiLabel:'Clever'}),/On-device AI: off\. Saved level: Clever\./);
  assert.match(describe({aiSaved:true,aiPaused:true,aiLabel:'Light'}),/Saved level: Light\. It stopped and needs Try Again\./);
  assert.match(describe({aiDownloading:true,aiLabel:'Genius'}),/On-device AI: downloading Genius\./);
  assert.match(describe({}),/Voice: off \(this browser cannot speak\)/);
});
