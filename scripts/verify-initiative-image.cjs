const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),week='2026-11-30_2026-12-04',base='775652f';
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const before=f=>cp.execFileSync('git',['-c','safe.directory='+root.replaceAll('\\','/'),'show',base+':'+f],{cwd:root,encoding:'utf8',maxBuffer:10000000}).replace(/\r\n/g,'\n');
const meta=JSON.parse(read(week+'/data/initiative-image-2026-12-06.json')),bytes=fs.readFileSync(path.join(root,week,'data',meta.asset));
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),meta.sha256);assert.equal(bytes.readUInt32BE(16),meta.width);assert.equal(bytes.readUInt32BE(20),meta.height);
const html=read(week+'/index.html'),old=before(week+'/index.html');
const section=(s,id)=>s.match(new RegExp('<section[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</section>'))?.[0];
const current=section(html,'initiative-review');assert(current.includes('assets/initiative-leader-core-2026-12-03.png'));assert(current.includes('本人'));assert(current.includes('事后复盘示意'));
assert.deepEqual(html.match(/<svg\b[\s\S]*?<\/svg>/g),old.match(/<svg\b[\s\S]*?<\/svg>/g));assert.equal((html.match(/<circle\b/g)||[]).length,16);
for(const match of old.matchAll(/<section[^>]*id="([^"]+)"[^>]*>[\s\S]*?<\/section>/g)){if(match[1]!=='initiative-review')assert.equal(section(html,match[1]),match[0],match[1]);}
for(const f of ['data/input.json','data/summary.json','data/reflection-intake-2026-12-03.json','data/kelai-case-2026-12-06.svg'])assert.equal(read(week+'/'+f),before(week+'/'+f),f);
for(const f of ['index.html','weekly-trading-review/index.html','weekly-trading-review/overview-data.json'])assert.equal(read(f),before(f),f);
console.log('PASS: original PNG hash/dimensions, image in initiative section, other sections and all account/trade/lesson data unchanged.');
