"""Manual real-model proof, not CI. Desktop Chromium is not an iPhone.
python3 tests/device_ai_persona_real.py [light|smart] [chromium|webkit]"""
import os,sys,tempfile,threading,time
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
size=sys.argv[1] if len(sys.argv)>1 else 'light'
kind=sys.argv[2] if len(sys.argv)>2 else 'chromium'
out=os.environ.get('PROOF_DIR','/tmp/cyn-real-proof');os.makedirs(out,exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw,tempfile.TemporaryDirectory() as profile:
    ctx=getattr(pw,kind).launch_persistent_context(profile,viewport={'width':1280,'height':900},device_scale_factor=2)
    page=ctx.pages[0];errors=[];cloud=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:cloud.append(r.url) if 'generativelanguage.googleapis.com' in r.url else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.evaluate('navigator.serviceWorker.ready.then(()=>1)');page.reload()
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.locator('#device-ai-model').select_option(size);page.locator('#device-ai-main').click()
    page.wait_for_function("document.getElementById('device-ai-status').textContent.includes('AI is saved')",timeout=600000)
    server.shutdown();server.server_close()
    page.reload();page.wait_for_function("typeof sending !== 'undefined'")
    def ask(text):
      start=time.time();page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false',timeout=180000)
      answer=page.locator('.msg.ai').last.text_content()
      print(f'[{time.time()-start:.1f}s] {text} => {answer}',flush=True)
      assert 'could not answer' not in answer
      assert page.evaluate('(text)=>CynPersona.actions.some(action=>text.startsWith(action))',answer)
      return answer
    assert 'Cyn' in ask('who are you')
    assert 'equals 14.' in ask('2 + 3 * 4')
    reply=ask('Why is the sky blue? Please answer in one sentence.')
    assert not cloud,cloud
    page.screenshot(path=f'{out}/real-{size}-{kind}-desktop.png',full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=f'{out}/real-{size}-{kind}-phone-layout.png',full_page=True)
    # A second offline reload exercises saved model + engine, not just a warm instance.
    page.reload();page.wait_for_function("typeof sending !== 'undefined'")
    ask('Say hello in one short sentence.')
    assert not errors,errors
    print(f'PASS: real {size} {kind}; server OFF, 2 offline reloads, original Cyn instruction + formatter, exact math unchanged, no Gemini request, 0 page errors',flush=True)
    ctx.close()
finally:server.shutdown()
