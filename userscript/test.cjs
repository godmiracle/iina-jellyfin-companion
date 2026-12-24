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


// Emby embeds the toolbar at the end of its native action group;
// Jellyfin keeps the original sibling insertion strategy.
const layout = vm.createContext({});
vm.runInContext(section('    function mountPlayerToolbar(', '    function init()'), layout);
const nativePlay = { id: 'play' };
const nativeMore = { id: 'more' };
const toolbar = { dataset: {} };
const anchor = {
  children: [nativePlay, nativeMore],
  get lastElementChild() { return this.children.at(-1); },
  append(child) {
    this.children = this.children.filter(item => item !== child);
    this.children.push(child);
    child.parentElement = this;
  },
  insertAdjacentElement(position, child) {
    assert.equal(position, 'afterend');
    this.nextElementSibling = child;
  }
};
layout.mountPlayerToolbar(anchor, toolbar, true);
assert.deepEqual(anchor.children, [nativePlay, nativeMore, toolbar]);
assert.equal(toolbar.dataset.platform, 'emby');
assert.equal(layout.toolbarPositionCurrent(anchor, toolbar, true), true);
anchor.append({ id: 'late-native-control' });
assert.equal(layout.toolbarPositionCurrent(anchor, toolbar, true), false);
layout.mountPlayerToolbar(anchor, toolbar, true);
assert.equal(anchor.lastElementChild, toolbar);
assert.equal(anchor.children.filter(x => x === toolbar).length, 1);
assert.equal(layout.toolbarPositionCurrent(anchor, toolbar, true), true);
const jellyfinToolbar = { dataset: {} };
layout.mountPlayerToolbar(anchor, jellyfinToolbar, false);
assert.equal(anchor.nextElementSibling, jellyfinToolbar);
assert.equal(jellyfinToolbar.dataset.platform, 'jellyfin');
assert.equal(layout.toolbarPositionCurrent(anchor, jellyfinToolbar, false), true);
assert.equal(layout.toolbarPositionCurrent(anchor, jellyfinToolbar, true), false);
assert.match(src, /\.mainDetailButtons:has\(> #ExternalPlayersBtns\[data-platform="emby"\]\)\s*\{flex-wrap:wrap!important\}/);
assert.match(src, /#ExternalPlayersBtns\[data-platform="emby"\][^}]*width:100%!important[^}]*justify-content:flex-start!important/);
console.log('Emby/Jellyfin toolbar placement tests passed');


// Emby PlaybackInfo may resolve a NAS .strm path to a signed HTTP URL.
// Exercise the actual selection and URL assembly without opening media.
(async () => {
 const origin = 'https://emby.example';
 const raw = 'https://115.example/302?id=a%2Fb&sign=KEEP%2B%2F#fragment';
 const local = {Id:'source',Path:'/media/movie.strm',Container:'strm'};
 let enabled = true, selected = '', itemSources = [local], returned = [{...local,Path:raw,Container:'mp4'}];
 let request, calls = 0, fail = false;
 const client = {
   _serverInfo:{UserId:'user'}, accessToken:()=> 'EMBY_TOKEN', _deviceId:'device',
   getItem:async()=>({Id:'movie',Type:'Movie',MediaSources:itemSources})
 };
 const emby = vm.createContext({
   URL, isEmby:true, CLIENTS:()=>[client], pageBase:origin+'/emby',
   routeKey:()=> 'movie', selectors:{selectSource:'select'},
   activeSelect:()=>selected?{value:selected}:null,
   localStorage:{getItem:()=>enabled?'1':'0'}, lsKeys:{strmDirect:'direct'},
   getSubPath:()=> '/source/Subtitles/1/Stream.srt', getIntent:async()=>({}),
   useRealFileName:false, fileNameReg:/.*[\\/]|(\?.*)?$/g,
   fetch:async (url,options)=>{
     calls++;request={url,options};
     return fail?{ok:false,status:404}:{ok:true,json:async()=>({MediaSources:returned,PlaySessionId:'session'})};
   }
 });
 vm.runInContext(section('    async function getItemInfo(', '    function safeURI('),emby);
 vm.runInContext(section('    async function getEmbyMediaInfo(', '    async function getIntent('),emby);
 assert.equal(emby.embyApiBase(origin+'/emby'),origin+'/emby');
 assert.equal(emby.embyApiBase(origin+'/prefix'),origin+'/prefix/emby');
 let media=await emby.getEmbyMediaInfo();
 assert.equal(media.routeMode,'direct');
 assert.equal(media.streamUrl,raw);
 assert.ok(!media.streamUrl.includes('EMBY_TOKEN'));
 assert.equal(request.url.href,origin+'/emby/Items/movie/PlaybackInfo?UserId=user');
 assert.equal(request.options.headers['X-Emby-Token'],'EMBY_TOKEN');
 assert.equal(request.options.redirect,'error');
 assert.equal(new URL(media.subUrl).origin,origin);
 assert.equal(new URL(media.subUrl).searchParams.get('api_key'),'EMBY_TOKEN');
 enabled=false;const before=calls;media=await emby.getEmbyMediaInfo();
 assert.equal(calls,before);assert.equal(media.routeMode,'server');
 assert.equal(new URL(media.streamUrl).pathname,'/emby/Videos/movie/stream');
 enabled=true; returned=[{...local,Path:raw,RequiredHttpHeaders:{Referer:'https://example.test'}}];
 media=await emby.getEmbyMediaInfo();assert.equal(media.routeMode,'server');
 assert.equal(new URL(media.streamUrl).searchParams.get('PlaySessionId'),'session');
 returned=[{...local,Path:origin+'/emby/Videos/movie/stream.mp4'}];
 media=await emby.getEmbyMediaInfo();assert.equal(media.routeMode,'server');
 returned=[{...local,Path:raw},{Id:'second',Path:'https://example.test/second.mp4',Container:'mp4'}];
 itemSources=[local,{Id:'second',Path:'/media/second.strm'}];selected='second';
 media=await emby.getEmbyMediaInfo();assert.equal(media.streamUrl,'https://example.test/second.mp4');
 selected='missing';await assert.rejects(()=>emby.getEmbyMediaInfo(),/当前选中的/);
 selected='';itemSources=[{...local,Path:raw}];returned=[local];
 media=await emby.getEmbyMediaInfo();assert.equal(media.streamUrl,raw);
 fail=true;media=await emby.getEmbyMediaInfo();assert.equal(media.streamUrl,raw);
 itemSources=[local];media=await emby.getEmbyMediaInfo();assert.equal(media.routeMode,'server');
 assert.equal(emby.originalHttpPath('https://example.test/movie.strm',origin),'');
 assert.equal(emby.originalHttpPath('https://user:pass@example.test/video',origin),'');
 assert.equal(emby.originalHttpPath('https://example.test/video\nother',origin),'');
 console.log('Emby STRM route tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
