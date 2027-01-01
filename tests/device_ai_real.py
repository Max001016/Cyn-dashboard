"""Downloads the real model in a phone-sized browser, then chats with the web server OFF.
By hand, not in CI: python tests/device_ai_real.py [webkit|chromium] [light|smart|clever|genius]
webkit is Safari's engine on a computer. It is not a real iPhone."""
import os,sys,tempfile,threading,time
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes

kind=sys.argv[1] if len(sys.argv)>1 else 'webkit';size=sys.argv[2] if len(sys.argv)>2 else 'smart'
out=os.environ.get('PROOF_DIR','/tmp/cyn-proof');os.makedirs(out,exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
  ctx=getattr(pw,kind).launch_persistent_context(profile,viewport={'width':390,'height':844},device_scale_factor=2);open_boxes(ctx)
  page=ctx.pages[0];errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/');page.evaluate('navigator.serviceWorker.ready.then(()=>1)')
  page.wait_for_timeout(1500);page.reload();page.wait_for_function('!!navigator.serviceWorker.controller')
  page.get_by_role('button',name='Base',exact=True).click() # at night it opens on the Night section
  if size in ('clever','genius'): page.get_by_role('button',name='Computer',exact=True).click();page.on('dialog',lambda d:d.accept())
  page.locator('#device-ai-model').select_option(size);started=time.time();page.locator('#device-ai-main').click()
  page.wait_for_function("!document.getElementById('device-ai-status').textContent.startsWith('Downloading')",timeout=600000)
  print(f'{time.time()-started:.0f}s:',page.locator('#device-ai-status').text_content(),flush=True)
  page.wait_for_timeout(1500);print('several cores possible:',page.evaluate('crossOriginIsolated'),flush=True)
  page.get_by_role('button',name='Base',exact=True).click()
  assert page.locator('#device-ai-delete').is_visible()
  page.screenshot(path=f'{out}/device-ai-ready-{kind}.png',full_page=True)
  server.shutdown();server.server_close()
  page.reload();page.wait_for_function("typeof sending !== 'undefined'")
  def ask(text):
    t=time.time();page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter')
    page.wait_for_function("sending === false",timeout=180000)
    reply=page.locator('.msg.ai').last.text_content();print(f'[{time.time()-t:.1f}s] {text}\n   => {reply}',flush=True)
    assert 'could not answer' not in reply;return reply
  ask('remember that my dog is called Zorro')
  ask('hey, how are you?');ask('Why is the sky blue?')
  ask('Give me a fun idea to do with my dog today');ask('Give me a simple 4 week plan to get better at boxing')
  ask('make it shorter')
  page.screenshot(path=f'{out}/device-ai-offline-{kind}.png')
  page.reload();page.wait_for_function("typeof sending !== 'undefined'");ask('Tell me one fact about the moon')
  assert not errors,errors
  print(f'PASS: {kind} {size}, server off, 0 page errors');ctx.close()
