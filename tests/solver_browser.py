"""The Absolute Solver ring: idle, listening and talking, and never in the way."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
# A mic and a phone voice that do what the test says.
HOOK="""window.mics=[];window.SpeechRecognition=window.webkitSpeechRecognition=class{constructor(){mics.push(this)}start(){setTimeout(()=>this.onstart?.(),10)}stop(){this.onend?.()}abort(){}};
window.utters=[];window.talkingNow=false;
Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){talkingNow=false},speak(u){if(u.text.trim())utters.push(u)},get speaking(){return talkingNow}}});
window.hear=(...words)=>mics.at(-1).onresult({results:words.map(w=>[{transcript:w}])});"""
TONE="""()=>{unlockSound();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sawtooth';o.frequency.value=220;g.gain.value=0.3;o.connect(g);SolverRing.listen(g);o.start();o.stop(audioCtx.currentTime+1)}"""
look='SolverRing.look()'
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);errors=[]
    def open_page(width,height,tab,**more):
      ctx=browser.new_context(viewport={'width':width,'height':height},service_workers='block',**more);ctx.add_init_script(HOOK)
      page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/')
      page.get_by_role('button',name='Base',exact=True).click();page.get_by_role('button',name=tab,exact=True).click()
      return ctx,page
    for width,height,tab in ((390,664,'iPhone'),(390,745,'iPhone'),(390,844,'iPhone'),(820,1180,'iPad'),(1180,820,'iPad'),(1440,900,'Computer')):
      ctx,page=open_page(width,height,tab);page.wait_for_timeout(150)
      ring=page.locator('#solver-ring').bounding_box();size=(width,height,tab)
      assert 0<=width-ring['x']-ring['width']<=12 and 0<=height-ring['y']-ring['height']<=12,('bottom right',size,ring)
      assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),size
      # Taps go through it, and the chat controls start clear of it.
      x,y=ring['x']+ring['width']/2,ring['y']+ring['height']/2
      assert page.evaluate("([x,y])=>!document.elementsFromPoint(x,y).some(e=>e.id==='solver-ring')",[x,y]),size
      for control in ('#chat-input','#mic-btn','button[onclick="sendMessage()"]','#mic-status'):
        box=page.locator(control).bounding_box()
        clear=box['x']+box['width']<=ring['x']+6 or box['y']+box['height']<=ring['y']+6 or box['y']>=height
        assert clear,(control,size,box,ring)
      ctx.close()
    # A long side panel: it shrinks to what is left, and with nothing left it goes behind the panel. It never lies over words.
    ctx,page=open_page(1180,820,'iPad');page.get_by_role('button',name='Library',exact=True).click();page.wait_for_timeout(300)
    full=page.locator('#solver-ring').bounding_box()['height']
    for extra,behind in ((260,False),(520,True)):
      page.evaluate("h=>{const box=document.getElementById('filler')||document.getElementById('panel-library').appendChild(Object.assign(document.createElement('div'),{id:'filler'}));box.style.height=h+'px'}",extra);page.wait_for_timeout(300)
      ring=page.locator('#solver-ring').bounding_box();panel=page.locator('main > .card').last.bounding_box()
      layer=page.evaluate("Number(getComputedStyle(document.getElementById('solver-ring')).zIndex)")
      assert 140<ring['height']<full,(extra,ring,full)
      if behind: assert layer<2,('behind the panel',layer)
      else: assert ring['y']>=panel['y']+panel['height'] and layer>2,('below the panel',ring,panel,layer)
    page.evaluate("document.getElementById('filler').remove()");page.wait_for_timeout(300);assert page.locator('#solver-ring').bounding_box()['height']==full,'full size again'
    ctx.close()
    ctx,page=open_page(390,745,'iPhone')
    first=page.evaluate(look);page.wait_for_timeout(700);later=page.evaluate(look)
    assert first['mode']==later['mode']=='idle' and 0.1<later['angle']-first['angle']<1,'it turns slowly by itself'
    assert max(later['out'])<0.25 and not later['glitching']
    # He talks: each bit of speech makes it jump left and lock in place.
    page.locator('#mic-btn').click();page.wait_for_function(look+".mode==='listening'")
    before=page.evaluate(look)['angle'];page.evaluate("hear('hello')");assert page.evaluate(look)['glitching']
    page.wait_for_timeout(230);after=page.evaluate(look)['angle'];assert after<before-0.3,(before,after)
    page.evaluate("closeMic()");page.wait_for_function(look+".mode==='idle'")
    page.locator('#chat-input').press_sequentially('hi');assert page.evaluate(look)['mode']=='listening'
    page.wait_for_function(look+".mode==='idle'",timeout=3000)
    # Her own voice: the keys follow the real sound, some more than others, and close again.
    page.evaluate(TONE);page.wait_for_function(look+".mode==='talking'&&Math.max(..."+look+".out)>0.4",timeout=3000)
    out=page.evaluate(look)['out'];assert max(out)-min(out)>0.25,'keys move by themselves, not as one'
    page.wait_for_function(look+".mode==='idle'&&Math.max(..."+look+".out)<0.25",timeout=4000)
    # A phone voice gives no sound to hear, so its words drive the ring. Stopping her stops it.
    page.evaluate("speakText('Small wave. Hello.')");assert page.evaluate(look)['mode']=='idle'
    page.evaluate("talkingNow=true;utters[0].onstart();utters[0].onboundary()");page.wait_for_function(look+".mode==='talking'&&Math.max(..."+look+".out)>0.3",timeout=3000)
    page.evaluate('stopTalking()');page.wait_for_function(look+".mode==='idle'",timeout=3000)
    # Further down the page it fades back, and comes forward again when she talks.
    page.evaluate('scrollTo(0,400)');page.wait_for_function("Number(getComputedStyle(document.getElementById('solver-ring')).opacity)<0.35")
    page.evaluate(TONE);page.wait_for_function("Number(getComputedStyle(document.getElementById('solver-ring')).opacity)>0.9",timeout=3000)
    ctx.close()
    ctx,page=open_page(390,745,'iPhone',reduced_motion='reduce')
    first=page.evaluate(look);page.locator('#chat-input').press_sequentially('hi');page.wait_for_timeout(400)
    assert page.evaluate(look)['angle']==first['angle'],'no spinning or jumping when the device asks for less motion'
    ctx.close();browser.close();assert not errors,errors
  print('PASS: solver ring idles, snaps when he talks, follows her voice, and stays clear of the controls; 0 page errors')
finally: server.shutdown()
