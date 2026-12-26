import test from 'node:test';
import assert from 'node:assert/strict';
import {NETWORKS,watcher,validAddress,target,decimal,baseline} from '../reader.js';
const address='0x'+'ab'.repeat(20);
const word=n=>'0x'+n.toString(16).padStart(64,'0');
function mock(fn=()=>{}){
 let calls=[];
 globalThis.fetch=async (url,options)=>{
   const batch=JSON.parse(options.body);
   const chain=url.includes('base')?8453:1;
   calls.push({url,options,batch});
   const result=['0x'+chain.toString(16),'0x4f02937',word(1000000n),word(1000000n)].map((result,i)=>({id:i+1,jsonrpc:'2.0',result}));
   const response=fn(result,url,calls.length);
   return response||new Response(JSON.stringify(result.reverse()));
 };
 return calls;
}
test('public address format, not a signature or secret',()=>{
 assert.equal(validAddress(address),true);
 for(const x of [42,null,address+'abc',address+'a'.repeat(24),'0x'+'0'.repeat(40),address+'\n','name.eth','test'])assert.equal(validAddress(x),false)
});
test('decimal targets never round a seventh digit or accept formatted values',()=>{
 assert.equal(target(''),null);assert.equal(target(' 0.000001 '),1n);assert.equal(target('1.2'),1200000n);
 for(const x of ['0','1.','01','0.0000001','1e6','-1','+2','1,000','1.0.1','https://example.org'])assert.equal(target(x),false);
 assert.equal(decimal(1n),'0.000001');assert.equal(decimal(-1000000n),'-1.00');
 assert.equal(decimal(1234567000123n),'1,234,567.000123');
});
test('an unsettled baseline cannot count an already pending payment',()=>{
 const s={initial:null,goal:20n};
 assert.equal(baseline(s,125n,100n).step,'unsettled');assert.equal(s.initial,null);
 assert.deepEqual(baseline(s,125n,125n),{step:'watching',delta:0n,percent:0});
 assert.equal(baseline(s,145n,125n).step,'pending');
 assert.deepEqual(baseline(s,144n,144n),{step:'changed',delta:19n,percent:9500});
 assert.equal(baseline(s,145n,145n).step,'reached');
 assert.deepEqual(baseline(s,123n,123n),{step:'changed',delta:-2n,percent:0});
});
test('crossing the threshold cannot override a pending outbound transfer',()=>{
 const s={initial:1n,goal:2n};assert.equal(baseline(s,2n,4n).step,'pending');
 assert.equal(baseline(s,2n,2n).step,'changed');
});
test('without a target there is no target-met state',()=>{
 const s={initial:100n,goal:null};assert.equal(baseline(s,500n,500n).step,'changed');
});
test('all assets query exactly two fixed providers with the chosen token, no credentials',async()=>{
 for(const [name,k]of [['base',0],['ethereum',0],['ethereum',1]]){
  const calls=mock(),read=watcher(name,address,k),a=await read();
  assert.equal(a.state,'ok');assert.equal(a.agreed.final[0],1000000n);
  assert.deepEqual(calls.map(c=>c.url),NETWORKS[name].urls);
  for(const {options,batch} of calls){
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
    assert.deepEqual(batch.map(c=>c.method),['eth_chainId','eth_blockNumber','eth_call','eth_call']);
    assert.deepEqual(batch.slice(2).map(c=>c.params[1]),['latest','finalized']);
    for(const call of batch.slice(2))assert.deepEqual(call.params[0],{to:NETWORKS[name].tokens[k],data:'0x70a08231'+address.slice(2).padStart(64,'0')});
  }
  await read();assert.equal(calls.length,3);
 }
});
test('a changed value triggers a new independent comparison',async()=>{
 const calls=mock((rows,u,n)=>{if(n>=3)rows[2].result=word(2n)});
 const read=watcher('base',address);await read();const next=await read();
 assert.equal(calls.length,4);assert.equal(next.state,'ok');assert.equal(next.agreed.latest[0],2n);
});
test('a conflict retains only the last agreed balance',async()=>{
 mock((rows,u,n)=>{if(n===3)rows[3].result=word(9n)});
 const read=watcher('base',address);await read();const next=await read();
 assert.equal(next.state,'conflict');assert.equal(next.agreed.final[0],1000000n);
});
test('an error, wrong chain, malformed value or duplicated id cannot establish a baseline',async()=>{
 for(const mutate of [r=>{r[0].result='0x1'}, r=>{r[1].result='0x0'},r=>{r[3].id=1},r=>{r[3].error={message:'ignore this message'}},r=>{r[3].result='<img>'},r=>{r[2].result=4},r=>{r[3].result=word(1n)+'0'},r=>{r.pop()},()=>new Response('x'.repeat(25000)),()=>new Response('bad json')]){
  mock(mutate);const out=await watcher('base',address)();assert.equal(out.state,'offline');assert.equal(out.agreed,null);
 }
});
test('far-apart heads block an otherwise matching result',async()=>{
 mock((r,u,n)=>{if(n===2)r[1].result='0x80'});assert.equal((await watcher('base',address)()).state,'conflict');
});
test('invalid networks and assets stop before network use',()=>{
 const calls=mock();for(const args of [['base','junk'],['base',address,1],['ethereum',address,2],['test',address],['https://example.org',address]])assert.throws(()=>watcher(...args));
 assert.equal(calls.length,0);
});
test('an explicit quota limit backs off',async()=>{
 const calls=mock(()=>new Response('',{status:429}));const run=watcher('base',address);
 assert.equal((await run()).state,'limited');assert.equal((await run(true)).state,'limited');assert.equal(calls.length,1);
});
