"""The microphone, with a pretend phone that misbehaves the way real ones do."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
FAKE='''
window.mics=[];window.how={};window.cancelled=0;
window.SpeechRecognition=window.webkitSpeechRecognition=class{
  constructor(){mics.push(this)}
  start(){ if(how.start==='silent')return; const fail=how.fail;if(how.once)how.fail=null;
    setTimeout(()=>{ if(fail){this.onerror?.({error:fail});this.onend?.()} else this.onstart?.() },50) }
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
        page.evaluate("()=>{const real=speechSynthesis.cancel.bind(speechSynthesis);speechSynthesis.cancel=()=>{cancelled++;real()}}")
        page.tap=lambda:page.evaluate("document.getElementById('mic-btn').click()")
        page.wait=lambda ms:page.clock.run_for(ms)
        page.say=lambda *t:page.evaluate("t=>mics.at(-1).say(...t)",list(t))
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
    @case('speaks, pauses, sends once')
    def _(p):
      p.tap();p.wait(100);assert p.on_air()
      p.say('what time');p.wait(1000);p.say('what time','is it');assert p.box()=='what time is it',p.box()
      p.wait(4200);assert p.sent()==['what time is it'],p.sent();assert not p.on_air()
    @case('phone closes the mic at a pause: words are still sent')
    def _(p):
      p.tap();p.wait(100);p.say('add milk to my tasks');p.evaluate("mics.at(-1).onend()")
      p.wait(4200);assert p.sent()==['add milk to my tasks'],(p.sent(),p.box())
    @case('phone never confirms the mic closed: next tap still opens it')
    def _(p):
      p.evaluate("how.noEnd=true");p.tap();p.wait(100);p.say('hello');p.wait(4200)
      assert p.sent()==['hello'];assert not p.on_air(),'button stuck on'
      p.tap();p.wait(100);assert p.evaluate('mics.length')==2,'second tap did nothing'
    @case('mic never opens: a later tap tries again')
    def _(p):
      p.evaluate("how.start='silent'");p.tap();p.wait(100);assert 'Opening' in p.note(),p.note()
      p.tap();assert p.evaluate('mics.length')==1,'double tap opened two'
      p.wait(3000);p.evaluate("how.start=''");p.tap();p.wait(100);assert p.on_air() and p.evaluate('mics.length')==2
    @case('mic drops as it opens: tries once more by itself')
    def _(p):
      p.evaluate("how.fail='aborted';how.once=true");p.tap();p.wait(600);assert p.on_air() and 'LISTENING' in p.note(),p.note()
    @case('mic keeps dropping: says so and stops')
    def _(p):
      p.evaluate("how.fail='aborted'");p.tap();p.wait(3000);assert not p.on_air() and 'Tap Mic to try again' in p.note();assert p.evaluate('mics.length')==2
    @case('not allowed: says what to do')
    def _(p):
      p.evaluate("how.fail='not-allowed'");p.tap();p.wait(600);assert 'not allowed' in p.note() and not p.on_air(),p.note()
    @case('nothing heard: closes and says so')
    def _(p):
      p.tap();p.wait(10500);assert not p.on_air() and 'did not hear' in p.note(),p.note()
    @case('touching the text box keeps the words and does not send')
    def _(p):
      p.tap();p.wait(100);p.say('remember milk');p.locator('#chat-input').click();p.wait(6000)
      assert p.sent()==[] and p.box()=='remember milk' and not p.on_air()
    @case('late words after sending do not come back')
    def _(p):
      p.tap();p.wait(100);p.say('hello');p.wait(4200);p.say('hello');p.wait(5000)
      assert p.sent()==['hello'] and p.box()=='',(p.sent(),p.box())
    @case('Send while listening closes the mic')
    def _(p):
      p.tap();p.wait(100);p.say('hello');p.evaluate('sendMessage()');p.wait(5000);assert p.sent()==['hello'] and not p.on_air()
    @case('Cyn stops talking before the mic opens')
    def _(p):
      p.tap();p.wait(100);assert p.evaluate('cancelled')>=1
    browser.close()
finally:server.shutdown()
if failed:raise SystemExit(f'FAILED {len(failed)}: {failed}')
print('PASS: mic opens, recovers, explains itself, and never loses or repeats words')
