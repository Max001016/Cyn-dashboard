/* The microphone. Phones can drop a listening session without saying so, so nothing here waits
   forever: every session ends, the button goes back to normal, and the line below says why. */
const MIC_READY='HUD: READY · Natural intent matcher active · 4s silence buffer.';
const SEND_AFTER_MS=4000, NO_SPEECH_MS=10000, STOP_MS=1000, STUCK_START_MS=2500;
const MIC_ERRORS={
  'not-allowed':'This site is not allowed to use the mic. Allow Microphone for this site, then tap Mic again.',
  'service-not-allowed':'Speech recognition is off. Turn on Dictation in your keyboard settings, then tap Mic again.',
  'audio-capture':'The mic is busy or missing. Close other apps using it, then tap Mic again.',
  'network':'Speech recognition could not connect. Check the internet, then tap Mic again.'
};
let micSession=null, micSendTimer=null;
function showMic(text,active) {
  const button=document.getElementById('mic-btn');
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
  document.getElementById('mic-status').textContent=text;
}
/* Forget the session first, so its late events are ignored, then shut the real one down. */
function closeMic(text=MIC_READY) {
  const session=micSession;
  micSession=null;
  clearTimeout(micSendTimer);micSendTimer=null;
  if (session) {
    clearTimeout(session.timer);
    try { session.recognition.abort(); } catch (_) { /* already closed */ }
  }
  showMic(text,false);
}
function sendHeard() {
  closeMic();
  if (!document.getElementById('chat-input').value.trim()) return;
  if (sending) showMic('HUD: Cyn is still answering. Your words are kept; tap Send when she is done.',false);
  else sendMessage();
}
function toggleVoice() {
  const SpeechRec=window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) { alert('Speech recognition is not supported in this browser.'); return; }
  if (micSession) {
    // A second tap while it opens is a double tap, unless it has been stuck for a while.
    if (!micSession.live && Date.now()-micSession.openedAt < STUCK_START_MS) return;
    if (micSession.live) { finishListening(micSession); return; }
  }
  closeMic();
  openMic(SpeechRec,false);
}
/* Tapped off: give the phone a moment to hand over the last words, then close whatever it does. */
function finishListening(session) {
  if (session.stopping) { closeMic(); return; }
  session.stopping=true;
  clearTimeout(session.timer);clearTimeout(micSendTimer);
  session.timer=setTimeout(() => { if (micSession === session) closeMic(); },STOP_MS);
  try { session.recognition.stop(); } catch (_) { closeMic(); }
}
function openMic(SpeechRec,isRetry) {
  // Her voice and the mic share the phone's audio; she stops talking first.
  try { window.speechSynthesis?.cancel(); } catch (_) { /* no voice on this device */ }
  const recognition=new SpeechRec();
  const session=micSession={recognition,live:false,stopping:false,heard:'',error:'',openedAt:Date.now(),timer:null};
  const current=() => micSession === session;
  recognition.continuous=true;
  recognition.interimResults=true;
  recognition.lang='en-US';
  recognition.onstart=() => {
    if (!current()) return;
    session.live=true;
    showMic('HUD: LISTENING... take your time.',true);
    session.timer=setTimeout(() => { if (current()) closeMic('HUD: I did not hear anything. Tap Mic to try again.'); },NO_SPEECH_MS);
  };
  recognition.onresult=event => {
    if (!current()) return;
    clearTimeout(session.timer);clearTimeout(micSendTimer);
    session.heard=Array.from(event.results,result => result[0].transcript.trim()).filter(Boolean).join(' ');
    document.getElementById('chat-input').value=session.heard;
    if (session.stopping) session.timer=setTimeout(() => { if (current()) closeMic(); },STOP_MS);
    else micSendTimer=setTimeout(sendHeard,SEND_AFTER_MS);
  };
  recognition.onerror=event => { session.error=event.error; };
  recognition.onend=() => {
    if (!current()) return;
    clearTimeout(session.timer);
    micSession=null;
    if (session.stopping) closeMic();
    // The phone may close the mic at a pause. What it heard is still sent when the pause is over.
    else if (session.heard) showMic('HUD: Sending in a moment. Tap the text box to edit first.',false);
    else if (MIC_ERRORS[session.error]) closeMic(`HUD: ${MIC_ERRORS[session.error]}`);
    else if (!isRetry && session.error !== 'no-speech') {
      micSession={...session,live:false,openedAt:Date.now()};
      const waiting=micSession;
      waiting.timer=setTimeout(() => { if (micSession === waiting) openMic(SpeechRec,true); },300);
      showMic('HUD: Opening the mic...',true);
    } else closeMic(session.error === 'no-speech' ? 'HUD: I did not hear anything. Tap Mic to try again.' : 'HUD: The mic closed by itself. Tap Mic to try again.');
  };
  showMic('HUD: Opening the mic...',true);
  try { recognition.start(); } catch (_) { closeMic('HUD: The mic did not open. Tap Mic to try again.'); }
}
/* Touching the text box means "let me edit": stop listening and do not send by itself. */
['pointerdown','focus','input'].forEach(type => document.getElementById('chat-input').addEventListener(type,() => { if (micSession || micSendTimer) closeMic(); }));
document.addEventListener('visibilitychange',() => { if (document.hidden && (micSession || micSendTimer)) closeMic(); });
