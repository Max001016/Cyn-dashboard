"""Assert the real Gemini request body, never just text shown in chat.
All keys, model output and saved items below are controlled fixtures."""
import ast,base64,json,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

# Reuse only the stand-in engine string; do not execute the other test.
tree=ast.parse(Path('tests/device_ai_browser.py').read_text())
ENGINE=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='ENGINE' for t in n.targets))
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();ctx=browser.new_context(service_workers='block',viewport={'width':390,'height':844})
    ctx.route('**/vendor/wllama/wllama.js',lambda r:r.fulfill(content_type='text/javascript',body=ENGINE))
    requests=[];payloads=[];fail=[False];errors=[]
    page=ctx.new_page();page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    def cloud(route):
      payloads.append(route.request.post_data_json)
      body={} if fail[0] else {'candidates':[{'content':{'parts':[{'text':f'CLOUD_REPLY_{len(payloads)}'}]}}]}
      route.fulfill(status=500 if fail[0] else 200,content_type='application/json',body=json.dumps(body))
    ctx.route('**/generativelanguage.googleapis.com/**',cloud)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    assert not any('/vendor/' in u or 'huggingface.co' in u for u in requests)
    def base():page.get_by_role('button',name='Base',exact=True).click()
    def ask(text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false')
      return page.locator('.msg.ai').last.text_content()
    def private_absent(payload):
      wire=json.dumps(payload)
      for text in ['PRIVATE_LEGACY','PRIVATE_FACT','PRIVATE_TASK','LOCAL_DEVICE','Hello from the model']:
        assert text not in wire,(text,wire)
      roles=[c['role'] for c in payload['contents']]
      assert roles[0]=='user' and roles[-1]=='user'
      assert all(a!=b for a,b in zip(roles,roles[1:])),roles
    page.evaluate("state.chats.push({role:'user',text:'PRIVATE_LEGACY old question'},{role:'ai',text:'PRIVATE_LEGACY old answer'});saveState()")
    ask('remember that my safe code is PRIVATE_FACT')
    ask('add PRIVATE_TASK to my tasks');ask('show my tasks')
    base();page.locator('#device-ai-main').click()
    page.wait_for_function("document.getElementById('device-ai-status').textContent.includes('AI is saved')")
    page.locator('#api-key-input').fill('fixture-not-a-real-key');page.get_by_role('button',name='Save Key',exact=True).click()
    assert 'Hello from the model' in ask('LOCAL_DEVICE first question')
    assert not payloads
    base();page.locator('#device-ai-toggle').click()
    assert 'CLOUD_REPLY_1' in ask('CLOUD_FIRST question')
    private_absent(payloads[-1]);assert len(payloads[-1]['contents'])==1
    ask('add PRIVATE_TASK_TWO to tasks');ask('show my tasks')
    assert 'CLOUD_REPLY_2' in ask('CLOUD_SECOND follow-up')
    private_absent(payloads[-1])
    wire=json.dumps(payloads[-1]);assert 'CLOUD_FIRST' in wire and 'CLOUD_REPLY_1' in wire
    fail[0]=True
    fallback=ask('CLOUD_FAILED question');assert 'Answered offline' in fallback
    fail[0]=False;ask('CLOUD_AFTER_FAILURE follow-up')
    private_absent(payloads[-1])
    wire=json.dumps(payloads[-1]);assert 'CLOUD_FAILED' in wire and 'Answered offline' not in wire
    assert payloads[-1]['contents'][-1]['parts']==[{'text':'CLOUD_FAILED question'},{'text':'CLOUD_AFTER_FAILURE follow-up'}]
    # A photo turn keeps its caption/reply as context, not persisted image bytes.
    base();page.locator('#chat-input').fill('CLOUD_PHOTO caption')
    png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
    page.set_input_files('#photo-input',{'name':'pixel.png','mimeType':'image/png','buffer':png})
    page.wait_for_function('sending === false')
    assert payloads[-1]['contents'][-1]['parts'][-1]['inlineData']['data']==base64.b64encode(png).decode()
    photo_reply=f'CLOUD_REPLY_{len(payloads)}'
    ask('CLOUD_PHOTO_FOLLOW_UP')
    private_absent(payloads[-1]);wire=json.dumps(payloads[-1])
    assert 'CLOUD_PHOTO caption' in wire and photo_reply in wire and 'inlineData' not in wire
    # Provenance survives real reload, export, reset and import controls.
    base()
    with page.expect_download() as download:page.get_by_role('button',name='Export USB',exact=True).click()
    backup=Path(download.value.path()).read_text();saved=json.loads(backup)
    assert any(c.get('cloud') is True and c['text']=='CLOUD_FIRST question' for c in saved['chats'])
    assert all(not c.get('cloud') for c in saved['chats'] if 'PRIVATE_' in c['text'] or 'LOCAL_DEVICE' in c['text'])
    page.reload();ask('CLOUD_AFTER_RELOAD')
    private_absent(payloads[-1]);assert 'CLOUD_FIRST' in json.dumps(payloads[-1])
    base();page.get_by_role('button',name='Reset Memory',exact=True).click()
    page.set_input_files('#import-file',{'name':'fixture.json','mimeType':'application/json','buffer':backup.encode()})
    page.wait_for_function("state.chats.some(c=>c.cloud===true && c.text==='CLOUD_FIRST question')")
    ask('CLOUD_AFTER_IMPORT')
    private_absent(payloads[-1]);wire=json.dumps(payloads[-1]);assert 'CLOUD_FIRST' in wire and photo_reply in wire
    assert not errors,errors
    print('PASS: actual request bodies exclude local/device/legacy/fallback turns; cloud and photo context stays valid across interleaving, reload and backup export/import; 0 page errors')
    browser.close()
finally:server.shutdown()
