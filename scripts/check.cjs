const {execFileSync}=require('node:child_process');
const {readdirSync,readFileSync,existsSync}=require('node:fs');
for (const file of [...readdirSync('js').filter(x=>x.endsWith('.js')).map(x=>'js/'+x),'sw.js']) execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
const html=readFileSync('index.html','utf8');
for (const [,path] of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) if (!existsSync(path)) throw Error(`Missing asset: ${path}`);
if (/<script>/.test(html)||/<style>/.test(html)) throw Error('Keep executable scripts and styles in their own files');
console.log('PASS: JavaScript syntax and static entrypoint asset checks');
