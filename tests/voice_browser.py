"""The microphone, with a pretend phone that misbehaves the way real ones do."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
FAKE='''
window.mics=[];window.how={};window.cancelled=0;window.locks=[];
Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{const l={on:true,release:async()=>{l.on=false},addEventListener(){}};locks.push(l);return l}}});
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
window.voiceUntil=0;Object.defineProperty(window,'speechSynthesis',{value:{get speaking(){return Date.now()<voiceUntil},getVoices:()=>[],speak(u){if(how.talk&&u.text.trim())voiceUntil=Date.now()+how.talk},cancel(){cancelled++;voiceUntil=0}}});
window.SpeechRecognition=window.webkitSpeechRecognition=class{
  constructor(){mics.push(this)}
  start(){ if(how.start==='silent')return; const fail=how.fail;if(how.once)how.fail=null;
    setTimeout(()=>{ if(fail){this.onerror?.({error:fail});this.onend?.()} else { this.onstart?.();if(how.quiet)setTimeout(()=>{if(!this.aborted){this.onerror?.({error:'no-speech'});this.onend?.()}},how.quiet) } },50) }
  stop(){ this.stopped=true; if(!how.noEnd)setTimeout(()=>this.onend?.(),50) }
  abort(){ this.aborted=true }
  say(...parts){ this.onresult?.({resultIndex:parts.length-1,results:parts.map(t=>Object.assign([{transcript:t}],{isFinal:true}))}) }
};
'''
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
failed=[]
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch()
    def case(name):
      def wrap(fn):
        ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script(FAKE);page.clock.install();page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.evaluate('()=>{window.requestAnimationFrame=()=>0}') # hours pass here in seconds, without drawing them
        page.tap=lambda:page.evaluate("document.getElementById('mic-btn').click()")
        page.wait=lambda ms:page.clock.run_for(ms)
        page.say=lambda *t:page.evaluate("t=>mics.at(-1).say(...t)",list(t))
        page.live=lambda:page.evaluate('Boolean(micSession?.live)')
        page.sent=lambda:page.evaluate("state.chats.filter(c=>c.role==='user').map(c=>c.text)")
        page.box=lambda:page.locator('#chat-input').input_value()
        page.note=lambda:page.locator('#mic-status').text_content()
        page.on_air=lambda:page.evaluate("document.getElementById('mic-btn').classList.contains('active')")
        try:
          fn(page);assert not errors,errors
        except AssertionError as error:failed.append(name);print('FAIL',name,error)
        else:print('ok',name)
        ctx.close()
      return wrap
    @case('one tap: three messages, then off')
    def _(p):
      p.tap();p.wait(100);assert p.on_air()
      p.say('what time');p.wait(1000);p.say('what time','is it');assert p.box()=='what time is it',p.box()
      p.wait(4300);assert p.sent()==['what time is it'],p.sent();assert p.on_air()
      for n,words in enumerate(['hello','add milk to my tasks'],2):
        p.wait(1500);assert p.live() and p.evaluate('mics.length')==n,(n,p.note());p.say(words);p.wait(4300)
      assert p.sent()==['what time is it','hello','add milk to my tasks'],p.sent()
      p.wait(1500);assert p.live();p.tap();p.wait(1500);assert not p.on_air() and not p.live()
      p.wait(60000);assert p.evaluate('mics.length')==4 and not p.on_air(),'it came back after tapping off'
    @case('never open while she talks, and opens when she is done')
    def _(p):
      p.evaluate("how.talk=9000");p.tap();p.wait(100);p.say('hello');p.wait(4300);assert p.sent()==['hello']
      for _ in range(8): p.wait(1000);assert not p.live() and p.on_air() and 'done talking' in p.note(),p.note()
      p.wait(2000);assert p.live() and 'LISTENING' in p.note(),p.note()
    @case('never open while she thinks')
    def _(p):
      p.evaluate("()=>{handleLocalCommand=()=>null;CynPersona.firstReply=()=>null;window.answerOffline=()=>new Promise(r=>window.done=r)}")
      p.tap();p.wait(100);p.say('tell me something');p.wait(30000);assert not p.live() and p.on_air() and 'thinking' in p.note(),p.note()
      p.evaluate("done('Giggle.')");p.wait(1500);assert p.live()
    @case('a voice that never says it is done does not keep the mic closed')
    def _(p):
      p.evaluate("how.talk=1e9");p.tap();p.wait(100);p.say('hello');p.wait(100000);assert not p.live();p.wait(90000);assert p.live()
    @case('tapped off while she talks: stays off and she finishes')
    def _(p):
      p.evaluate("how.talk=9000");p.tap();p.wait(100);p.say('hello');p.wait(5000);n=p.evaluate('cancelled');p.tap();assert not p.on_air();p.wait(20000);assert not p.live() and p.evaluate('cancelled')==n
    @case('an alarm rings in the open, then the mic comes back')
    def _(p):
      p.tap();p.wait(100);p.evaluate("()=>{ringAlarm();alarm=alarm||{chimes:[]};alarm.startedAt=Date.now()}");assert not p.live();p.wait(3000);assert not p.live() and p.on_air()
      p.evaluate("stopAlarm()");p.wait(1500);assert p.live()
    @case('"stop listening" turns it off and is not sent')
    def _(p):
      for words in ('stop listening','Cyn, turn off the mic.','turn your microphone off please'):
        p.tap();p.wait(100);p.say(words);p.wait(4300);assert p.sent()==[] and p.box()=='' and not p.on_air(),words
      p.tap();p.wait(100);p.say('remind me to turn off the mic at the studio');p.wait(4300);assert len(p.sent())==1 and p.on_air()
    @case('phone closes the mic at a pause: words are still sent')
    def _(p):
      p.tap();p.wait(100);p.say('add milk to my tasks');p.evaluate("mics.at(-1).onend()")
      p.wait(4300);assert p.sent()==['add milk to my tasks'],(p.sent(),p.box());p.wait(1500);assert p.live()
    @case('phone never confirms the mic closed: still turns off, and on again')
    def _(p):
      p.evaluate("how.noEnd=true");p.tap();p.wait(100);p.say('hello');p.wait(4300)
      assert p.sent()==['hello'];p.wait(1500);p.tap();p.wait(1500);assert not p.on_air(),'button stuck on'
      n=p.evaluate('mics.length');p.tap();p.wait(100);assert p.evaluate('mics.length')==n+1 and p.live(),'second tap did nothing'
    @case('mic never opens: a later tap tries again')
    def _(p):
      p.evaluate("how.start='silent'");p.tap();p.wait(100);assert 'Opening' in p.note(),p.note()
      p.tap();assert p.evaluate('mics.length')==1,'double tap opened two'
      p.wait(3000);p.evaluate("how.start=''");p.tap();p.wait(100);assert p.live() and p.evaluate('mics.length')==2
    @case('mic drops as it opens: tries again by itself')
    def _(p):
      p.evaluate("how.fail='aborted';how.once=true");p.tap();p.wait(1500);assert p.live() and 'LISTENING' in p.note(),p.note()
    @case('mic keeps dropping: says so and stops')
    def _(p):
      p.evaluate("how.fail='aborted'");p.tap();p.wait(40000);assert not p.on_air() and 'Tap Mic to try again' in p.note();assert p.evaluate('mics.length')==6
    @case('not allowed: says what to do')
    def _(p):
      p.evaluate("how.fail='not-allowed'");p.tap();p.wait(600);assert 'not allowed' in p.note() and not p.on_air(),p.note()
    @case('phone wants a new tap later: says so')
    def _(p):
      p.tap();p.wait(100);p.say('hello');p.evaluate("how.fail='not-allowed'");p.wait(6000);assert 'Tap Mic to go on' in p.note() and not p.on_air(),p.note()
    @case('half an hour of silence: still on, and it still hears')
    def _(p):
      p.evaluate("how.quiet=8000");p.tap();p.wait(1800000);assert p.on_air();p.evaluate("how.quiet=0");p.wait(10000);assert p.live();p.say('hello');p.wait(4300);assert p.sent()==['hello']
    @case('a phone gone deaf without saying so is opened afresh')
    def _(p):
      p.tap();p.wait(29000);assert p.evaluate('mics.length')==1;p.wait(3000);assert p.evaluate('mics.length')==2 and p.live()
    @case('touching the text box: words kept, not sent, and it waits; after Send it goes on')
    def _(p):
      p.tap();p.wait(100);p.say('remember milk');p.locator('#chat-input').click();p.wait(6000)
      assert p.sent()==[] and p.box()=='remember milk' and not p.live() and 'type' in p.note(),p.note()
      p.locator('#chat-input').press('Enter');p.wait(1500);assert p.sent()==['remember milk'] and p.live()
    @case('leaves the text box empty: it goes on')
    def _(p):
      p.tap();p.wait(100);p.locator('#chat-input').click();p.wait(3000);assert not p.live();p.locator('#mode-title').click();p.wait(1500);assert p.live()
    @case('late words after sending do not come back')
    def _(p):
      p.tap();p.wait(100);p.say('hello');p.wait(4300);p.evaluate("mics[0].onresult?.({results:[[{transcript:'hello'}]]})");p.wait(6000)
      assert p.sent()==['hello'] and p.box()=='',(p.sent(),p.box())
    @case('Send while listening sends once and it goes on')
    def _(p):
      p.tap();p.wait(100);p.say('hello');p.evaluate('sendMessage()');p.wait(5500);assert p.sent()==['hello'] and p.live()
    @case('off the screen nothing listens; back soon it goes on, back late it is off')
    def _(p):
      hide="h=>{Object.defineProperty(document,'hidden',{value:h,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
      p.tap();p.wait(100);p.evaluate(hide,True);p.wait(60000);assert not p.live();p.evaluate(hide,False);p.wait(1000);assert p.live()
      p.evaluate(hide,True);p.wait(400000);p.evaluate(hide,False);p.wait(1000);assert not p.live() and not p.on_air() and 'away' in p.note()
    @case('the screen stays awake while he talks with her, not all night')
    def _(p):
      p.tap();p.wait(1000);assert p.evaluate('locks.some(l=>l.on)');p.wait(700000);assert p.on_air() and not p.evaluate('locks.some(l=>l.on)')
      p.tap();p.wait(1500);p.tap();p.wait(1000);assert p.evaluate('locks.filter(l=>l.on).length')==1;p.tap();p.wait(1500);assert not p.evaluate('locks.some(l=>l.on)')
    @case('Cyn stops talking before the mic opens')
    def _(p):
      p.tap();p.wait(100);assert p.evaluate('cancelled')>=1
    browser.close()
finally:server.shutdown()
if failed:raise SystemExit(f'FAILED {len(failed)}: {failed}')
print('PASS: mic stays on until tapped off, never hears her, recovers, explains itself, and never loses or repeats words')
