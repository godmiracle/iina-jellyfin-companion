import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
test('built plugin removes marker before media open and loads selected-source subtitle via Jellyfin',async()=>{
 const pair='b'.repeat(32), token='fake-session-token', base='https://jf.example:233';
 const raw='https://115.example/video.mkv?a=%2F&sig=123';
 const marked=raw+'#iina_jf=v1.'+pair+'.abc.source.4';
 let stream=marked, handlers={}, hook, loaded=[], downloads=[], requested=[], reports=[], osd=[], logs=[];
 const config=JSON.stringify({serverBase:base,apiKey:token,pair});
 const iina={
  core:{status:{idle:true,position:42,url:marked},subtitle:{loadTrack:x=>loaded.push(x)},osd:x=>osd.push(x)},
  event:{on:(name,fn)=>{handlers[name]=fn}},
  file:{}, utils:{resolvePath:x=>x}, preferences:{get:k=>k==='bridge_config'?config:'test-device',set(){},sync(){}},
  mpv:{addHook:(name,priority,fn)=>hook=fn,getString:()=>stream,set:(k,v)=>{if(k==='stream-open-filename')stream=v},command(){}},
  playlist:{}, console:{log:x=>logs.push(x)},
  http:{get:async url=>{
   requested.push(url);
   return {statusCode:200,data:url.includes('/Users/Me')?{Id:'user'}:{PlaySessionId:'play',MediaSources:[
    {Id:'other',MediaStreams:[{Index:6,Type:'Subtitle',Codec:'srt',IsExternal:true}]},
    {Id:'source',MediaStreams:[{Index:4,Type:'Subtitle',Codec:'ass',IsExternal:true}]}
   ]}};
  },post:async(url,opts)=>{reports.push([url,opts]); return {statusCode:204}},download:async(url,p)=>downloads.push([url,p])}
 };
 const bundle=await readFile(new URL('../dist/index.js',import.meta.url),'utf8');
 vm.runInNewContext(bundle,{iina,setTimeout:()=>0,setInterval:()=>1,clearInterval:()=>{}});
 let next=0; await hook(()=>next++);
 assert.equal(next,1);
 assert.equal(stream,raw);
 handlers['iina.file-loaded'](marked);
 for(let i=0;i<12;i++) await new Promise(r=>setImmediate(r));
 assert.ok(requested.some(url=>url.includes('MediaSourceId=source')));
 assert.equal(downloads.length,1);
 assert.match(downloads[0][0],/\/Videos\/abc\/source\/Subtitles\/4\/Stream\.ass/);
 assert.ok(downloads[0][0].startsWith(base+'/'));
 assert.equal(loaded.length,1);
 assert.ok(reports.some(([url,data])=>url.includes('/Sessions/Playing') && data.data.MediaSourceId==='source'));
 assert.ok(osd.some(s=>s.includes('1/1 subtitles')));
 assert.ok(logs.every(s=>!s.includes(token)));
});
