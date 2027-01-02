"""The on-device AI changes saved lists with tags: the right stage and page are saved, and no raw tag shows.
It gets the saved titles and tag rules only when the request may change a list. Nothing is downloaded."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes
from fake_engine import ENGINE
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');open_boxes(ctx)
    ctx.route('**/vendor/wllama/wllama.js',lambda r:r.fulfill(content_type='text/javascript',body=ENGINE))
    page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('button',name='Base',exact=True).click()
    page.get_by_role('button',name='iPhone',exact=True).click()
    page.evaluate("state.watchlist=[{title:'Dune',stage:'To Watch'}];state.books=[{title:'The Alchemist',page:5,total:0}];state.tasks=[];initUI()")
    page.locator('#device-ai-main').click()
    page.wait_for_function("document.getElementById('device-ai-status').textContent.includes('Light AI is saved')")
    page.evaluate("window.fakeReply=['All set. ','[ADD_WATCHLIST: Spider-Man: Brand New Day | Have Watched] [MOVE_WATCHLIST: Dune | Going to Watch] [BOOK_PAGE: The Alchemist | page 20 of 300]']")
    # A request the built-in word matcher leaves to the model, so the model's tags do the filing.
    page.locator('#chat-input').fill('Suggest a show to add for later')
    page.locator('#chat-input').press('Enter')
    page.wait_for_function('sending === false')
    assert page.locator('.pending').count()==0
    reply=page.locator('.msg.ai').last.text_content()
    assert not any(tag in reply for tag in ('[ADD_','[MOVE_','[BOOK_')),reply
    state=page.evaluate('({watchlist:state.watchlist,books:state.books})')
    assert state['watchlist']==[{'title':'Spider-Man: Brand New Day','stage':'Have Watched'},{'title':'Dune','stage':'Going to Watch'}],state['watchlist']
    assert state['books']==[{'title':'The Alchemist','page':20,'total':300}],state['books']
    assert 'Moved "Dune" to Going to Watch' in reply and 'Updated "The Alchemist" (page 20 of 300)' in reply,reply
    prompt=page.evaluate('window.lastMessages[0].content')
    assert 'Dune (To Watch)' in prompt and 'The Alchemist (page 5)' in prompt,prompt
    for word in ('ADD_WATCHLIST','MOVE_WATCHLIST','BOOK_PAGE','Have Watched','Going to Watch','To Watch'): assert word in prompt,word
    # Ordinary chat does not get the list rules or the saved titles.
    page.evaluate("window.lastMessages=null;window.fakeReply=['Once upon a time.']")
    page.locator('#chat-input').fill('tell me a story about a dragon')
    page.locator('#chat-input').press('Enter')
    page.wait_for_function('sending === false')
    plain=page.evaluate('window.lastMessages[0].content')
    assert 'MOVE_WATCHLIST' not in plain and 'Dune (To Watch)' not in plain and 'The Alchemist' not in plain,plain
    assert 'Once upon a time' in page.locator('.msg.ai').last.text_content()
    assert not errors,errors
    browser.close()
  print('PASS: on-device AI tags move shows, update books, report what was saved, and only get list rules on list requests; 0 page errors')
finally:server.shutdown()
