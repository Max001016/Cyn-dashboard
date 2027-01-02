"""A stand-in for the AI engine, so the browser tests download nothing."""
# A small test machine has less free space than the biggest AI needs; nothing is really downloaded.
ROOMY="navigator.storage.estimate=async()=>({quota:1e11,usage:0});"
ENGINE="""
export class LoggerWithoutDebug {}
const list=() => JSON.parse(localStorage.getItem('fake_models')||'[]');
const save=v => localStorage.setItem('fake_models',JSON.stringify(v));
export class Wllama {
  setCompat(){}
  async exit(){}
  async loadModel(_,options){ window.lastLoad=options; (window.loads=window.loads||[]).push(options.n_threads);if (localStorage.noCores && options.n_threads>1) throw new Error('no shared memory'); await new Promise(r=>setTimeout(r,window.slowLoad||0));if (window.failLoad) throw new Error('not enough memory'); }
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
  async createChatCompletion({messages,...options}) {
    window.lastAsk=options;
    window.lastMessages=messages;
    const chunks=window.fakeReply||['**Hello**',' from',' the model'];
    return (async function*(){ for (const c of chunks) { await new Promise(r => setTimeout(r,window.generateDelay||20));yield {choices:[{delta:{content:c}}]}; } })();
  }
}"""
