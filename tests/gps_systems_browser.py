"""GPS voice commands open Maps with the address, and the systems check reports real state."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
FAKE='''window.opened=[];window.open=(url)=>{window.opened.push(url);return {}};'''
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch();ctx=b.new_context(viewport={'width':390,'height':844},service_workers='block');page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(FAKE);page.goto(f'http://127.0.0.1:{server.server_port}/');page.wait_for_timeout(300)
    def ask(text):
      page.locator('#chat-input').fill(text)
      page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false')
      return page.locator('.msg.ai').last.text_content()
    reply=ask('open GPS at 123 Main Street')
    assert page.evaluate('opened.at(-1)')=='https://maps.apple.com/?q=123%20Main%20Street',page.evaluate('opened')
    assert page.locator('#map-query').input_value()=='123 Main Street'
    assert 'Opening GPS at 123 Main Street' in reply,reply
    reply=ask('Cyn, open gps at 221B Baker Street')
    assert page.evaluate('opened.at(-1)')=='https://maps.apple.com/?q=221B%20Baker%20Street'
    assert 'Opening GPS at 221B Baker Street' in reply,reply
    n=page.evaluate('opened.length');ask('open gps');assert page.evaluate('opened.length')==n,'GPS opened with no address'
    # Default page state: device voice speaks, mic off, hearing not downloaded, on-device AI not downloaded.
    reply=ask('check your systems')
    for part in ['Systems check:','Voice: on (device voice)','Mic: off','Hearing: off (the browser writes speech down instead)','On-device AI: off. Nothing downloaded.','Cloud AI: off']:
      assert part in reply,(part,reply)
    # Simulate her voice, hearing, mic and Genius on-device AI being ready.
    page.evaluate("""()=>{CynVoice.ready=()=>true;CynVoice.speak=()=>{};CynEars.ready=()=>true;micOn=true;apiKey='fixture';
      localStorage.setItem('jarvis_device_ai','genius');DeviceAI.ready=()=>true;}""")
    for asked in ['what AI level are you using','is your hearing on','is on device AI on']:
      reply=ask(asked)
      for part in ['Voice: on (her own voice)','Mic: on',"Hearing: on (Cyn's hearing)",'On-device AI: on. Level: Genius.','Cloud AI: Gemini key saved']:
        assert part in reply,(asked,part,reply)
    # Full self-diagnostics in the simulated on state: every check passes.
    reply=ask('run diagnostics')
    assert 'Self diagnostics: all checks OK.' in reply,reply
    for part in ['- Storage: OK.','- Saved data: OK.','- Internet: online.','- Offline copy: OK.','- Voice: OK (her own voice).','- Microphone: OK (mic is on).',"- Hearing: OK (Cyn's hearing).",'- On-device AI: OK (on). Level: Genius.','- Cloud AI: OK (Gemini key saved).']:
      assert part in reply,(part,reply)
    reply=ask('diagnose yourself')
    assert 'Self diagnostics: all checks OK.' in reply,reply
    assert not errors,errors
    print('PASS: GPS voice commands open Maps with the address; systems check reports live state; self-diagnostics check storage, data, internet, offline copy, voice, mic, hearing, AI level and cloud; 0 page errors')
    b.close()
finally:server.shutdown()
