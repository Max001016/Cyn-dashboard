"""Lookups in a real browser. Wikipedia and Wikidata are stand-ins; nothing else may be contacted."""
import json,os,threading
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
out=Path(os.environ.get('PROOF_DIR','/tmp/cyn-proof'));out.mkdir(exist_ok=True)
GAME={'title':'Ghost of Yōtei','index':2,'extract':'Ghost of Yōtei is a 2025 action-adventure game. <img src=x onerror="window.hacked=1">','fullurl':'https://en.wikipedia.org/wiki/Ghost_of_Yotei','pageprops':{'wikibase_item':'Q1'}}
OTHER={'title':'Marvel Rivals','index':1,'extract':'Another game.','fullurl':'https://en.wikipedia.org/wiki/Marvel_Rivals','pageprops':{'wikibase_item':'Q2'}}
NIKE={'title':'Nike, Inc.','index':1,'extract':'Nike is a shoe company.','fullurl':'https://en.wikipedia.org/wiki/Nike,_Inc.','pageprops':{'wikibase_item':'Q3'}}
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch()
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    page=ctx.new_page();errors=[];sent=[];broken=False
    page.on('pageerror',lambda e:errors.append(str(e)))
    def answer(route):
      address=urlparse(route.request.url)
      if address.hostname=='127.0.0.1': return route.continue_()
      q={k:v[0] for k,v in parse_qs(address.query).items()};sent.append((address.hostname,q))
      if broken: return route.fulfill(status=429,body='busy')
      if address.hostname=='www.wikidata.org': body={'entities':{'Q3':{'claims':{'P856':[{'rank':'normal','mainsnak':{'datavalue':{'value':'https://www.nike.com/'}}}]}}}}
      elif 'titles' in q: body={'query':{'pages':[{'title':t,'missing':True} for t in q['titles'].split('|')]}}
      else: body={'query':{'pages':[NIKE] if 'nike' in q['gsrsearch'] else [OTHER,GAME]}}
      route.fulfill(status=200,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'},body=json.dumps(body))
    page.route('**/*',answer)
    page.goto(url);page.wait_for_timeout(500)
    def ask(text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter')
      page.wait_for_function('sending === false')
      reply=page.locator('.msg.ai').last
      links=reply.locator('a').evaluate_all('a=>a.map(x=>[x.textContent,x.href,x.target,x.rel])')
      print(text,'=>',reply.text_content(),flush=True)
      return reply.text_content(),links
    text,links=ask('how many rivals are in ghost of yotei')
    assert 'look it up' in text and not links and not sent,'an ordinary question must stay on the device'
    text,links=ask('look it up')
    assert '2025 action-adventure' in text and 'general page' in text
    assert links[0][:2]==['Wikipedia: Ghost of Yōtei',GAME['fullurl']]
    assert links[-1][1].startswith('https://www.google.com/search?q=how%20many%20rivals')
    assert all(l[2:]==['_blank','noopener noreferrer'] for l in links)
    assert not page.evaluate('window.hacked') and not page.locator('.msg img').count()
    assert {h for h,_ in sent}<={'en.wikipedia.org','www.wikidata.org'},sent
    text,links=ask('find the returns page on the Nike website')
    assert links[0][:2]==['Open nike.com','https://www.nike.com/']
    assert links[1][1]=='https://www.google.com/search?q=returns%20site%3Anike.com'
    assert page.locator('.msg-links a').evaluate_all('a=>a.every(x=>x.getBoundingClientRect().height>=44)')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#chat-box').screenshot(path=str(out/'lookup.png'))
    page.reload();page.wait_for_timeout(400)
    assert page.locator('.msg-links').count()==2,'links survive a reload'
    broken=True
    text,links=ask('look up chocolate cake')
    assert 'did not answer' in text and len(links)==1 and 'google.com' in links[0][1]
    ctx.set_offline(True)
    text,links=ask('look up chocolate cake')
    assert 'cannot reach the internet' in text and not links
    before=len(sent);text,_=ask('add Dune to my watchlist');assert 'Added "Dune"' in text and len(sent)==before
    assert not errors,errors
    print('PASS: lookups, links, last question, unsafe text, failure and offline; 0 page errors')
    browser.close()
finally: server.shutdown()
