"""Base mode: Core folds into one section, the live camera fills its space, and Cyn can look through it."""
import json,threading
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
      assert page.locator('#camera-shot').is_hidden()
      page.locator('#camera-toggle').click()
      page.wait_for_function(LIVE)
      assert page.locator('#camera-msg').is_hidden() and page.locator('#camera-toggle').text_content()=='Stop Camera'
      assert page.locator('#camera-flip').is_visible() and page.locator('#camera-shot').is_visible()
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
    ctx.close()
    # Cyn can look at the live feed and at a photo taken with Take Photo.
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    payloads=[]
    def cloud(route):
      payloads.append(route.request.post_data_json)
      route.fulfill(status=200,content_type='application/json',body=json.dumps({'candidates':[{'content':{'parts':[{'text':'CAMERA_REPLY'}]}}]}))
    ctx.route('**/generativelanguage.googleapis.com/**',cloud)
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url())
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#camera-toggle').click();page.wait_for_function(LIVE)
    # No key: say that images need a key, and never pretend to see.
    page.locator('#chat-input').fill('what do you see');page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
    assert not payloads and 'Gemini API key' in page.locator('.msg.ai').last.text_content()
    assert 'Live camera frame' in page.locator('#chat-box').text_content()
    # With a key: Take Photo sends one JPEG frame to Gemini, and the image is not saved.
    page.evaluate("apiKey='test-key';CynData.setRaw('jarvis_api_key','test-key')")
    page.locator('#chat-input').fill('CAMERA_SHOT caption')
    page.locator('#camera-shot').click();page.wait_for_function('sending===false')
    assert len(payloads)==1
    shot=payloads[-1]['contents'][-1]['parts'][-1]['inlineData']
    assert shot['mimeType']=='image/jpeg' and shot['data'].startswith('/9j/') and len(shot['data'])>100
    assert 'CAMERA_SHOT caption' in json.dumps(payloads[-1]) and 'CAMERA_REPLY' in page.locator('.msg.ai').last.text_content()
    assert 'Camera photo; image not stored in backups' in page.locator('#chat-box').text_content()
    # Asking about the live view sends a fresh frame.
    page.locator('#chat-input').fill('can you see this');page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
    assert len(payloads)==2 and payloads[-1]['contents'][-1]['parts'][-1]['inlineData']['mimeType']=='image/jpeg'
    assert 'Live camera frame' in json.dumps(payloads[-1]) and 'inlineData' not in page.evaluate('JSON.stringify(state)')
    # Camera off: the same words go as text only.
    page.locator('#camera-toggle').click();page.wait_for_function('!CynCamera.active()')
    assert page.locator('#camera-shot').is_hidden()
    page.locator('#chat-input').fill('can you see this');page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
    assert len(payloads)==3 and 'inlineData' not in json.dumps(payloads[-1])
    ctx.close();browser.close();assert not errors,errors
    print('PASS: Core folds into one section, the live camera fills the space, flips, stops outside Base mode, reports a refused camera, and lets Cyn see a live frame or a taken photo; 0 page errors')
finally: server.shutdown()
