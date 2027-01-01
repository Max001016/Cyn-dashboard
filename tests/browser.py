"""Real browser regression paths. Fixture data only; network AI is a controlled stand-in."""
import base64,json,os,subprocess,time,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
out=Path(os.environ.get('PROOF_DIR','/tmp/cyn-proof'));out.mkdir(exist_ok=True)
try:
  with sync_playwright() as pw:
    # Nothing may reach the real Google, even if a stand-in route is missed.
    browser=pw.chromium.launch(args=['--host-resolver-rules=MAP *.googleapis.com ~NOTFOUND'])
    # A service worker can carry requests past ctx.route, so it gets its own context at the end.
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');open_boxes(ctx)
    page=ctx.new_page(); errors=[]; payloads=[];accept=True;dialogs=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def dialog(d):
      dialogs.append(d.message)
      d.accept() if accept else d.dismiss()
    page.on('dialog',dialog)
    page.goto(url);page.wait_for_timeout(600)
    def ask(text):
      page.locator('#chat-input').fill(text)
      page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false')
      reply=page.locator('.msg.ai').last.text_content()
      print(f'{text} => {reply}',flush=True)
      return reply
    def state(): return page.evaluate('JSON.parse(JSON.stringify(state))')
    def check(text,contains):
      reply=ask(text);assert contains.lower() in reply.lower(),(text,reply,contains)
      return reply
    check('who are you','Cyn')
    assert 'Jarvis' not in page.locator('.msg.ai').last.text_content()
    check('add party hats to my tasks','party hats')
    assert state()['tasks']==['party hats'] and not state()['materials']
    check('show my tasks','party hats')
    page.get_by_role('button',name='Planning',exact=True).click()
    page.get_by_role('button',name='Next 2 Hours',exact=True).click()
    assert 'party hats' in page.locator('.msg.ai').last.text_content()
    assert page.evaluate("CynPersona.actions.some(a=>state.chats.at(-1).text.startsWith(a))")
    assert page.evaluate("Object.values(MODE_CUES).flat().every(cue=>CynPersona.actions.includes(cue))")
    page.get_by_role('button',name='Copy Markdown',exact=True).click()
    assert page.locator('.msg.ai').last.text_content().split('. ',1)[1].startswith('Markdown checklist ready:')
    assert '- [ ] party hats' in page.locator('.msg.ai').last.text_content()
    assert not page.evaluate('!!state.chats.at(-1).cloud')
    page.screenshot(path=str(out/'after-tasks.png'))
    check('add eggs to my shopping list','Added "eggs" to your tasks');check('remove eggs from my shopping list','Removed "eggs"')
    check('add milk to tasks','milk');check('remove milk from tasks','Removed')
    assert 'milk' not in state()['tasks']
    check('add Dune to my books','books')
    assert state()['books'][0]['title']=='Dune' and not state()['watchlist']
    check("i'm on page 30 of Dune",'30')
    check('what page am I on in Dune','30');check('show my books','Dune')
    page.screenshot(path=str(out/'after-books.png'))
    check('add Arrival to my watchlist','Arrival')
    check('what’s on my watchlist','Arrival')
    stage=lambda title:[w['stage'] for w in state()['watchlist'] if w['title']==title]
    for said,title,want in [
      ('add Spider-Man: Brand New Day to my watch list','Spider-Man: Brand New Day','To Watch'),
      ('I want to watch Coco, add it to my watch list','Coco','To Watch'),
      ('put Steven Universe in my already watched list','Steven Universe','Have Watched'),
      ('No, I said add Up to my watched list','Up','Have Watched'),
      ('put Shrek in stuff that was already watched','Shrek','Have Watched'),
      ('add to my watched list: Cars','Cars','Have Watched'),
      ('move Coco to watched','Coco','Have Watched')]:
        check(said,title);assert stage(title)==[want],(said,state()['watchlist'])
    page.evaluate("state.watchlist.push({title:'Bluey Add to My Watched List',stage:'To Watch'});saveState()");page.reload()
    assert stage('Bluey')==['Have Watched'],state()['watchlist']
    check('remove Bluey from my watched list','Bluey')
    check('add Up to my watchlist','already on your watchlist');assert stage('Up')==['Have Watched']
    check('what is on my watched list','Steven Universe')
    for title in ['Spider-Man: Brand New Day','Coco','Steven Universe','Up','Shrek','Cars']:check(f'remove {title} from my watchlist',title)
    assert [w['title'] for w in state()['watchlist']]==['Arrival'],state()['watchlist']
    page.get_by_role('button',name='Library',exact=True).click()
    page.get_by_role('button',name='Change stage for Arrival: To Watch').click()
    assert state()['watchlist'][0]['stage']=='Going to Watch'
    check('2 + 3 * 4','14');check('10 - 4','6')
    assert 'It is' not in ask('sometimes I get tired')
    assert 'tasks:' not in ask('was this good')
    check('45 second timer','45')
    assert page.locator('#timer-display').text_content()=='00:45'
    check('2 minute timer','2 minutes')
    assert page.locator('#timer-display').text_content() in ['02:00','01:59']
    for said in ['do a one minute and 30 second timer','No, I need a one minute and 30-second timer, one that lasts a minute and 30 seconds.']:
        check(said,'1 minute 30 seconds')
        assert page.locator('#timer-display').text_content() in ['01:30','01:29'],said
    check('what is the current time','It is')
    check('2 minute timer','2 minutes')
    assert page.locator('#timer-display').text_content() in ['02:00','01:59']
    check('remember that my dog is Zorro','remember')
    check('what do you know about my dog','Zorro')
    check('remember to buy bread','bread')
    page.reload();check('what do you know about my dog','Zorro')
    check('what page am I on in Dune','30')
    check('forget my dog','Forgotten')
    assert not state()['facts']
    check('remember that my bike is blue','remember')
    before=state()
    accept=False;page.evaluate('resetMemory()');assert state()==before;accept=True
    def upload(content):
      page.set_input_files('#import-file',{'name':'fixture.json','mimeType':'application/json','buffer':content.encode()})
      page.wait_for_timeout(200)
    upload('{bad');assert state()==before and 'Import failed' in dialogs[-1]
    upload('{"tasks":"abc"}');assert state()==before and 'Import failed' in dialogs[-1]
    upload('{"tasks":["okay"],"books":"invalid"}');assert state()==before
    accept=False;upload('{"tasks":["replaced"]}');accept=True;assert state()==before
    upload('{"watchlist":["Legacy Movie"]}')
    assert state()['watchlist']==[{'title':'Legacy Movie','stage':'To Watch'}]
    assert state()['books']==before['books']
    with page.expect_download() as downloaded: page.evaluate('exportAllMemory()')
    backup=Path(downloaded.value.path()).read_text();data=json.loads(backup)
    assert 'facts' in data and 'apiKey' not in data
    page.evaluate('resetMemory()');assert not state()['tasks']
    upload(backup);assert state()['books']==before['books'] and state()['facts']==before['facts']
    # Bad theme and malformed stored JSON must not crash startup.
    page.evaluate("localStorage.setItem('jarvis_theme_idx','abc');localStorage.setItem('jarvis_materials','{bad')")
    page.reload();page.wait_for_timeout(300)
    assert page.evaluate("localStorage.getItem('jarvis_materials_recovery')")=='{bad'
    check('show my tasks','party hats')
    page.evaluate("localStorage.setItem('jarvis_tasks','\"abc\"')")
    page.reload();page.wait_for_timeout(300);check('show my tasks','empty')
    assert page.locator('#storage-status').text_content()
    # Fake API calls assert actual request body, not only the reply.
    def api(route):
      payloads.append(route.request.post_data_json)
      route.fulfill(status=200,content_type='application/json',body=json.dumps({'candidates':[{'content':{'parts':[{'text':'Stand-in reply'}]}}]}))
    ctx.route('**/generativelanguage.googleapis.com/**',api)
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#api-key-input').fill('fixture-not-a-real-key')
    page.get_by_role('button',name='Save Key',exact=True).click()
    page.evaluate("state.facts.push({text:'UNSPOKEN_PRIVATE_FACT_7D6',at:'2026-01-01'});saveState()")
    check('My favorite planet is Saturn','Stand-in')
    assert 'UNSPOKEN_PRIVATE_FACT_7D6' not in json.dumps(payloads[-1])
    assert 'Saved memory:' not in payloads[-1]['systemInstruction']['parts'][0]['text']
    assert 'flat, polite, childlike' in payloads[-1]['systemInstruction']['parts'][0]['text']
    check('Which planet did I just name','Stand-in')
    contents=payloads[-1]['contents']
    assert any('My favorite planet is Saturn' in p.get('text','') for turn in contents for p in turn['parts'])
    assert any(turn['role']=='model' for turn in contents)
    count=len(payloads);check('45 second timer','45');assert len(payloads)==count
    # Successful AI replies preserve main's additive action tags, visibly and only once.
    ctx.unroute('**/generativelanguage.googleapis.com/**')
    def tagged_api(route):
      payloads.append(route.request.post_data_json)
      route.fulfill(status=200,content_type='application/json',body=json.dumps({'candidates':[{'content':{'parts':[{'text':'Saved your suggestions. [ADD_WATCHLIST:  Tagged Movie  ] [ADD_TASK:  Tagged Task  ] [ADD_MATERIAL:  Tagged Steel  ]'}]}}]}))
    ctx.route('**/generativelanguage.googleapis.com/**',tagged_api)
    prior=state()
    reply=ask('Suggest three new additions for later')
    assert '[ADD_' not in reply
    assert 'Added "Tagged Movie"' in reply and 'Added "Tagged Task"' in reply and 'Added "Tagged Steel"' in reply
    assert state()['watchlist'][0]['title']=='Tagged Movie'
    assert state()['tasks'][0]=='Tagged Task' and state()['materials'][0]=='Tagged Steel'
    assert all(x in state()['tasks'] for x in prior['tasks'])
    assert 'ADD_WATCHLIST' in payloads[-1]['systemInstruction']['parts'][0]['text']
    page.evaluate("state.watchlist[0].stage='Have Watched';saveState()")
    ask('Suggest those same three additions again')
    assert state()['tasks'].count('Tagged Task')==1
    assert sum(w['title']=='Tagged Movie' for w in state()['watchlist'])==1
    assert state()['watchlist'][0]['stage']=='Have Watched'
    ctx.unroute('**/generativelanguage.googleapis.com/**')
    ctx.route('**/generativelanguage.googleapis.com/**',api)
    # Actual upload control sends real bytes, without persisting them in memory.
    png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
    page.get_by_role('button',name='Base',exact=True).click()
    page.locator('#chat-input').fill('What is in this image?')
    page.set_input_files('#photo-input',{'name':'pixel.png','mimeType':'image/png','buffer':png})
    page.wait_for_function('sending === false')
    image=payloads[-1]['contents'][-1]['parts'][-1]['inlineData']
    assert image['mimeType']=='image/png' and base64.b64decode(image['data'])==png
    assert 'inlineData' not in json.dumps(state())
    ctx.unroute('**/generativelanguage.googleapis.com/**')
    ctx.route('**/generativelanguage.googleapis.com/**',lambda r:r.fulfill(status=500,body='{}'))
    reply=ask('who was Zorro');assert 'Answered offline' in reply and 'watchlist' not in reply.lower()
    # No API key: explain that photo analysis is unavailable, never pretend to see it.
    page.evaluate("apiKey='';CynData.setRaw('jarvis_api_key','')")
    page.set_input_files('#photo-input',{'name':'pixel.png','mimeType':'image/png','buffer':png})
    page.wait_for_function('sending === false')
    assert 'cannot analyze images offline' in page.locator('.msg.ai').last.text_content()
    page.evaluate('startRestTimer(1)');page.wait_for_timeout(1250)
    assert page.locator('#timer-display').text_content()=='00:00'
    # Every input/select is named; every mode opens by its actual button.
    assert page.evaluate("[...document.querySelectorAll('input,select')].every(e=>e.getAttribute('aria-label')||e.labels.length)")
    for title,mode in [('Base','base'),('Night','night'),('Planning','planning'),('Engineering','engineering'),('Library','library'),('Martial Arts','martialArts'),('Offline Index','index')]:
      page.get_by_role('button',name=title,exact=True).click()
      assert page.locator('#panel-'+mode).is_visible()
      assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),title
    page.get_by_role('button',name='Base',exact=True).click()
    page.screenshot(path=str(out/'after-phone.png'))
    page.set_viewport_size({'width':1280,'height':800})
    page.screenshot(path=str(out/'after-desktop.png'))
    # Install the actual worker and reload offline, rather than just mocking fetch.
    saved=ctx.storage_state();ctx.close()
    ctx=browser.new_context(viewport={'width':390,'height':844},storage_state=saved);open_boxes(ctx)
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',dialog)
    page.goto(url);page.evaluate('navigator.serviceWorker.ready')
    page.reload();page.wait_for_timeout(300)
    assert page.evaluate('!!navigator.serviceWorker.controller')
    ctx.set_offline(True);page.reload();page.wait_for_timeout(300)
    check('show my books','Dune')
    check('what do you remember about my bike','blue')
    assert not errors,errors
    print('PASS: browser regression paths, phone modes, backups, stubbed AI/photos and offline reload; 0 page errors')
    browser.close()
finally: server.shutdown()
