const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/embyLaunchPotplayer.user.js','utf8');
function section(start,end){return src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));}
const pair='a'.repeat(32), signed='https://115.example/stream?a=%2F&b=x';
let enabled=true, opened;
const media={streamUrl:signed,itemId:'movie',mediaSourceId:'source',subUrl:'https://jf.example/Videos/movie/source/Subtitles/4/Stream.ass?api_key=TEST_TOKEN'};
const ctx=vm.createContext({isEmby:false,lsKeys:{iinaBridgeEnabled:'enabled',iinaBridgePair:'pair'},localStorage:{getItem:k=>k==='pair'?pair:enabled?'1':'0'},getEmbyMediaInfo:async()=>media,window:{open:url=>opened=url}});
vm.runInContext(section('    function ensureIinaPair()', '    // Movist Pro macOS URL scheme.'),ctx);
(async()=>{
 await ctx.embyIINA();
 let target=new URL(opened).searchParams.get('url');
 assert.equal(target,signed+'#iina_jf=v1.'+pair+'.movie.source.4');
 assert.ok(!target.includes('TEST_TOKEN'));
 enabled=false;await ctx.embyIINA();
 assert.equal(new URL(opened).searchParams.get('url'),signed);
 assert.equal(ctx.iinaBridgeUrl({...media,streamUrl:signed+'#t=5'},pair),signed+'#t=5&iina_jf=v1.'+pair+'.movie.source.4');
 assert.throws(()=>ctx.iinaBridgeUrl({...media,itemId:'../x'},pair));
 console.log('Userscript bridge tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
