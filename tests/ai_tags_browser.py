"""A Gemini reply with the newer action tags moves a show, updates a book, and leaves no raw tag in chat."""
import json,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--disable-dev-shm-usage']);ctx=browser.new_context(service_workers='block');page=ctx.new_page();errors=[];payloads=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def api(route):
      payloads.append(route.request.post_data_json)
      route.fulfill(status=200,content_type='application/json',body=json.dumps({'candidates':[{'content':{'parts':[{'text':'All set. [ADD_WATCHLIST: Spider-Man: Brand New Day | Have Watched] [MOVE_WATCHLIST: Dune | Going to Watch] [BOOK_PAGE: The Alchemist | 20 | 300] [ADD_TASK: Buy milk]'}]}}]}))
    ctx.route('**/generativelanguage.googleapis.com/**',api)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.evaluate("state.watchlist=[{title:'Dune',stage:'To Watch'}];state.books=[{title:'The Alchemist',page:5,total:0}];state.tasks=[];initUI();apiKey='test-key';CynData.setRaw('jarvis_api_key','test-key')")
    page.locator('#chat-input').fill('Suggest a show to add for later');page.locator('#chat-input').press('Enter')
    page.wait_for_function('sending===false')
    reply=page.locator('.msg.ai').last.text_content()
    assert '[ADD_' not in reply and '[MOVE_' not in reply and '[BOOK_' not in reply,reply
    state=page.evaluate('({watchlist:state.watchlist,books:state.books,tasks:state.tasks})')
    assert state['watchlist']==[{'title':'Spider-Man: Brand New Day','stage':'Have Watched'},{'title':'Dune','stage':'Going to Watch'}],state['watchlist']
    assert state['books']==[{'title':'The Alchemist','page':20,'total':300}],state['books']
    assert state['tasks']==['Buy milk'],state['tasks']
    assert 'Moved "Dune" to Going to Watch' in reply and 'Updated "The Alchemist" (page 20 of 300)' in reply,reply
    prompt=payloads[-1]['systemInstruction']['parts'][0]['text']
    for word in ('ADD_WATCHLIST','MOVE_WATCHLIST','BOOK_PAGE','Have Watched','Going to Watch','To Watch'):assert word in prompt,word
    assert not errors,errors
    browser.close()
  print('PASS: Gemini tags move shows between stages, update books, add tasks, and keep the prompt rules; 0 page errors')
finally:server.shutdown()
