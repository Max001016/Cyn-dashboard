"""What he says about books and shows, through the real chat box: the right thing is saved, and she says so."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
W,G,H='To Watch','Going to Watch','Have Watched'
SU={'Steven Universe':W}
# said, books before, shows before, books after, shows after
CASES=[
 ("Log page 75 for The Alchemist",{'The Alchemist':20},{},{'The Alchemist':75},{}),
 ("the alchemist, page 64",{'The Alchemist':20},{},{'The Alchemist':64},{}),
 ("I just got to page 91 in the alchemist",{'The Alchemist':20},{},{'The Alchemist':91},{}),
 ("Okay so now I'm on page two hundred and twelve of the alchemist",{'The Alchemist':20},{},{'The Alchemist':212},{}),
 ("I started reading Percy Jackson and I'm on page 14",{},{},{'Percy Jackson':14},{}),
 ("I am reading The Maze Runner, I'm on page 30",{},{},{'The Maze Runner':30},{}),
 ("bookmark page 17 of catching fire",{},{},{'Catching Fire':17},{}),
 ("Put the book Dune in my book tracker on page 5",{},{},{'Dune':5},{}),
 ("add dune to my book list at page 100 of 412",{},{},{'Dune':100},{}),
 ("Can you log that I'm on page 9 of Animal Farm?",{},{},{'Animal Farm':9},{}),
 ("I left off on page 77 of Dune",{'Dune':5},{},{'Dune':77},{}),
 ("My page in Dune is 80",{'Dune':5},{},{'Dune':80},{}),
 ("change my page in Dune to 81",{'Dune':5},{},{'Dune':81},{}),
 ("get rid of Dune from my book list",{'Dune':5},{},{},{}),
 ("remove all the alchemist books",{'The Alchemist':0,'The Alchemist again':0},{},{},{}),
 ("Spider-Man brand new day should be in my have watched list",{},{'Spider-Man: Brand New Day':W},{},{'Spider-Man: Brand New Day':H}),
 ("I already watched Steven Universe",{},SU,{},{'Steven Universe':H}),
 ("I finished watching Steven Universe",{},SU,{},{'Steven Universe':H}),
 ("I've already seen Steven Universe, move it to watched",{},SU,{},{'Steven Universe':H}),
 ("Put Steven Universe in the list of stuff I've already watched",{},SU,{},{'Steven Universe':H}),
 ("Steven Universe goes in already watched",{},SU,{},{'Steven Universe':H}),
 ("Move Steven Universe over to the going to watch section",{},SU,{},{'Steven Universe':G}),
 ("put the show Gravity Falls into have watched",{},{},{},{'Gravity Falls':H}),
 ("Add Coraline to my watched movies",{},{},{},{'Coraline':H}),
 ("Add Knives Out to my to watch list",{},{},{},{'Knives Out':W}),
 ("I want to watch The Batman",{},{},{},{'The Batman':W}),
 ("add Into the Spider-Verse to have watched",{},{},{},{'Into the Spider-Verse':H}),
 ("take Steven Universe off my watchlist",{},SU,{},{}),
 ("delete Steven Universe",{},SU,{},{}),
 ("mark off Steven Universe as seen",{},SU,{},{'Steven Universe':H}),
 ("What page am I on in Dune?",{'Dune':5},{},{'Dune':5},{}),
 ("is Steven Universe on my watchlist",{},SU,{},SU),
 ("I love the book Dune",{'Dune':5},{},{'Dune':5},{}),
 ("I watched the rain today",{},SU,{},SU),
 # A second round, written after the code was last changed and before it was first run on them.
 ("Save my spot in Dune at page 120",{'Dune':5},{},{'Dune':120},{}),
 ("yo I made it to page 200 of Dune",{'Dune':5},{},{'Dune':200},{}),
 ("I'm reading Hatchet right now and I am on page 22",{},{},{'Hatchet':22},{}),
 ("update Dune to page 130",{'Dune':5},{},{'Dune':130},{}),
 ("Put me on page 44 of Dune",{'Dune':5},{},{'Dune':44},{}),
 ("I want to add a book called Wonder, I'm at page 3",{},{},{'Wonder':3},{}),
 ("add Lord of the Flies as a book",{},{},{'Lord of the Flies':0},{}),
 ("start tracking the book Frankenstein",{},{},{'Frankenstein':0},{}),
 ("Dune, I'm on page 61 now",{'Dune':5},{},{'Dune':61},{}),
 ("for the alchemist I'm on page thirty five",{'The Alchemist':2},{},{'The Alchemist':35},{}),
 ("add the hunger games to books I'm reading, page 8",{},{},{'The Hunger Games':8},{}),
 ("delete the alchemist from my tracker",{'The Alchemist':2},{},{},{}),
 ("I finished page 90 of Dune",{'Dune':5},{},{'Dune':90},{}),
 ("Cyn, log Dune page 99.",{'Dune':5},{},{'Dune':99},{}),
 ("I've watched Steven Universe already",{},SU,{},{'Steven Universe':H}),
 ("Steven Universe is already watched",{},SU,{},{'Steven Universe':H}),
 ("could you move Steven Universe into the have watched category",{},SU,{},{'Steven Universe':H}),
 ("switch Steven Universe to have watched",{},SU,{},{'Steven Universe':H}),
 ("put Steven Universe with the shows I've watched",{},SU,{},{'Steven Universe':H}),
 ("I've seen Coraline, add it to my watched list",{},{},{},{'Coraline':H}),
 ("log Coraline as already watched",{},{},{},{'Coraline':H}),
 ("add The Owl House, Have Watched",{},{},{},{'The Owl House':H}),
 ("set Steven Universe to going to watch",{},SU,{},{'Steven Universe':G}),
 ("I'm going to watch Arcane next, add it to my going to watch list",{},{},{},{'Arcane':G}),
 ("add Arcane to my library",{},{},{},{'Arcane':W}),
 ("Add Spider-Man: Brand New Day to the already watched part of my library",{},{'Spider-Man: Brand New Day':W},{},{'Spider-Man: Brand New Day':H}),
 ("move Steven Universe back to to watch",{},{'Steven Universe':H},{},SU),
 ("erase Steven Universe from the watchlist please",{},SU,{},{}),
 ("do you think I should watch Steven Universe",{},SU,{},SU),
 ("how many pages are in Dune",{'Dune':5},{},{'Dune':5},{}),
 ("I read a book about frogs",{},{},{},{}),
 # A third round, again written before the code was run on it.
 ("record that I'm on page 15 of Ender's Game",{},{},{"Ender's Game":15},{}),
 ("Dune page 140 please",{'Dune':5},{},{'Dune':140},{}),
 ("I got up to page 61 in Hatchet today",{'Hatchet':22},{},{'Hatchet':61},{}),
 ("just finished page 18 of Hatchet",{'Hatchet':2},{},{'Hatchet':18},{}),
 ("Add the book The Outsiders to my tracker, I'm on page 27",{},{},{'The Outsiders':27},{}),
 ("can you save that I'm on page 5 out of 180 for Night",{},{},{'Night':5},{}),
 ("add fahrenheit 451 to my reading list",{},{},{'Fahrenheit 451':0},{}),
 ("new book, The Hobbit, page 1",{},{},{'The Hobbit':1},{}),
 ("Put Harry Potter and the Goblet of Fire in my books",{},{},{'Harry Potter and the Goblet of Fire':0},{}),
 ("take Hatchet out of my books",{'Hatchet':2},{},{},{}),
 ("I'm now on page 300 of the Hunger Games",{'The Hunger Games':8},{},{'The Hunger Games':300},{}),
 ("bump Dune up to page 150",{'Dune':5},{},{'Dune':150},{}),
 ("Add Interstellar to have watched",{},{},{},{'Interstellar':H}),
 ("throw Coco in my already seen list",{},{},{},{'Coco':H}),
 ("add Shrek to movies I've watched",{},{},{},{'Shrek':H}),
 ("I saw Steven Universe already, mark it as watched",{},SU,{},{'Steven Universe':H}),
 ("please put Steven Universe under already have watched",{},SU,{},{'Steven Universe':H}),
 ("put Steven Universe in have watched not to watch",{},SU,{},{'Steven Universe':H}),
 ("the movie Cars should go in have watched",{},{},{},{'Cars':H}),
 ("save Demon Slayer to the watchlist",{},{},{},{'Demon Slayer':W}),
 ("Add A Silent Voice to my list of anime to watch",{},{},{},{'A Silent Voice':W}),
 ("Mark Steven Universe watched",{},SU,{},{'Steven Universe':H}),
 ("move Steven Universe to the going to watch list",{},SU,{},{'Steven Universe':G}),
 ("remove Steven Universe",{},SU,{},{}),
 ("Spider-Man brand new day goes to have watched",{},{'Spider-Man: Brand New Day':W},{},{'Spider-Man: Brand New Day':H}),
 ("put How to Train Your Dragon in to watch",{},{},{},{'How to Train Your Dragon':W}),
 ("who wrote Dune",{'Dune':5},{},{'Dune':5},{}),
 ("my favorite movie is Shrek",{},{},{},{}),
 ("I finished my homework",{'Dune':5},SU,{'Dune':5},SU),
 ("what have I already watched",{},SU,{},SU),
 # A fourth round, the same way.
 ("I'm on page 66 in Dune now",{'Dune':5},{},{'Dune':66},{}),
 ("Put the alchemist at page 48",{'The Alchemist':20},{},{'The Alchemist':48},{}),
 ("I'm currently reading Holes and I'm on page 10",{},{},{'Holes':10},{}),
 ("add Dune Messiah to my books, page 2",{'Dune':5},{},{'Dune':5,'Dune Messiah':2},{}),
 ("I read to page 52 of Dune last night",{'Dune':5},{},{'Dune':52},{}),
 ("log my book, The Alchemist, page 70",{'The Alchemist':20},{},{'The Alchemist':70},{}),
 ("please remove The Alchemist from the book tracker",{'The Alchemist':20},{},{},{}),
 ("I want to add Wonder to my book list",{},{},{'Wonder':0},{}),
 ("my book is on page 12",{'Dune':5},{},{'Dune':12},{}),
 ("Page 31, The Alchemist",{'The Alchemist':20},{},{'The Alchemist':31},{}),
 ("Add Up to have watched",{},{},{},{'Up':H}),
 ("Steven Universe needs to go in the have watched list",{},SU,{},{'Steven Universe':H}),
 ("I finished Steven Universe",{},SU,{},{'Steven Universe':H}),
 ("add Attack on Titan to already watched",{},{},{},{'Attack on Titan':H}),
 ("put Inside Out into my have already watched list",{},{},{},{'Inside Out':H}),
 ("Can you put Hazbin Hotel in the to watch section for me?",{},{},{},{'Hazbin Hotel':W}),
 ("move Steven Universe from my to watch list to my already watched list",{},SU,{},{'Steven Universe':H}),
 ("log that I watched Steven Universe",{},SU,{},{'Steven Universe':H}),
 ("tell me about Steven Universe",{},SU,{},SU),
 ("I need a new book to read",{'Dune':5},{},{'Dune':5},{}),
]
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
failed=[]
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();page=browser.new_context(service_workers='block').new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    def say(text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false');return page.locator('.msg.ai').last.text_content()
    for mode in ('base','library'):
      for text,b0,s0,b1,s1 in CASES:
        page.evaluate("([b,s,m])=>{state.books=Object.entries(b).map(([title,page])=>({title,page,total:0}));state.watchlist=Object.entries(s).map(([title,stage])=>({title,stage}));initUI();setMode(m)}",[b0,s0,mode])
        reply=say(text);books,shows=page.evaluate("[Object.fromEntries(state.books.map(b=>[b.title,b.page])),Object.fromEntries(state.watchlist.map(w=>[w.title,w.stage]))]")
        if (books,shows)!=(b1,s1):failed.append(text);mode=='base' and print('FAIL',text,'|',books,shows,'|',reply[:60].replace(chr(10),' '))
    total=2*len(CASES);print(f'{total-len(failed)} of {total} right')
    reply=say('Go to library mode.');assert page.evaluate('state.mode')=='library' and 'open' in reply,reply
    # The two entries an earlier version saved are cleaned up when the page opens.
    page.evaluate("""()=>{state.books=[{title:"the book quotation, the alchemist quotation, to my list of read books and follow the fact that I'm on page 20",page:0,total:0},{title:'the alchemist to my book tracker I am on page 20',page:0,total:0}];saveState()}""")
    page.reload();assert page.evaluate('state.books')==[{'title':'The Alchemist','page':20,'total':0}],page.evaluate('state.books')
    assert not errors,errors
finally:server.shutdown()
if failed:raise SystemExit(f'FAILED {len(failed)}')
print('PASS: books and shows said in many ways land in the right list, stage and page; 0 page errors')
