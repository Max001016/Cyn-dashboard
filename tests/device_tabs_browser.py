"""The iPhone, iPad and Computer tabs, the AI choices on each, her voice and the timer. No real model."""
import os,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes
from fake_engine import ENGINE,ROOMY
SAFARI='AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/604.1'
IPHONE=f'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) {SAFARI}'
IPAD=f'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) {SAFARI}'
VOICES="""
  window.spoken=[];
  const voices=[['Majed','ar-001'],['Daniel','en-GB'],['Samantha','en-US']].map(([name,lang])=>({name,lang,voiceURI:name}));
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>voices,cancel(){},speak:u=>{ if (u.volume!==0) spoken.push(u); }}});
  window.SpeechSynthesisUtterance=function(text){ this.text=text; };
"""
SHOTS=os.environ.get('SHOT_DIR')
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
errors=[]
def open_as(browser,agent,size,touch):
  ctx=browser.new_context(viewport={'width':size[0],'height':size[1]},user_agent=agent,has_touch=touch,service_workers='block');open_boxes(ctx)
  # A fixed core count, so the several-cores checks give the same result on a small test machine.
  ctx.add_init_script(ROOMY+VOICES+"Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8,configurable:true});"+(f"Object.defineProperty(navigator,'maxTouchPoints',{{get:()=>5}});" if touch else "Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0});"))
  ctx.route('**/vendor/wllama/wllama.js',lambda r:r.fulfill(content_type='text/javascript',body=ENGINE))
  page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url)
  page.get_by_role('button',name='Base',exact=True).click()
  return page
tab=lambda page,name: page.locator('.device-tabs').get_by_role('button',name=name,exact=True)
on=lambda page: page.locator('.device-tabs [aria-pressed="true"]').all_text_contents()
choices=lambda page: page.evaluate("[...document.querySelectorAll('#device-ai-model option')].map(o=>o.value)")
def fits(page,what):
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'sideways scroll: {what}'
def ask(page,text):
  page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter');page.wait_for_function('sending === false')
  return page.locator('.msg.ai').last.text_content()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch()
    want={'iPhone':['light','smart'],'iPad':['clever','genius','light'],'Computer':['genius','clever','light']}
    for own,agent,sizes,touch in [('iPhone',IPHONE,[(390,844),(844,390)],True),('iPad',IPAD,[(820,1180),(1180,820),(507,820)],True),('Computer',None,[(1440,900),(1920,1080),(1024,700)],False)]:
      page=open_as(browser,agent,sizes[0],touch)
      assert on(page)==[own],(own,on(page))
      assert page.locator('#device-here').text_content()==f'This is your {own}'
      assert choices(page)==want[own] and page.locator('#device-ai-model').input_value()==want[own][0]
      if touch:
        # Safari zooms the page in when a box with text under 16px is tapped.
        small=page.evaluate("[...document.querySelectorAll('input:not([type=file]),select')].filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>e.id)");assert not small,small
        low=page.evaluate("[...document.querySelectorAll('button,select,input:not([type=file])')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent||e.id)");assert not low,low
      for size in sizes:
        page.set_viewport_size({'width':size[0],'height':size[1]})
        for name in ['iPhone','iPad','Computer']:
          tab(page,name).click();assert on(page)==[name]
          for panel in ['Base','Planning','Engineering','Library','Martial Arts','Offline Index']:
            page.locator('#mode-bar').get_by_role('button',name=panel,exact=True).click();fits(page,(own,size,name,panel))
          page.locator('#mode-bar').get_by_role('button',name='Base',exact=True).click()
          if SHOTS and name==own: page.evaluate('scrollTo(0,0)');page.wait_for_timeout(400);page.screenshot(path=f'{SHOTS}/{own}-{size[0]}x{size[1]}.png')
      # A hand-picked tab survives a reload, but not a fresh visit.
      other='iPad' if own!='iPad' else 'iPhone'
      tab(page,other).click();page.reload();assert on(page)==[other] and 'Previewing' in page.locator('#device-here').text_content()
      fresh=page.context.new_page();fresh.goto(url);assert on(fresh)==[own]
      page.context.close()

    # A bigger AI on a phone warns first. Saying no downloads nothing.
    page=open_as(browser,IPHONE,(390,844),True);asked=[];say_yes=[False]
    page.on('dialog',lambda d:(asked.append(d.message),d.accept() if say_yes[0] else d.dismiss()))
    main=page.locator('#device-ai-main');status=page.locator('#device-ai-status')
    tab(page,'Computer').click();main.click()
    assert len(asked)==1 and 'bigger device than this iPhone' in asked[0],asked
    assert main.text_content()=='Download' and page.evaluate("localStorage.fake_models||'[]'")=='[]'
    tab(page,'iPhone').click();main.click();page.wait_for_function("DeviceAI.ready()");assert len(asked)==1
    page.context.close()

    # Switching AIs on an iPad: the old one works until the new one is saved, then it is removed.
    page=open_as(browser,IPAD,(1180,820),True);page.on('dialog',lambda d:d.accept())
    main=page.locator('#device-ai-main');status=page.locator('#device-ai-status');picker=page.locator('#device-ai-model')
    models=lambda: page.evaluate("JSON.parse(localStorage.fake_models||'[]')")
    main.click();page.wait_for_function('DeviceAI.ready()');assert 'Clever AI is saved' in status.text_content() and main.is_hidden()
    assert 'Hello from the model' in ask(page,'zzz qqq')
    assert page.evaluate('window.lastLoad.n_ctx')==4096 and page.evaluate('window.lastAsk.max_tokens')==300
    picker.select_option('genius');assert main.text_content()=='Switch to Genius'
    page.evaluate('window.failDownload=true');main.click();page.wait_for_function("document.getElementById('device-ai-status').textContent.includes('failed')")
    assert len(models())==1 and page.evaluate('DeviceAI.ready()') and 'Hello from the model' in ask(page,'zzz qqq')
    page.evaluate('window.failDownload=false');picker.select_option('genius');main.click()
    page.wait_for_function("document.getElementById('device-ai-status').textContent.includes('Genius AI is saved')")
    assert len(models())==1 and '2.6B' in models()[0],models()
    assert 'Hello from the model' in ask(page,'zzz qqq') and page.evaluate('window.lastAsk.max_tokens')==400
    page.reload();assert 'Genius AI is saved' in status.text_content()
    # The saved AI stays listed on a tab that would not offer it.
    tab(page,'iPhone').click();assert choices(page)==['light','smart','genius'] and picker.input_value()=='genius'
    page.context.close()

    # Her voice: an English one first, then whatever he picked.
    page=open_as(browser,IPHONE,(390,844),True);ask(page,'hello')
    assert page.evaluate('spoken.length>0 && spoken.every(u=>u.voice.name==="Samantha")')
    assert page.locator('#voice-select').input_value()=='' and 'Cyn (Samantha)' in page.locator('#voice-select').text_content()
    page.locator('#voice-select').select_option('Daniel');page.reload();ask(page,'hello')
    assert page.evaluate('spoken.length>0 && spoken.every(u=>u.voice.name==="Daniel")')

    # Timer: time left, a reload in the middle, stop, and a visible end.
    ask(page,'set a 2 minute timer');assert 'left' in ask(page,'how much time is left')
    page.reload();shown=page.locator('#timer-display').text_content();assert shown=='02:00' or shown.startswith('01:5'),shown
    assert 'stopped the timer' in ask(page,'stop the timer') and page.locator('#timer-display').text_content()=='00:00'
    assert 'no timer' in ask(page,'how much time is left')
    page.reload();assert page.locator('#timer-display').text_content()=='00:00'
    ask(page,'be quiet');page.evaluate('startRestTimer(1)')
    page.wait_for_function("document.getElementById('cyn-bubble').classList.contains('shown')&&document.getElementById('cyn-bubble').textContent.includes('timer is done')")
    assert page.evaluate("audioCtx.state")=='running'
    page.context.close()

    # Several cores: the page gets its headers on the second opening, and a device that cannot use them falls back to one.
    ctx=browser.new_context();open_boxes(ctx);ctx.add_init_script(ROOMY);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(url);page.evaluate('navigator.serviceWorker.ready.then(()=>1)');page.wait_for_function('!!navigator.serviceWorker.controller')
    assert page.evaluate('crossOriginIsolated') is False
    # The saved engine file wins over the network, so the stand-in goes where the app keeps the real one.
    page.evaluate("async body=>{const c=await caches.open('cyn-engine-wllama-4.1.0');await c.put(new URL('vendor/wllama/wllama.js',document.baseURI).href,new Response(body,{headers:{'Content-Type':'text/javascript'}}))}",ENGINE)
    page.evaluate("setMode('base')");page.locator('#device-ai-model').select_option('light')
    with page.expect_navigation(): page.locator('#device-ai-main').click() # opens itself again after the download
    page.wait_for_function('crossOriginIsolated && DeviceAI.ready()')
    page.evaluate("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})")
    assert 'Hello from the model' in ask(page,'zzz qqq') and page.evaluate('loads')==[4],page.evaluate('loads')
    page.evaluate("localStorage.noCores='1'");page.reload();page.evaluate("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})")
    assert 'Hello from the model' in ask(page,'zzz qqq') and page.evaluate('loads')==[4,1],page.evaluate('loads')
    page.reload();assert 'Hello from the model' in ask(page,'zzz qqq') and page.evaluate('loads')==[1]
    # Cut off once: try several again. Cut off twice in a row: one core from then on.
    page.evaluate("localStorage.removeItem('noCores');localStorage.removeItem('jarvis_device_ai_core_trouble')")
    for trouble in ['1','2']:
      page.evaluate("localStorage.jarvis_device_ai_busy='1'");page.reload();page.evaluate("setMode('base')")
      assert page.evaluate('localStorage.jarvis_device_ai_core_trouble')==trouble and not page.evaluate('DeviceAI.ready()')
    page.locator('#device-ai-main').click();assert 'Hello from the model' in ask(page,'zzz qqq') and page.evaluate('loads')==[1]
    # Auto-Switch stays the way he left it.
    page.locator('#auto-mode-btn').click();page.reload();assert page.locator('#auto-mode-btn').text_content()=='Auto-Switch: OFF' and page.evaluate('state.autoMode') is False
    ctx.close()
    assert not errors,errors
    print('PASS: tabs open on the right device, fit at 8 sizes in every section, AI choices, size warning, safe switching, several cores with fallback, voice and timer; 0 page errors')
    browser.close()
finally: server.shutdown()
