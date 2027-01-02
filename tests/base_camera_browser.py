"""Base mode: Core folds into one section, and the live camera feed fills its space."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
url=lambda: f'http://127.0.0.1:{server.server_port}/'
LIVE="CynCamera.active() && document.getElementById('camera-feed').readyState>=2 && document.getElementById('camera-feed').videoWidth>0"
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    errors=[]
    for width in (390,820,1440):
      ctx=browser.new_context(viewport={'width':width,'height':844},service_workers='block')
      page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url())
      page.get_by_role('button',name='Base',exact=True).click()
      assert not page.locator('#core-box').evaluate('e=>e.open')
      assert page.locator('#camera-stage').is_visible()
      assert page.locator('#api-key-input').is_hidden() and page.locator('#device-ai-main').is_hidden()
      assert page.locator('#camera-msg').is_visible() and 'off' in page.locator('#camera-msg').text_content().lower()
      page.locator('#camera-toggle').click()
      page.wait_for_function(LIVE)
      assert page.locator('#camera-msg').is_hidden() and page.locator('#camera-toggle').text_content()=='Stop Camera'
      assert page.locator('#camera-flip').is_visible()
      assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
      page.locator('#camera-flip').click();page.wait_for_function(LIVE)
      page.get_by_role('button',name='Planning',exact=True).click();page.wait_for_function('!CynCamera.active()')
      page.get_by_role('button',name='Base',exact=True).click()
      assert page.locator('#camera-toggle').text_content()=='Start Camera' and page.locator('#camera-msg').is_visible()
      page.locator('#camera-toggle').click();page.wait_for_function(LIVE)
      page.locator('#camera-toggle').click();page.wait_for_function('!CynCamera.active()')
      assert page.locator('#camera-feed').evaluate('v=>!v.srcObject')
      page.locator('#core-box > summary').click()
      assert page.locator('#core-box').evaluate('e=>e.open') and page.locator('#device-ai-main').is_hidden()
      page.locator('details.fold[data-box="ai"] summary').click();assert page.locator('#device-ai-main').is_visible()
      assert page.locator('#camera-stage').is_visible()
      ctx.close()
    # The camera is refused: tell him what to do, with no page errors.
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    ctx.add_init_script("navigator.mediaDevices.getUserMedia=async()=>{throw Object.assign(new Error('denied'),{name:'NotAllowedError'})}")
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url())
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#camera-toggle').click();page.wait_for_function("document.getElementById('camera-msg').textContent.includes('permission')")
    assert not page.evaluate('CynCamera.active()') and page.locator('#camera-toggle').text_content()=='Start Camera'
    ctx.close();browser.close();assert not errors,errors
    print('PASS: Core folds into one section, the live camera fills the space, flips, stops outside Base mode, and reports a refused camera; 0 page errors')
finally: server.shutdown()
