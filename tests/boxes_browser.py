"""Folding boxes in Base, and a timer that can be heard."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
# Listens to what really reaches the speaker, and plays an iPhone's audio session and wake lock.
HOOK="""window.types=[];window.locks=[];
Object.defineProperty(navigator,'audioSession',{value:{set type(v){types.push(v)},get type(){return types.at(-1)||'auto'}}});
Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{const l={on:true,release:async()=>{l.on=false},addEventListener(){}};locks.push(l);return l}}});
const real=AudioNode.prototype.connect;AudioNode.prototype.connect=function(to,...rest){
  if(to===this.context.destination){if(!window.ear||ear.context!==this.context){window.ear=this.context.createAnalyser();ear.fftSize=8192;}real.call(this,ear);}return real.call(this,to,...rest)};
window.loud=()=>{if(!window.ear)return 0;const d=new Float32Array(ear.fftSize);ear.getFloatTimeDomainData(d);return Math.max(...d.map(Math.abs))};"""
LOUD="loud()>0.2"
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--autoplay-policy=user-gesture-required']);errors=[]
    for width in (390,820,1440):
      ctx=browser.new_context(viewport={'width':width,'height':844},service_workers='block');ctx.add_init_script(HOOK)
      page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/')
      base=lambda: page.get_by_role('button',name='Base',exact=True).click()
      base();core=page.locator('#core-box');boxes=page.locator('details.fold:not(#core-box)')
      assert page.locator('details.fold').count()==6 and boxes.count()==5 and not core.evaluate('e=>e.open')
      inside=['#api-key-input','#cyn-voice-main','#cyn-hearing-main','#device-ai-main','#photo-input']
      stage=page.locator('#camera-stage');assert stage.is_visible() and stage.bounding_box()['height']>=120
      for at in range(5): assert page.locator(inside[at]).is_hidden()
      assert page.locator('#core-box > summary').bounding_box()['height']>=44
      folded=page.locator('#panel-base').bounding_box()['height']
      page.locator('#core-box > summary').click()
      for at in range(5): assert boxes.nth(at).locator('summary').bounding_box()['height']>=44 and page.locator(inside[at]).is_hidden()
      assert [page.locator(i).text_content() for i in ('#api-key-brief','#cyn-voice-brief','#cyn-hearing-brief','#device-ai-brief')]==['No key','Not downloaded','Not downloaded','Not downloaded']
      for at in range(5): boxes.nth(at).locator('summary').click();assert page.locator(inside[at]).is_visible()
      assert page.locator('#panel-base').bounding_box()['height']>folded*1.8 and page.evaluate('document.documentElement.scrollWidth<=innerWidth')
      # A device with a wider font must not get a page that slides sideways.
      wide=page.add_style_tag(content='*{font-family:"DejaVu Sans Mono","Courier New",monospace !important}')
      for narrow in (320,width):
        page.set_viewport_size({'width':narrow,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),narrow
      wide.evaluate('e=>e.remove()')
      boxes.nth(0).locator('summary').focus();page.keyboard.press('Enter');assert page.locator('#api-key-input').is_hidden()
      boxes.nth(4).locator('summary').click();page.wait_for_timeout(100)
      page.locator('#core-box > summary').click();assert page.locator('#api-key-input').is_hidden(),'the whole core folds into one section'
      page.locator('#core-box > summary').click();page.wait_for_timeout(100)
      page.reload();base();assert core.evaluate('e=>e.open') and [page.locator(i).is_visible() for i in inside]==[False,True,True,True,False],'which boxes are open is remembered'
      ctx.close()
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');ctx.add_init_script(HOOK)
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/')
    def ask(text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
    ask('set a timer for 2 seconds');assert page.evaluate('locks.length===1&&locks[0].on'),'the screen stays on while it runs'
    assert page.evaluate('loud()')==0;page.wait_for_function(LOUD,timeout=5000)
    assert page.evaluate("types.at(-1)")=='playback','an iPhone on silent still rings'
    assert page.evaluate('locks.every(l=>!l.on)') and page.locator('#timer-display').text_content()=='00:00'
    page.wait_for_timeout(3000);page.wait_for_function(LOUD,timeout=1500) # still going
    page.wait_for_function('alarm===null',timeout=5000);assert page.evaluate("types.at(-1)")=='auto'
    page.wait_for_timeout(500);assert page.evaluate('loud()')<0.01
    page.evaluate('startRestTimer(1)');page.wait_for_function(LOUD,timeout=4000);page.wait_for_timeout(800)
    page.locator('#mode-title').click();assert page.evaluate("alarm===null&&types.at(-1)==='auto'"),'a tap stops it'
    page.evaluate('startRestTimer(1)');page.wait_for_function(LOUD,timeout=4000);ask('stop the timer');assert page.evaluate('alarm===null') and 'stopped the timer' in page.locator('.msg.ai').last.text_content()
    page.evaluate('startRestTimer(1)');page.wait_for_function(LOUD,timeout=4000);assert page.evaluate("stopTimerReply()")=='I stopped the timer.' and page.evaluate('alarm===null'),'said into the mic, with no tap'
    page.evaluate('startRestTimer(300)');page.wait_for_timeout(50);page.evaluate('stopRestTimer()');assert page.evaluate('locks.every(l=>!l.on)')
    page.evaluate('startRestTimer(7200)');assert page.evaluate('locks.every(l=>!l.on)'),'a long timer may let the screen sleep';page.evaluate('stopRestTimer()')
    page.evaluate("micSession={recognition:{abort(){}}};startRestTimer(1)");page.wait_for_function('alarm!==null',timeout=4000)
    assert page.evaluate("types.at(-1)")=='auto','the alarm never closes an open mic';page.evaluate('closeMic();stopAlarm()')
    # The page was reloaded while a timer ran: like an iPhone, no sound until the next tap.
    ctx.close();ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');ctx.add_init_script(HOOK+"""
      localStorage.setItem('jarvis_timer_until',String(Date.now()+500));let tapped=false;addEventListener('pointerup',()=>{tapped=true},true);
      const Real=AudioContext,wake=Real.prototype.resume;window.AudioContext=class extends Real{constructor(){super();this.suspend()}resume(){return tapped?wake.call(this):new Promise(()=>{})}};""")
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('alarm!==null',timeout=4000);page.wait_for_timeout(600);assert page.evaluate('alarm.startedAt===0&&loud()===0')
    page.locator('#mode-title').click();page.wait_for_function(LOUD,timeout=3000);page.wait_for_timeout(800)
    page.locator('#mode-title').click();assert page.evaluate('alarm===null')
    assert not errors,errors
    print('PASS: boxes fold, remember and fit at three widths; timer is audible, stops on a tap, waits when sound is locked')
    browser.close()
finally: server.shutdown()
