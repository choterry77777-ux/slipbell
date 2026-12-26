// Only fixed public read calls. No transaction creation, signing, wallet extension, storage or telemetry.
export const NETWORKS = Object.freeze({
  base: {
    id:8453, interval:15000, audit:90000, maxLag:24n,
    urls:['https://base-rpc.publicnode.com','https://mainnet.base.org'],
    tokens:['0x833589fcd6edb6e08f4c7c32d4f71b54bda02913']
  },
  ethereum: {
    id:1, interval:30000, audit:300000, maxLag:6n,
    urls:['https://ethereum-rpc.publicnode.com','https://rpc.nodeflare.app/eth/public'],
    tokens:['0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48','0xdac17f958d2ee523a2206206994597c13d831ec7']
  }
});
const allowed=new Set(Object.values(NETWORKS).flatMap(n=>n.urls));
function ensure(ok,why='badData'){if(!ok)throw new Error(why)}
const uint=x=>{ensure(typeof x==='string'&&/^0x[0-9a-f]{64}$/i.test(x));return BigInt(x)};
const quantity=x=>{ensure(typeof x==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/i.test(x));return BigInt(x)};
const abs=x=>x<0n?-x:x;
export function validAddress(x){
  return typeof x==='string'&&/^0x[a-fA-F0-9]{40}$/.test(x)&&BigInt(x)!==0n;
}
async function safeJSON(response){
  ensure(response.ok,'offline');
  const limit=24576;
  ensure(Number(response.headers.get('content-length')||0)<=limit);
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, s='';
  try{
    for(;;){
      const {done,value}=await reader.read();if(done) break;
      size+=value.length;ensure(size<=limit);
      s+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(s+decoder.decode());
  }finally{await reader.cancel().catch(()=>{});}
}
function same(a,b){
 return a?.length===b?.length&&a.every((x,i)=>x===b[i]);
}
function pairSame(a,b){
 return same(a.latest,b.latest)&&same(a.final,b.final);
}
const cooldown=new Map();
async function send(url,calls){
  const now=Date.now();
  ensure(allowed.has(url)&&calls.length<=7&&calls.every(([k])=>['eth_chainId','eth_blockNumber','eth_call'].includes(k)));
  ensure((cooldown.get(url)||0)<=now,'limited');
  const controller=new AbortController(),t=setTimeout(()=>controller.abort(),8000);
  const slow=()=>{cooldown.set(url,Date.now()+900000);throw new Error('limited')};
  try{
    const resp=await fetch(url,{
      method:'POST',mode:'cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      headers:{'Content-Type':'application/json'},signal:controller.signal,
      body:JSON.stringify(calls.map(([method,params],i)=>({id:i+1,jsonrpc:'2.0',method,params})))
    });
    if(resp.status===429)slow();
    const data=await safeJSON(resp);
    if((Array.isArray(data)?data:[data]).some(x=>[-32005,-32001].includes(x?.error?.code)))slow();
    ensure(Array.isArray(data)&&data.length===calls.length);
    const ordered=new Map();
    for(const row of data){
      ensure(row?.jsonrpc==='2.0'&&!('error' in row)&&Number.isInteger(row.id)&&row.id>=1&&row.id<=calls.length&&!ordered.has(row.id));
      ordered.set(row.id,row.result);
    }
    return calls.map((_,i)=>ordered.get(i+1));
  }finally{clearTimeout(t)}
}
async function readOne(net,address,url){
  ensure(validAddress(address));
  const arg='0x70a08231'+address.slice(2).toLowerCase().padStart(64,'0');
  const calls=[['eth_chainId',[]],['eth_blockNumber',[]]];
  for(const tag of ['latest','finalized'])for(const to of net.tokens)calls.push(['eth_call',[{to,data:arg},tag]]);
  const [chain,block,...nums]=await send(url,calls),height=quantity(block);
  ensure(quantity(chain)===BigInt(net.id)&&height>0n);
  const amounts=nums.map(uint);
  return {latest:amounts.slice(0,net.tokens.length),final:amounts.slice(net.tokens.length),height,time:Date.now()};
}
// Check again with the second reader on first view, a balance change and periodic review.
// A stale, missing or conflicting second result never certifies a new balance.
export function watcher(network,address,selected=0){
  const config=NETWORKS[network];ensure(config&&validAddress(address)&&Number.isInteger(selected)&&config.tokens[selected]);
  const net={...config,tokens:[config.tokens[selected]]};
  let agreed=null,previous=null,lastTry=0,lastFail='',flatSince=0;
  return async function poll(force=false){
    let a;
    try{a=await readOne(net,address,net.urls[0]);}
    catch(e){return {state:e.message==='limited'?'limited':'offline',agreed,live:null}}
    if(!previous||previous.height!==a.height)flatSince=a.time;
    const stale=!!previous&&(a.height<previous.height||a.time-flatSince>Math.max(90000,net.interval*4));
    const change=!previous||!pairSame(a,previous);
    previous=a;
    if(stale)return {state:'stale',agreed,live:null};
    const due=force||change||!!lastFail||!agreed||a.time-agreed.checked>=net.audit||!pairSame(agreed,a);
    if(due&&(force||a.time-lastTry>=net.interval-600||change)){
      lastTry=a.time;
      try{
        const b=await readOne(net,address,net.urls[1]);
        if(abs(a.height-b.height)>net.maxLag||!pairSame(a,b)){
          lastFail='conflict';return {state:lastFail,agreed,live:a};
        }
        agreed={...a,checked:b.time};lastFail='';
      }catch(e){lastFail=e.message==='limited'?'limited':'single';return {state:lastFail,agreed,live:a}}
    }
    if(lastFail||!agreed||!pairSame(agreed,a)||a.time-agreed.checked>net.audit+net.interval)return {state:lastFail||'single',agreed,live:a};
    return {state:'ok',agreed,live:a};
  }
}
export function decimal(n){
 ensure(typeof n==='bigint');
 const raw=abs(n),part=(raw%1000000n).toString().padStart(6,'0').replace(/0+$/,'');
 return (n<0n?'-':'')+(raw/1000000n).toLocaleString('ko-KR')+'.'+part.padEnd(2,'0');
}
export function target(raw){
  const value=raw.trim();
  if(!value)return null;
  if(!/^(?:0|[1-9][0-9]{0,19})(?:\.[0-9]{1,6})?$/.test(value))return false;
  const [integer,fraction='']=value.split('.');
  const qty=BigInt(integer)*1000000n+BigInt(fraction.padEnd(6,'0'));
  return qty===0n?false:qty;
}
export function baseline(session,current,final){
  ensure(typeof current==='bigint'&&typeof final==='bigint'&&current>=0n&&final>=0n);
  const first=session.initial;
  if(first===null&&current!==final)return {step:'unsettled',delta:null,percent:0};
  if(first===null)session.initial=current;
  const delta=final-session.initial;
  const goal=session.goal;
  const percent=goal===null||delta<=0n?0:Number(delta>=goal?10000n:delta*10000n/goal);
  const step=current!==final?'pending':goal!==null&&delta>=goal?'reached':delta!==0n?'changed':'watching';
  return {step,delta,percent};
}
