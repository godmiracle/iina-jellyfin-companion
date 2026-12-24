import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBridgeConfig, parseBridgeUrl, hasBridgeMarker } from '../src/lib/bridge.js';

const pair='a'.repeat(32);
const apiKey='test-token-12345';
const config=JSON.stringify({serverBase:'https://jf.example:233/base',apiKey,pair});
const original='https://115.example/file.mkv?signature=a%2Fb&x=1';
const marker='iina_jf=v1.'+pair+'.movie01.source01.3';

test('pairs direct STRM URL with configured Jellyfin account without a token in it',()=>{
  const marked=original+'#'+marker;
  assert.equal(marked.split('#')[0],original);
  assert.ok(!marked.includes(apiKey));
  assert.deepEqual(parseBridgeUrl(marked, config),{
    serverBase:'https://jf.example:233/base',apiKey,itemId:'movie01',
    mediaSourceId:'source01',subtitleIndex:3,bridge:true
  });
});
test('handles IINA percent encoded hash, and pre-existing fragment',()=>{
  assert.ok(parseBridgeUrl(original+'%23'+marker,config));
  assert.ok(parseBridgeUrl(original+'#t=12&'+marker,config));
});
test('ignores unmarked, wrong pairing, missing config, non-HTTP and malformed URLs',()=>{
  assert.equal(parseBridgeUrl(original,config),null);
  assert.equal(parseBridgeUrl(original+'#'+marker, ''),null);
  assert.equal(parseBridgeUrl(original+'#'+marker,config.replace(pair,'b'.repeat(32))),null);
  assert.equal(parseBridgeUrl('file:///tmp/video#'+marker,config),null);
  assert.equal(parseBridgeUrl(original+'#'+marker.replace('movie01','../foo'),config),null);
  assert.ok(hasBridgeMarker(original+'#'+marker));
});
test('validates configured URL without userinfo, query, or high risk schemes',()=>{
  assert.ok(parseBridgeConfig(config));
  assert.ok(parseBridgeConfig(config.replace('https://jf.example:233/base','http://[::1]:8096')));
  for (const bad of ['file:///tmp','https://a@jf.example','https://jf.example/?x=1','https://jf.example#x']) {
    assert.equal(parseBridgeConfig(config.replace('https://jf.example:233/base',bad)),null);
  }
});

test('strip marker before opening exact signed URL including existing fragment',async()=>{
 const {stripBridgeUrl}=await import('../src/lib/bridge.js');
 assert.equal(stripBridgeUrl(original+'#'+marker),original);
 assert.equal(stripBridgeUrl(original+'#t=5&'+marker),original+'#t=5');
 assert.equal(stripBridgeUrl(original+'&'+marker),original+'&'+marker);
 assert.equal(stripBridgeUrl(original),original);
});
