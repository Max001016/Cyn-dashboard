/* Turns her lines into the sounds her voice AI reads. The word list (vendor/voice/words.txt) covers
   about 124,000 English words; names it does not know are built from parts, or sounded out. */
(function(root) {
  const VOCAB={"$":0,";":1,":":2,",":3,".":4,"!":5,"?":6,"—":9,"…":10,"\"":11,"(":12,")":13,"“":14,"”":15," ":16,"̃":17,"ʣ":18,"ʥ":19,"ʦ":20,"ʨ":21,"ᵝ":22,"ꭧ":23,"A":24,"I":25,"O":31,"Q":33,"S":35,"T":36,"W":39,"Y":41,"ᵊ":42,"a":43,"b":44,"c":45,"d":46,"e":47,"f":48,"h":50,"i":51,"j":52,"k":53,"l":54,"m":55,"n":56,"o":57,"p":58,"q":59,"r":60,"s":61,"t":62,"u":63,"v":64,"w":65,"x":66,"y":67,"z":68,"ɑ":69,"ɐ":70,"ɒ":71,"æ":72,"β":75,"ɔ":76,"ɕ":77,"ç":78,"ɖ":80,"ð":81,"ʤ":82,"ə":83,"ɚ":85,"ɛ":86,"ɜ":87,"ɟ":90,"ɡ":92,"ɥ":99,"ɨ":101,"ɪ":102,"ʝ":103,"ɯ":110,"ɰ":111,"ŋ":112,"ɳ":113,"ɲ":114,"ɴ":115,"ø":116,"ɸ":118,"θ":119,"œ":120,"ɹ":123,"ɾ":125,"ɻ":126,"ʁ":128,"ɽ":129,"ʂ":130,"ʃ":131,"ʈ":132,"ʧ":133,"ʊ":135,"ʋ":136,"ʌ":138,"ɣ":139,"ɤ":140,"χ":142,"ʎ":143,"ʒ":147,"ʔ":148,"ˈ":156,"ˌ":157,"ː":158,"ʰ":162,"ʲ":164,"↓":169,"→":171,"↗":172,"↘":173,"ᵻ":177};
  /* Words the list gets wrong for how she uses them, or does not have. */
  const OWN={cyn:'sˈɪn',and:'ænd',i:'I',hmm:'hˈʌm',shh:'ʃ',yotei:'jˈOtA',live:'lˈɪv',lives:'lˈɪvz',read:'ɹˈid',use:'jˈuz',ai:'ˌAˈI',ok:'ˌOkˈA',usb:'jˌuˌɛsbˈi',vs:'vˈɜɹsəz',etc:'ɛtsˈɛtəɹə',mr:'mˈɪstəɹ',mrs:'mˈɪsɪz',dr:'dˈɑktəɹ'};
  const LETTERS={a:'ˈA',b:'bˈi',c:'sˈi',d:'dˈi',e:'ˈi',f:'ˈɛf',g:'ʤˈi',h:'ˈAʧ',i:'ˈI',j:'ʤˈA',k:'kˈA',l:'ˈɛl',m:'ˈɛm',n:'ˈɛn',o:'ˈO',p:'pˈi',q:'kjˈu',r:'ˈɑɹ',s:'ˈɛs',t:'tˈi',u:'jˈu',v:'vˈi',w:'dˈʌbᵊljˌu',x:'ˈɛks',y:'wˈI',z:'zˈi'};
  /* Small words are said lightly, or every one of them sounds important. */
  const LIGHT=new Set('a an the to of for and or but in on at by with from as is are was be been it its he she we you your my me his her our them they this that i will would can could do does not so if am has have had than'.split(' '));
  const ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS='  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const ORDINAL={one:'first',two:'second',three:'third',five:'fifth',eight:'eighth',nine:'ninth',twelve:'twelfth'};
  function whole(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n/10)]+(n%10 ? ' '+ONES[n%10] : '');
    if (n < 1000) return `${ONES[Math.floor(n/100)]} hundred${n%100 ? ' '+whole(n%100) : ''}`;
    for (const [size,name] of [[1e12,'trillion'],[1e9,'billion'],[1e6,'million'],[1e3,'thousand']]) if (n >= size) return `${whole(Math.floor(n/size))} ${name}${n%size ? ' '+whole(n%size) : ''}`;
    return '';
  }
  const digits=text => [...text].map(digit => ONES[Number(digit)]).join(' ');
  function number(text) {
    const [int,part]=text.replace(/,/g,'').split('.');
    if (int.length > 15) return digits(int);
    return (part !== undefined || int.length !== 4 || text.includes(',') || /^.0|^[03-9]/.test(int) ? whole(Number(int)) : year(Number(int)))+(part ? ' point '+digits(part) : '');
  }
  const year=n => n < 1100 || n > 2099 || n%1000 < 10 && n >= 2000 ? whole(n) : `${whole(Math.floor(n/100))} ${n%100 === 0 ? 'hundred' : n%100 < 10 ? 'oh '+ONES[n%100] : whole(n%100)}`;
  function ordinal(n) {
    const words=whole(n).split(' '),last=words.pop();
    return [...words,ORDINAL[last] || (last.endsWith('y') ? last.slice(0,-1)+'ieth' : last+'th')].join(' ');
  }
  /* Everything that is not a word becomes words: clock times, prices, sums, links. */
  function spoken(text) {
    return String(text || '').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d"*_#`~|<>\[\]{}]/g,' ')
      .replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/gi,(_,host) => host.replace(/\./g,' dot '))
      .replace(/\bp\.\s?(\d+)(?:\/(\d+))?/g,(_,page,total) => `page ${page}${total ? ` of ${total}` : ''}`).replace(/\b(\d{1,3})s\b/g,'$1 seconds')
      .replace(/\b(\d{1,2}):([0-5]\d)(?::[0-5]\d)?\b/g,(_,h,m) => `${whole(Number(h))} ${m === '00' ? '' : Number(m) < 10 ? 'oh '+ONES[Number(m)] : whole(Number(m))}`)
      .replace(/\b([ap])\.?m\b\.?/gi,(_,half) => `${half.toLowerCase() === 'a' ? 'ay' : 'pee'} em`)
      .replace(/\$\s?([\d,]*\d)\.(\d\d)\b/g,(_,d,c) => `${number(d)} dollars and ${whole(Number(c))} cents`).replace(/\$\s?([\d,]*\d(?:\.\d+)?)/g,(_,d) => `${number(d)} dollars`)
      .replace(/\b(\d{1,4})(?:st|nd|rd|th)\b/gi,(_,n) => ordinal(Number(n)))
      .replace(/(^|[^\w.)])-(?=\d)/g,'$1 minus ').replace(/([\d)])\s*[-−]\s*(?=[\d(])/g,'$1 minus ')
      .replace(/\d[\d,]*(?:\.\d+)?/g,n => ` ${number(n.replace(/,+$/,''))}${/,$/.test(n) ? ',' : ' '}`)
      .replace(/%/g,' percent ').replace(/°\s?[FC]?\b/g,' degrees ').replace(/&/g,' and ').replace(/\s\+\s/g,' plus ').replace(/\s=\s/g,' equals ').replace(/[×✕]|(?<=\s)x(?=\s)/g,' times ').replace(/[÷]|(?<=[a-z] )\/(?= [a-z])/g,' divided by ').replace(/\//g,' ')
      .replace(/…|\.{2,}/g,'.').replace(/\s*[—–]\s*|\s+-\s+/g,', ').replace(/-/g,' ').replace(/[•\n]+/g,'. ');
  }
  /* Sounding out a name: longest letter group first. Plain, but never silent. */
  const SOUNDS={tch:'ʧ',sch:'sk',igh:'I',eigh:'A',ough:'O',augh:'ɔ',ch:'ʧ',sh:'ʃ',th:'θ',ph:'f',wh:'w',ck:'k',ng:'ŋ',qu:'kw',ee:'i',ea:'i',oo:'u',ou:'W',ow:'W',oa:'O',ai:'A',ay:'A',ei:'A',ey:'i',ie:'i',oi:'Y',oy:'Y',au:'ɔ',aw:'ɔ',er:'əɹ',ar:'ɑɹ',or:'ɔɹ',ir:'ɜɹ',ur:'ɜɹ',a:'æ',b:'b',c:'k',d:'d',e:'ɛ',f:'f',g:'ɡ',h:'h',i:'ɪ',j:'ʤ',k:'k',l:'l',m:'m',n:'n',o:'ɑ',p:'p',q:'k',r:'ɹ',s:'s',t:'t',u:'ʌ',v:'v',w:'w',x:'ks',y:'i',z:'z'};
  const VOWEL=/[AIOQWYaiuæɑɔəɛɜɪʊʌᵊ]/;
  function soundOut(word) {
    const clean=word.replace(/(.)\1+/g,'$1');let out='';
    for (let i=0;i<clean.length;) {
      let size=Math.min(4,clean.length-i);while (size > 1 && !SOUNDS[clean.slice(i,i+size)]) size--;
      const part=clean.slice(i,i+size),end=i+size === clean.length;
      if (end && part === 'e' && VOWEL.test(out)) { /* silent at the end */ }
      else if (part === 'c' && /[eiy]/.test(clean[i+1] || '')) out+='s';
      else if (end && 'aio'.includes(part)) out+={a:'ə',i:'i',o:'O'}[part];
      else out+=SOUNDS[part] || '';
      i+=size;
    }
    const first=out.search(VOWEL);
    return first < 0 ? out : `${out.slice(0,first)}ˈ${out.slice(first)}`;
  }
  const plural=base => base+(/[szʃʒʧʤ]$/.test(base) ? 'ᵻz' : /[ptkfθ]$/.test(base) ? 's' : 'z');
  const past=base => base+(/[td]$/.test(base) ? 'ᵻd' : /[pkfsʃʧθ]$/.test(base) ? 't' : 'd');
  function known(word,list) {
    const at=w => OWN[w] || list.get(w);
    if (at(word)) return at(word);
    let base;
    if (/'?s$/.test(word) && word.length > 2 && (base=at(word.replace(/'?s$/,'')) || word.endsWith('es') && at(word.slice(0,-2)))) return plural(base);
    if (word.endsWith('ed') && (base=at(word.slice(0,-2)) || at(word.slice(0,-1)))) return past(base);
    if (word.endsWith('ing') && (base=at(word.slice(0,-3)) || at(word.slice(0,-3)+'e'))) return base+'ɪŋ';
    // "watchlist" is "watch" and "list": the most even split wins.
    for (let i=Math.ceil(word.length/2),step=0;step < word.length-5;step++) {
      const cut=i+(step%2 ? -1 : 1)*Math.ceil(step/2),left=word.slice(0,cut),right=word.slice(cut);
      if (left.length > 2 && right.length > 2 && at(left) && at(right)) return at(left)+at(right).replace('ˈ','ˌ');
    }
    return '';
  }
  function sounds(text,list) {
    const parts=spoken(text).match(/[A-Za-z\u00c0-\u024f']+|[.,!?;:()]/g) || [];
    let out='';
    parts.forEach((part,i) => {
      if (/^[.,!?;:()]$/.test(part)) { if (out && !/[.,!?;:(]$/.test(out)) out+=part.replace(/[()]/,','); return; }
      const word=part.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/^'+|'+$/g,'');
      if (!word) return;
      let said;
      if (word === 'the') said=/^[aeiou]/i.test(parts[i+1] || '') ? 'ði' : 'ðə';
      else if (word === 'a') said='ə';
      else if (word.length === 1 && word !== 'i' || !OWN[word] && !list.get(word) && (/^[A-Z]{2,5}$/.test(part) || !/[aeiouy]/.test(word))) said=[...word].map(letter => LETTERS[letter] || '').join('');
      else said=known(word,list) || soundOut(word);
      if (LIGHT.has(word)) said=said.replace(/[ˈˌ]/g,'');
      out+=(out ? ' ' : '')+said;
    });
    return out.replace(/ +/g,' ').replace(/ ([.,!?;:])/g,'$1').trim();
  }
  const tokens=phonemes => [...phonemes].map(sign => VOCAB[sign]).filter(id => id !== undefined).slice(0,500);
  const parseWords=text => new Map(text.split('\n').map(line => { const at=line.indexOf(' ');return [line.slice(0,at),line.slice(at+1)]; }));
  /* One piece per sentence, so the first one is heard while the next is still being made. Very short
     ones travel together and very long ones are cut at a comma or a space. */
  function sentences(text) {
    const out=[];
    for (const line of String(text || '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s))) {
      let rest=line;
      while (rest.length > 220) { const room=rest.slice(0,220),cut=Math.max(room.lastIndexOf(', ')+1,0) || room.lastIndexOf(' ') || 220;out.push(rest.slice(0,cut));rest=rest.slice(cut).trim(); }
      if (out.length && out.at(-1).length < 14) out[out.length-1]+=' '+rest; else if (rest) out.push(rest);
    }
    return out;
  }
  const say={spoken,sounds,tokens,parseWords,sentences};
  root.CynSay=say;
  if (typeof module !== 'undefined' && module.exports) module.exports=say;
})(globalThis);
