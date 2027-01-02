/* What she needs to understand speech: sound to a picture of sound (mel), word pieces to text,
   when he has stopped talking, and tidying what was heard. Pure functions, tested outside the browser. */
(function(root) {
  const RATE=16000,SIZE=400,HOP=160,MELS=80,FRAMES=3000,LONGEST_S=29;

  /* Whisper's own recipe: 30 seconds at a time, quiet filled in after the end. */
  let tables=null;
  function prepare() {
    if (tables) return tables;
    const bins=SIZE/2+1,cos=new Float32Array(SIZE),sin=new Float32Array(SIZE),hann=new Float32Array(SIZE);
    for (let i=0;i<SIZE;i++) { cos[i]=Math.cos(2*Math.PI*i/SIZE);sin[i]=Math.sin(2*Math.PI*i/SIZE);hann[i]=0.5-0.5*cos[i]; }
    const toMel=hz => hz < 1000 ? hz*3/200 : 15+Math.log(hz/1000)*27/Math.log(6.4),toHz=mel => mel < 15 ? mel*200/3 : 1000*Math.exp((mel-15)*Math.log(6.4)/27);
    const edges=Array.from({length:MELS+2},(_,i) => toHz(toMel(RATE/2)*i/(MELS+1))),filters=[];
    for (let m=0;m<MELS;m++) {
      const [a,b,c]=edges.slice(m,m+3),row=[];
      for (let k=0;k<bins;k++) { const hz=k*RATE/SIZE,v=Math.min((hz-a)/(b-a),(c-hz)/(c-b));if (v > 0) row.push([k,v*2/(c-a)]); }
      filters.push(row);
    }
    return tables={bins,cos,sin,hann,filters};
  }
  function mel(samples) {
    const {bins,cos,sin,hann,filters}=prepare(),out=new Float32Array(MELS*FRAMES).fill(-10),power=new Float32Array(bins),half=SIZE/2;
    const end=Math.min(FRAMES,Math.ceil((samples.length+half)/HOP)),at=i => samples[i < 0 ? -i : i] || 0;
    for (let f=0;f<end;f++) {
      const from=f*HOP-half;
      for (let k=0;k<bins;k++) {
        let re=0,im=0;
        for (let i=0,turn=0;i<SIZE;i++) { const v=at(from+i)*hann[i];re+=v*cos[turn];im-=v*sin[turn];turn+=k;if (turn >= SIZE) turn-=SIZE; }
        power[k]=re*re+im*im;
      }
      for (let m=0;m<MELS;m++) { let sum=0;for (const [k,v] of filters[m]) sum+=power[k]*v;out[m*FRAMES+f]=Math.log10(Math.max(sum,1e-10)); }
    }
    let top=-Infinity;for (const v of out) if (v > top) top=v;
    for (let i=0;i<out.length;i++) out[i]=(Math.max(out[i],top-8)+4)/4;
    return out;
  }
  /* Any microphone speed to 16,000 a second. Averages, so high sounds do not fold into false ones. */
  function resample(samples,from) {
    if (from === RATE) return samples;
    const step=from/RATE,out=new Float32Array(Math.floor(samples.length/step));
    for (let i=0;i<out.length;i++) {
      const a=Math.floor(i*step),b=Math.max(a+1,Math.min(samples.length,Math.floor((i+1)*step)));
      let sum=0;for (let j=a;j<b;j++) sum+=samples[j];out[i]=sum/(b-a);
    }
    return out;
  }
  /* Whisper writes bytes as printable letters; this turns word pieces back into text. */
  function reader(vocab) {
    const pieces=[];for (const [piece,id] of Object.entries(vocab)) pieces[id]=piece;
    const back=new Map();let extra=0;
    for (let b=0;b<256;b++) back.set((b >= 33 && b <= 126) || (b >= 161 && b <= 172) || b >= 174 ? b : 256+extra++,b);
    return ids => new TextDecoder().decode(Uint8Array.from(ids.flatMap(id => [...(pieces[id] || '')].map(ch => back.get(ch.charCodeAt(0)) ?? 63)))).trim();
  }

  /* Is he talking? Compares each bit of sound with how loud the room is when nobody talks. */
  function spotter() {
    let floor=0.01,run=0;
    return samples => {
      let sum=0;for (const v of samples) sum+=v*v;
      const loud=Math.sqrt(sum/samples.length);
      floor=loud < floor ? floor*0.7+loud*0.3 : Math.min(loud,floor*1.008);
      run=loud > Math.max(0.004,floor*2.5) ? run+1 : 0;
      return run > 1; // one click or knock is not speech
    };
  }
  const plain=word => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu,'');
  /* Phones may hand over the same words twice, or everything so far again with each new bit.
     Only the new words are added. */
  function joinHeard(parts) {
    let said=[];
    for (const part of parts) {
      const words=part.trim().split(/\s+/).filter(Boolean),same=(a,b) => plain(a) === plain(b);
      if (said.every((word,i) => words[i] !== undefined && same(word,words[i]))) { said=words;continue; }
      let over=Math.min(said.length,words.length);
      while (over > 0 && !words.slice(0,over).every((word,i) => same(word,said[said.length-over+i]))) over--;
      // One shared word can be real ("for two" + "two cats"), so that is kept.
      said.push(...words.slice(over > 1 ? over : 0));
    }
    return said.join(' ');
  }
  /* Words people trip over. Names and titles are never in here: "New York New York" stays. */
  const SMALL=new Set("a an the to for my your i i'm is it it's in on and of that this can you could do does did me we he she they what what's when where who how why add set put make tell show remind with at from if was are have".split(' '));
  const STARTS=new Set("i i'm can could do did what what's when where who how add set put make tell show remind is".split(' '));
  const tripped=words => words.every(word => SMALL.has(word)) || STARTS.has(words[0]) && words.length > 1;
  function dropRepeats(words) {
    for (let at=0;at<words.length;at++) for (let size=Math.min(5,Math.floor((words.length-at)/2));size>0;size--) {
      const first=words.slice(at,at+size).map(plain);
      if (first.every(Boolean) && tripped(first) && first.every((word,i) => word === plain(words[at+size+i]))) {
        const capital=/^\p{Lu}/u.test(words[at]);
        words.splice(at,size);
        if (capital) words[at]=words[at][0].toUpperCase()+words[at].slice(1);
        at--;break;
      }
    }
    return words;
  }
  const TOO_BEFORE=/\b(list|watch ?list|tasks|me|you|him|her|us|them|it|that)(,?) (?:two|2|to)(?=[.!?]*$|[.!?] )/gi;
  const HANDS_OVER=/\b(?:give|tell|show|get|buy|bring|order|need|pick|grab|save|leave|send|owe|hand|make|are)\b/i;
  const TOO_MUCH=/\b(?:two|2) (?=(?:much|many)\b|(?:late|early|loud|quiet|fast|slow|hard|easy|big|small|long|short|hot|cold|bad|far|tired|dark|bright|expensive)\b(?:[.!?,]|$| (?:for|to)\b))/gi;
  /* What he meant to say: no "um", no tripped-over repeats, and "too" when it cannot be the number. */
  function tidy(text) {
    let said=text.replace(/(^|[\s,])(?:um+|uh+|uhm+|erm+)\b[,.]?(?=\s|$)/gi,'$1').replace(/\b([a-z]{1,2})-(?:\1-)*(?=\1[a-z])/gi,'');
    said=dropRepeats(said.split(/\s+/).filter(Boolean)).join(' ').replace(/,(?= ?,|$)/g,'');
    said=said.replace(TOO_BEFORE,(whole,word,comma,at,all) => /^(?:me|you|him|her|us|them|it|that)$/i.test(word) && (HANDS_OVER.test(all.slice(0,at)) || / to$|^it,? 2$/i.test(whole)) ? whole : `${word}${comma} too`);
    said=said.replace(TOO_MUCH,(whole,at,all) => /\b(?:want|need|get|buy|order|add|like|have|for) $/i.test(all.slice(0,at)) ? whole : 'too ');
    said=said.replace(/\b(hey|hi|hello|okay|ok|thanks|thank you|good girl|good morning|good night)(,?) (?:sin|syn|sen|cin)\b/gi,'$1$2 Cyn');
    return /^\p{Lu}/u.test(text) ? said.charAt(0).toUpperCase()+said.slice(1) : said;
  }
  root.CynHearing={RATE,MELS,FRAMES,LONGEST_S,mel,resample,reader,spotter,joinHeard,tidy};
  if (typeof module !== 'undefined' && module.exports) module.exports=root.CynHearing;
})(globalThis);
