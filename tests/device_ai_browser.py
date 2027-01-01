"""On-device AI buttons and chat, with a stand-in engine. Nothing is downloaded.
The real model is checked by tests/device_ai_real.py, run by hand (466 MB)."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ENGINE="""
export class LoggerWithoutDebug {}
const list=() => JSON.parse(localStorage.getItem('fake_models')||'[]');
const save=v => localStorage.setItem('fake_models',JSON.stringify(v));
export class Wllama {
  setCompat(){}
  async exit(){}
  async loadModel(){ await new Promise(r=>setTimeout(r,window.slowLoad||0));if (window.failLoad) throw new Error('not enough memory'); }
  modelManager={
    getModels:async () => list().map(url => ({url,remove:async () => save(list().filter(u => u!==url))})),
    downloadModel:async (url,o) => {
      for (let i=1;i<=4;i++) {
        if (o.signal.aborted) throw new DOMException('Stopped','AbortError');
        if (window.failDownload) throw new Error('Failed to fetch');
        o.progressCallback({loaded:i*1e8,total:4e8});await new Promise(r => setTimeout(r,window.slow||5));
      }
      save([...list(),url]);
    }
  };
  async createChatCompletion({messages}) {
    window.lastMessages=messages;
    return (async function*(){ for (const c of ['**Hello**',' from',' the model']) { await new Promise(r => setTimeout(r,window.generateDelay||20));yield {choices:[{delta:{content:c}}]}; } })();
  }
}"""
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch()
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    ctx.route('**/vendor/wllama/wllama.js',lambda r:r.fulfill(content_type='text/javascript',body=ENGINE))
    page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('button',name='Base',exact=True).click() # at night she opens in Night mode
    main=page.locator('#device-ai-main');status=page.locator('#device-ai-status')
    def wait_status(text): page.wait_for_function("t=>document.getElementById('device-ai-status').textContent.includes(t)",arg=text)
    def ask(text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false')
      assert page.locator('.pending').count()==0
      return page.locator('.msg.ai').last.text_content()
    # About one reply in three gets a creepy aside after the model's words, so look past it.
    def answered(text): return page.evaluate('t=>CynPersona.withoutAside(t)',ask(text)).endswith('. Hello from the model')
    # Not downloaded: the built-in replies, exactly as before.
    assert "don't know that one offline" in ask('zzz qqq')
    # Failure and Stop both leave a working Download button.
    page.evaluate('window.failDownload=true');main.click();wait_status('Download failed')
    page.evaluate('window.failDownload=false;window.slow=300');main.click()
    page.wait_for_function("document.getElementById('device-ai-progress').value>0")
    assert main.text_content()=='Stop';main.click();wait_status('Download stopped')
    assert main.text_content()=='Download' and "don't know" in ask('zzz qqq')
    page.evaluate('window.slow=5');main.click();wait_status('Light AI is saved')
    assert main.is_hidden() and page.locator('#device-ai-delete').is_visible()
    assert page.locator('#device-ai-model').input_value()=='light'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Chat uses the model, with related facts; commands and exact answers do not.
    ask('remember that my dog is Zorro')
    # Now and then a creepy aside follows the model's reply. It is shown, but never sent back to the model.
    had=lambda: page.evaluate("CynPersona.asides.find(line=>state.chats.at(-1).text.endsWith(line))||''")
    for n in range(40):
      ask(f'gift ideas for my dog {n}');line=had()
      if line: break
    assert line and line in page.locator('.msg.ai').last.text_content()
    ask('more gift ideas for my dog');assert line not in str(page.evaluate('window.lastMessages'))
    assert answered('gift ideas for my dog')
    sent=page.evaluate('window.lastMessages');assert 'Zorro' in sent[0]['content'] and sent[1]['role']=='user' and sent[-1]['content']=='gift ideas for my dog'
    page.evaluate('window.lastMessages=null')
    for text,want in [('2 + 3 * 4','14'),('add milk to tasks','milk'),('what time is it','It is'),('hey Cyn, what time is it right now?','It is'),('what is my dog','Zorro')]: assert want in ask(text),text
    assert page.evaluate('window.lastMessages')is None
    # Enabled local model has priority over a key. No Google request, including failures.
    cloud=[]
    ctx.route('**/generativelanguage.googleapis.com/**',lambda r:(cloud.append(r.request.url),r.fulfill(status=500,body='{}')))
    page.evaluate("apiKey='fixture'");reply=ask('tell me a story')
    assert 'Hello from the model' in reply and not cloud
    assert 'flat, polite, childlike' in page.evaluate('window.lastMessages[0].content')
    assert 'Cyn' in ask('who are you') and 'Jarvis' not in ask('what is your name')
    page.evaluate("apiKey=''")
    # Turn Off unloads without deleting. Re-enable uses the same model.
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#device-ai-toggle').click();wait_status('Off. Cached')
    assert "don't know" in ask('zzz qqq') and page.evaluate("JSON.parse(localStorage.fake_models).length")==1
    page.reload();assert 'Off. Cached' in status.text_content()
    page.locator('#device-ai-toggle').click()
    assert answered('zzz qqq')
    # Stop during a reply settles the send, never sends to Google and never saves a partial reply.
    page.evaluate("window.generateDelay=1000;apiKey='fixture'")
    page.locator('#chat-input').fill('a very slow story');page.locator('#chat-input').press('Enter')
    page.wait_for_selector('.pending')
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#device-ai-toggle').click()
    page.wait_for_function('sending === false')
    assert 'I stopped.' in page.locator('.msg.ai').last.text_content()
    assert not cloud and page.locator('.pending').count()==0
    page.evaluate("window.generateDelay=0;apiKey=''")
    page.locator('#device-ai-toggle').click()
    # Survives a reload; leaving normally is not treated as a crash.
    page.reload();assert 'is saved' in status.text_content()
    page.evaluate('window.failLoad=true');assert 'not enough memory' in ask('hello there friend')
    assert 'off' in status.text_content() and main.text_content()=='Try Again'
    page.reload();assert 'interrupted' in status.text_content()
    page.evaluate('window.failLoad=false');assert "don't know" in ask('zzz qqq')
    main.click();assert answered('hello there friend')
    # A page the browser killed mid-answer must not crash again on the next message.
    page.evaluate("localStorage.setItem('jarvis_device_ai_busy','1')")
    page.reload();assert 'interrupted' in status.text_content() and "don't know" in ask('zzz qqq')
    main.click();assert answered('zzz qqq')
    # Cancellation while the model is allocating also settles safely.
    base_button=page.get_by_role('button',name='Base',exact=True);base_button.click()
    page.locator('#device-ai-toggle').click();page.locator('#device-ai-toggle').click()
    page.evaluate('window.slowLoad=1000')
    page.locator('#chat-input').fill('load cancellation fixture');page.locator('#chat-input').press('Enter')
    page.wait_for_selector('.pending');base_button.click();page.locator('#device-ai-toggle').click()
    page.wait_for_function('sending === false')
    assert 'I stopped.' in page.locator('.msg.ai').last.text_content()
    assert not page.evaluate("DeviceAI.ready()")
    page.evaluate('window.slowLoad=0');page.locator('#device-ai-toggle').click()
    # The browser can clear the file on its own.
    page.reload();page.evaluate("localStorage.removeItem('fake_models')")
    assert 'the saved AI is gone' in ask('hello there friend') and main.text_content()=='Download'
    main.click();wait_status('is saved');page.locator('#device-ai-delete').click();wait_status('Nothing downloaded')
    assert page.evaluate("localStorage.getItem('fake_models')")=='[]'
    assert not errors,errors
    print('PASS: on-device AI download, stop, failure, chat, crash guard, cleared storage and delete; 0 page errors')
    browser.close()
finally: server.shutdown()
