/* The microphone. One tap turns it on and it stays on, message after message, until it is tapped off.
   It rests while Cyn thinks, talks or rings (so she never hears herself) and while he types. Phones can drop a listening session without saying so, so nothing here waits
   forever: every session ends, the button goes back to normal, and the line below says why.
   The listening itself is Cyn's own hearing (js/cyn-hearing.js) once it is downloaded, else the browser's. */
const MIC_READY='HUD: READY · Natural intent matcher active · 4s silence buffer.';
const SEND_AFTER_MS=4000, SOONEST_MS=600, STOP_MS=1000, WRITING_MS=20000, STUCK_START_MS=2500;
const LOOK_MS=200;            // how often a resting mic checks whether it is his turn again
const ECHO_MS=500;            // after her last word, so the end of it is not heard as his
const REFRESH_MS=30000;       // a phone's own recognition can go deaf without saying so
const TRIES=6, STEADY_MS=3000; // a mic that keeps closing at once is given up
const LONGEST_TALK_MS=180000; // a voice that never says it is done must not keep the mic closed
const AWAY_MS=300000;         // gone longer than this: the mic is off when he comes back
const AWAKE_MS=600000;        // the screen stays on this long after the last words
const STOP_WORDS=/^(?:(?:hey |ok(?:ay)? )?cyn,? )?(?:please )?(?:stop listening|(?:turn|switch|shut) (?:off (?:the |your )?(?:mic|microphone)(?: mode)?|(?:the |your )?(?:mic|microphone)(?: mode)? off)|(?:mic|microphone) off)(?:,? please)?[.! ]*$/i;
const MIC_ERRORS={
  'not-allowed':'This site is not allowed to use the mic. Allow Microphone for this site, then tap Mic again.',
  'service-not-allowed':'Speech recognition is off. Turn on Dictation in your keyboard settings, then tap Mic again.',
  'audio-capture':'The mic is busy or missing. Close other apps using it, then tap Mic again.',
  'hearing':'My hearing stopped. The mic uses this device\'s own for now. Tap Mic again.',
  'network':'Speech recognition could not connect. Check the internet, then tap Mic again.'
};
let micSession=null, micSendTimer=null, lastNoteAt=0;
let micOn=false, micLoop=null, micTyping=false, micTries=0, nextTryAt=0, herTurnAt=0, hiddenAt=0, lastWordsAt=0, nextAwakeAt=0;
function showMic(text,active) {
  const button=document.getElementById('mic-btn');
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
  document.getElementById('mic-status').textContent=text;
}
/* Forget the session first, so its late events are ignored, then shut the real one down. */
function endSession(keep) {
  const session=micSession;
  micSession=null;
  clearTimeout(micSendTimer);micSendTimer=null;
  if (session) {
    clearTimeout(session.timer);
    try { session.recognition.keep=keep;session.recognition.abort(); } catch (_) { /* already closed */ }
  }
}
/* Off, until he taps Mic again. */
function closeMic(text=MIC_READY) {
  micOn=micTyping=false;
  clearInterval(micLoop);micLoop=null;
  endSession(false);CynEars.letGo();
  showMic(text,false);
  letSleep();
}
/* Resting: still on, and it opens by itself when it is his turn (see watchMic). */
function pauseMic() {
  if (!micOn) { closeMic();return; }
  endSession(true);
  micTyping=false;
  showMic('HUD: MIC ON. One moment...',true);
}
/* Called right before she makes a sound. The microphone is given back first: with it open, an iPhone
   plays her quietly and headphones sound like a phone call. If he is in the middle of a sentence, he goes first. */
function herTurn() {
  CynEars.letGo();
  if (micOn && micSession && !micSession.heard && !micSession.recognition.pending) endSession(false);
}
function herSound() {
  if (alarm?.startedAt) return true;
  const talking=CynVoice.talking() || Boolean(window.speechSynthesis?.speaking);
  if (!talking) { herTurnAt=0;return false; }
  herTurnAt=herTurnAt || Date.now();
  return Date.now()-herTurnAt < LONGEST_TALK_MS;
}
function watchMic() {
  if (!micOn || document.hidden) return;
  if (!needsScreen()) letSleep();
  else if (Date.now() >= nextAwakeAt) { nextAwakeAt=Date.now()+10000;keepAwake(); }
  if (micSession || micSendTimer) return;
  const resting=sending ? 'Cyn is thinking...' : herSound() ? 'I listen again when Cyn is done talking.' : micTyping ? 'Waiting while you type. Tap Send, or empty the box.' : '';
  if (resting) {
    nextTryAt=Math.max(nextTryAt,Date.now()+(sending || micTyping ? 0 : ECHO_MS));
    showMic(`HUD: MIC ON. ${resting}`,true);
  } else if (Date.now() >= nextTryAt) openMic();
}
const micNeedsScreen=() => micOn && Date.now()-lastWordsAt < AWAKE_MS;
const micKind=() => CynEars.ready() ? CynEars.Listening : window.SpeechRecognition || window.webkitSpeechRecognition;
function sendHeard() {
  const input=document.getElementById('chat-input');
  endSession(true);
  if (micOn && STOP_WORDS.test(input.value.trim())) { input.value='';closeMic('HUD: Mic is off. Tap Mic when you want me.');return; }
  if (!input.value.trim()) { pauseMic();return; }
  if (!sending) { sendMessage();return; }
  // She is busy, for example with a photo. His words wait their turn.
  showMic('HUD: MIC ON. Sending when Cyn is done.',true);
  micSendTimer=setTimeout(sendHeard,500);
}
function toggleVoice() {
  if (!micKind()) { alert("This browser cannot turn speech into words. Open Base and download Cyn's hearing, then tap Mic again."); return; }
  if (micOn) {
    if (micSession?.tappedAt && !micSession.live) {
      // A second tap right after the first is a double tap. Later it means the phone never answered: try afresh.
      if (Date.now()-micSession.tappedAt >= STUCK_START_MS) { endSession(false);openMic(Date.now()); }
      return;
    }
    micOn=false;
    if (micSession?.live && !micSession.stopping) finishListening(micSession); else closeMic();
    return;
  }
  if (micSession) { closeMic();return; } // tapped off a moment ago, still writing the last words
  unlockSound();unlockVoice(); // her answers come without a tap, so this one has to open the sound
  stopTalking();
  closeMic();
  micOn=true;micTries=0;nextTryAt=0;lastWordsAt=Date.now();
  micLoop=setInterval(watchMic,LOOK_MS);
  openMic(Date.now());
}
/* Tapped off: give the phone a moment to hand over the last words, then close whatever it does. */
function finishListening(session) {
  if (session.stopping) { closeMic(); return; }
  session.stopping=true;
  clearTimeout(session.timer);clearTimeout(micSendTimer);
  if (session.recognition.pending) showMic('HUD: Writing down your last words...',true);
  session.timer=setTimeout(() => { if (micSession === session) stopped(session); },session.recognition.pending ? WRITING_MS : STOP_MS);
  try { session.recognition.stop(); } catch (_) { closeMic(); }
}
function stopped(session) {
  if (session.sendWhenDone) sendHeard();
  else if (micOn) { const typing=micTyping;pauseMic();micTyping=typing; }
  else closeMic();
}
/* Send tapped while her hearing still writes the last words down: they go along. */
function sendAfterWriting() {
  const session=micSession;
  if (!session?.recognition.pending) return false;
  session.sendWhenDone=true;
  if (!session.stopping) finishListening(session);
  return true;
}
/* `tappedAt` is only there when he just tapped Mic himself. */
function openMic(tappedAt=0) {
  const SpeechRec=micKind();
  if (!SpeechRec) { closeMic("HUD: This browser cannot turn speech into words. Download Cyn's hearing in Base.");return; }
  // Her voice and the mic share the phone's audio; she stops talking first.
  stopTalking();
  const recognition=new SpeechRec();
  const session=micSession={recognition,live:false,stopping:false,heard:'',error:'',tappedAt,liveAt:0,timer:null};
  const current=() => micSession === session;
  useSpeaker('mic',false); // a ringing alarm must not keep the mic closed
  recognition.continuous=true;
  recognition.interimResults=true;
  recognition.lang='en-US';
  recognition.onstart=() => {
    if (!current()) return;
    session.live=true;session.liveAt=Date.now();
    showMic('HUD: LISTENING... take your time.',true);
    if (SpeechRec !== CynEars.Listening) session.timer=setTimeout(() => { if (current()) { endSession(false);micTries=0; } },REFRESH_MS);
  };
  recognition.onresult=event => {
    if (!current()) return;
    clearTimeout(session.timer);clearTimeout(micSendTimer);
    session.heard=CynHearing.tidy(CynHearing.joinHeard(Array.from(event.results,result => result[0].transcript)));
    document.getElementById('chat-input').value=session.heard;
    lastWordsAt=Date.now();
    SolverRing.heard();
    if (session.stopping) { if (!event.more) session.timer=setTimeout(() => { if (current()) stopped(session); },STOP_MS); }
    else if (!event.more) {
      // Her hearing needs a moment to write. That moment counts as part of the pause.
      micSendTimer=setTimeout(sendHeard,Math.max(SOONEST_MS,SEND_AFTER_MS-(event.quietMs || 0)));
      if (event.quietMs) showMic('HUD: Got it. Sending in a moment, or keep talking.',true);
    }
  };
  // Only her own hearing reports these two: he goes on talking, and she writes at a pause.
  recognition.onspeaking=() => {
    if (!current()) return;
    clearTimeout(session.timer);clearTimeout(micSendTimer);micSendTimer=null;
    if (performance.now()-lastNoteAt > 300) { lastNoteAt=performance.now();SolverRing.heard();showMic('HUD: LISTENING... take your time.',true); }
  };
  recognition.onwriting=() => { if (current() && !session.stopping) showMic('HUD: Writing that down...',true); };
  recognition.onerror=event => { session.error=event.error; };
  recognition.onend=() => {
    if (!current()) return;
    clearTimeout(session.timer);
    micSession=null;
    const problem=MIC_ERRORS[session.error],lasted=session.liveAt && Date.now()-session.liveAt > STEADY_MS;
    if (session.stopping && problem) closeMic(`HUD: ${problem}`);
    else if (session.stopping) stopped(session);
    // The phone may close the mic at a pause. What it heard is still sent when the pause is over.
    else if (session.heard && micSendTimer) showMic('HUD: Sending in a moment. Tap the text box to edit first.',true);
    // Some phones want a new tap now and then. That is not the same as "never allowed".
    else if (session.error === 'not-allowed' && !tappedAt) closeMic('HUD: Your device turned the mic off. Tap Mic to go on. Allow Microphone for this site to stop that.');
    else if (problem && (tappedAt || !['audio-capture','network'].includes(session.error)) && session.error !== 'hearing') closeMic(`HUD: ${problem}`);
    else {
      // Silence, a phone call or a hiccup: it opens again by itself, slower each time it fails at once.
      micTries=lasted || session.error === 'no-speech' ? 0 : micTries+1;
      if (micTries >= TRIES) closeMic(problem ? `HUD: ${problem}` : 'HUD: The mic keeps closing by itself. Tap Mic to try again.');
      else { nextTryAt=Date.now()+300*2**micTries;showMic('HUD: MIC ON. Opening it again...',true); }
    }
  };
  showMic('HUD: Opening the mic...',true);
  try { recognition.start(); } catch (_) { closeMic('HUD: The mic did not open. Tap Mic to try again.');return; }
  // A phone can also never answer. He can tap it off; by itself it tries again.
  if (!tappedAt && SpeechRec !== CynEars.Listening) session.timer=setTimeout(() => { if (current() && !session.live) { endSession(false);if (++micTries >= TRIES) closeMic('HUD: The mic did not open. Tap Mic to try again.'); } },STUCK_START_MS);
}
/* Touching the text box means "let me edit": stop listening and do not send by itself. The mic
   waits until that message is sent or the box is left empty. Words still being written down arrive first, unless he starts typing. */
['pointerdown','focus','input'].forEach(type => document.getElementById('chat-input').addEventListener(type,() => {
  if (type !== 'input' && micSession?.recognition.pending) { micTyping=micOn;micSession.sendWhenDone=false;if (!micSession.stopping) finishListening(micSession); }
  else if (micOn || micSession || micSendTimer) { pauseMic();micTyping=micOn; }
}));
document.getElementById('chat-input').addEventListener('blur',event => { if (!event.target.value.trim()) micTyping=false; });
/* Off the screen nothing listens. Back soon, it goes on; words he had not sent stay in the box. */
document.addEventListener('visibilitychange',() => {
  if (!micOn) { if (document.hidden && micSession) closeMic();return; }
  if (document.hidden) {
    hiddenAt=Date.now();
    endSession(false);CynEars.letGo();
    micTyping=Boolean(document.getElementById('chat-input').value.trim());
    showMic('HUD: MIC ON. Paused while you are away.',true);
  } else if (Date.now()-hiddenAt > AWAY_MS) closeMic('HUD: The mic went off while you were away. Tap Mic to talk.');
  else { micTries=0;nextTryAt=0; }
});
