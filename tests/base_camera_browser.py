"""Base mode: Core folds into one section, the live camera fills its space, and Cyn can look through it."""
import json,threading,time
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
    payloads=[];reply={'text':'CAMERA_REPLY'}
    def cloud(route):
      payloads.append(route.request.post_data_json)
      route.fulfill(status=200,content_type='application/json',body=json.dumps({'candidates':[{'content':{'parts':[{'text':reply['text']}]}}]}))
    ctx.route('**/generativelanguage.googleapis.com/**',cloud)
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url())
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#camera-toggle').click();page.wait_for_function(LIVE)
    # No key: say that images need a key, and never pretend to see.
    page.locator('#chat-input').fill('what do you see');page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
    assert not payloads and 'Gemini API key' in page.locator('.msg.ai').last.text_content()
    assert 'Live camera frame' in page.locator('#chat-box').text_content()
    # Auto Watch without a key says what is missing and stays off.
    page.locator('#camera-watch').click()
    assert not page.evaluate('CynCamera.watching()') and 'Gemini API key' in page.locator('#camera-msg').text_content()
    assert not payloads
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
    # Auto Watch checks the view by itself and tells him only when it sees something new.
    page.locator('#camera-toggle').click();page.wait_for_function(LIVE)
    assert page.locator('#camera-watch').is_visible() and page.locator('#camera-watch').text_content()=='Auto Watch'
    reply['text']='VIEW: a desk with a cup'
    before=page.locator('.msg.ai').count()
    page.locator('#camera-watch').click()
    assert page.locator('#camera-watch').text_content()=='Stop Watch'
    end=time.monotonic()+5
    while len(payloads)<4:
      assert time.monotonic()<end,'Auto Watch did not check the view'
      page.wait_for_timeout(50)
    page.wait_for_timeout(200)
    assert len(payloads)==4 and 'Describe the camera view' in json.dumps(payloads[3])
    assert payloads[3]['contents'][0]['parts'][1]['inlineData']['mimeType']=='image/jpeg'
    assert page.locator('.msg.ai').count()==before,'a baseline view is not announced'
    markjs="()=>{const m=document.querySelector('#camera-marks .camera-mark'),s=document.getElementById('camera-stage'),t=m?.querySelector('.camera-tag');return m?{x:parseFloat(m.style.left),y:parseFloat(m.style.top),w:s.clientWidth,h:s.clientHeight,tag:t?.textContent||'',side:m.classList.contains('right')||m.classList.contains('left')}:null}"
    reply['text']='NEW: A cat jumped onto the desk.\nAT: 500,400\nLABEL: cat'
    page.evaluate('CynCamera.tick()')
    assert len(payloads)==5 and 'Last view: a desk with a cup' in json.dumps(payloads[4])
    assert 'AT: <x>,<y>' in json.dumps(payloads[4]) and 'LABEL:' in json.dumps(payloads[4])
    page.wait_for_function("document.querySelector('#chat-box').textContent.includes('cat jumped')")
    assert page.locator('.msg.ai').count()==before+1
    assert 'inlineData' not in page.evaluate('JSON.stringify(state)')
    # The sighting gets a glowing yellow ring on its point and a name box next to it.
    assert 'rgb(255, 230, 51)' in page.locator('#camera-marks .camera-ring').evaluate('e=>getComputedStyle(e).borderTopColor')
    assert page.locator('#camera-marks .camera-tag').is_visible()
    pos=page.evaluate(markjs)
    assert pos and pos['tag']=='cat' and pos['side'],pos
    assert abs(pos['x']-pos['w']/2)<pos['w']*0.15 and abs(pos['y']-pos['h']*0.4)<pos['h']*0.2,pos
    reply['text']='SAME'
    page.evaluate('CynCamera.tick()');page.wait_for_timeout(200)
    assert len(payloads)==6 and 'cat jumped' in json.dumps(payloads[5]) and page.locator('.msg.ai').count()==before+1,'nothing new is not announced'
    assert page.locator('#camera-marks .camera-mark').count()==1,'a same view keeps the mark'
    # A sighting with no point clears the old mark.
    reply['text']='NEW: A bus went by.'
    page.evaluate('CynCamera.tick()')
    page.wait_for_function("document.querySelector('#chat-box').textContent.includes('bus went by')")
    assert len(payloads)==7 and page.locator('#camera-marks .camera-mark').count()==0
    # A point near the edge stays inside the stage, with its name box beside it.
    reply['text']='NEW: A dog ran past.\nAT: 100,900\nLABEL: dog'
    page.evaluate('CynCamera.tick()')
    page.wait_for_function("document.querySelector('#chat-box').textContent.includes('dog ran past')")
    assert len(payloads)==8
    pos=page.evaluate(markjs)
    assert pos and pos['tag']=='dog' and 0<pos['x']<pos['w'] and 0<pos['y']<pos['h'] and pos['side'],pos
    # Turning the camera off stops the watch and removes the mark.
    page.locator('#camera-toggle').click();page.wait_for_function('!CynCamera.active()')
    assert not page.evaluate('CynCamera.watching()') and page.locator('#camera-watch').is_hidden()
    assert page.locator('#camera-marks .camera-mark').count()==0
    ctx.close();browser.close();assert not errors,errors
    print('PASS: Core folds into one section, the live camera fills the space, flips, stops outside Base mode, reports a refused camera, lets Cyn see a live frame or a taken photo, and Auto Watch speaks only about new things and marks their spot on the view; 0 page errors')
finally: server.shutdown()
