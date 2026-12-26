import {NETWORKS,validAddress,watcher,decimal,target,baseline} from './reader.js';
const en=document.documentElement.lang==='en';
const t=(ko,eng)=>en?eng:ko;
const el=id=>document.getElementById(id);
const put=(id,text)=>{const n=el(id);if(n.textContent!==text)n.textContent=text};
const startCaption=text=>{el('start').querySelector('span').textContent=text};
const formatTime=stamp=>new Date(stamp).toLocaleTimeString(en?'en-GB':'ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const signed=n=>(n>0n?'+':'')+decimal(n);
const baseTitle=document.title;
const assets=[['base','Base','USDC',0],['ethereum','Ethereum','USDC',0],['ethereum','Ethereum','USDT',1]];
const assetIndex=()=>Number(document.querySelector('input[name=asset]:checked').value);
let run=null;
function selection(){
 const [net,name,token]=assets[assetIndex()];
 put('token',token);put('unit',token);put('netname',name);
 const other=net==='base'?'Base':'NodeFlare';
 put('disclose',t('공개 주소가 PublicNode와 '+other+'에 전달돼요. 금액은 이 탭에만 남아요.','Your public address goes to PublicNode and '+other+'. The target stays in this tab.'));
}
function state(text,type=''){
 el('status').className='state'+(type?' '+type:'');put('mode',text);
}
function error(message,id){
 put('error',message);el('error').hidden=!message;
 if(id)el(id).focus();
}
function zeroView(){
 for(const key of ['initial','latest','final','change'])put(key,'—');
 put('reached','');el('progress').value=0;
}
function stop(expired=false){
 if(run)clearTimeout(run.timer);
 run=null;document.title=baseTitle;
 el('inputs').disabled=false;el('goal').value='';el('addr').value='';
 el('demo').hidden=false;el('next').hidden=true;el('start').classList.remove('stop');
 el('changes').hidden=true;el('rows').replaceChildren();put('short','');error('');
 startCaption(t('조회 시작','Start watching'));selection();zeroView();
 state(expired?t('시간 만료','Ended'):t('시작 전','Idle'));
 put('explain',expired?t('한 시간 동안의 조회가 끝났어요. 입력값을 지웠어요.','The hour is up. The session has been cleared.'):t('조회가 시작되면 이곳에 결과가 표시돼요.','Start a watch to see results here.'));
 put('seen',t('아직 조회하지 않았어요','No checks yet'));
 put('rule',t('화면이 보일 때만 확인해요.','Only checks while this tab is visible.'));
}
function setup(demo){
 if(run)return;
 error('');
 let address=el('addr').value.trim(),goal=target(el('goal').value);
 if(!demo&&!validAddress(address)){
   el('addr').value='';return error(t('입력값을 지웠어요. 공개 주소 42자만 입력하세요.','Input cleared. Use a 42-character public address only.'),'addr');
 }
 if(!demo&&goal===false){el('goal').value='';return error(t('금액은 0보다 큰 수를 소수점 아래 6자리 이내로 입력하거나 비워 두세요.','Use a positive amount with up to six decimals, or leave it blank.'),'goal')}
 if(demo){
   document.querySelector('input[value="0"]').checked=true;
   selection();el('addr').value=t('가상 예시 · 실제 주소 없음','Sample · no actual address');
   el('goal').value='5.00';goal=5000000n;address='';
 }
 const [network,name,token,index]=assets[assetIndex()];
 const session={network,name,token,initial:null,goal,demo,step:0,read:demo?null:watcher(network,address,index),timer:null,started:Date.now(),previous:'',busy:false,last:0};
 run=session;
 el('inputs').disabled=true;el('demo').hidden=true;el('next').hidden=!demo;
 el('start').classList.add('stop');startCaption(demo?t('예시 종료','Exit demo'):t('중지하고 지우기','Stop and clear'));
 put('short',demo?t('가상 데이터','Simulated data'):address.slice(0,7)+'…'+address.slice(-5));
 if(demo){
   put('disclose',t('실제 거래·외부 조회 없이 이 탭에서만 보여주는 예시예요.','This is a local simulation. No network calls or payments.'));
   demoStep();
 }else{
   state(t('조회 중','Checking'));put('explain',t('두 곳의 수량이 같은지 확인하고 있어요.','Comparing two public sources.'));
   put('rule',t('공개 주소만 조회해요.','Reading only the public address.'));readLoop(session);
 }
 if(matchMedia('(max-width:785px)').matches)el('check-title').closest('section').scrollIntoView({block:'start',behavior:'instant'});
}
function remember(s,live,final){
 const marker=live+'/'+final;
 if(marker===s.previous)return;
 s.previous=marker;
 const line=document.createElement('li');
 for(const [tag,v] of [['time',s.demo?t('예시 ','Step ')+(s.step+1):formatTime(Date.now())],
   ['span',t('최신 ','Latest ')+decimal(live)],['b',t('확정 ','Final ')+decimal(final)+' '+s.token]]){
   const node=document.createElement(tag);node.textContent=v;line.append(node);
 }
 el('rows').prepend(line);el('changes').hidden=false;
 if(el('rows').childElementCount>20)el('rows').lastElementChild.remove();
}
const messages={
 unsettled:[t('기준 대기','Settling'),'pending',t('시작 전에 처리 중이던 거래가 있어요. 최신·확정 수량이 일치할 때 기준을 잡아요.','Latest and finalized balances differ. The baseline begins once they agree.')],
 watching:[t('조회 중','Watching'),'good',t('기준 잔액을 정했어요. 새 변화를 기다리고 있어요.','Baseline set. Watching for a change.')],
 pending:[t('확정 대기','Pending'),'pending',t('최신 수량이 확정 수량과 달라요. 아직 목표 달성으로 판정하지 않아요.','Latest and finalized balances differ. The watch will wait before marking the target reached.')],
 changed:[t('변화 감지','Changed'),'good',t('기준 잔액과 차이가 있어요. 여러 건의 합계일 수 있어요.','The net balance has changed. This may reflect several transfers.')],
 reached:[t('목표 도달','Target met'),'good',t('확정 잔액이 목표만큼 늘었어요. 어떤 송금인지는 거래별로 확인하세요.','The settled balance rose by at least your target. Check the individual payment separately.')]
};
function show(s,live,final,checked){
 const {step,delta,percent}=baseline(s,live,final);
 const [title,tone,explain]=messages[step];state(s.demo?t('예시 · ','Demo · ')+title:title,s.demo?'sim':tone);
 put('latest',decimal(live));put('final',decimal(final));
 put('initial',s.initial===null?'—':decimal(s.initial));
 put('change',delta===null?'—':signed(delta));el('progress').value=percent;
 put('reached',s.goal&&delta!==null?Math.floor(percent/100)+'%':'');
 put('explain',explain);
 if(s.demo){
   put('seen',t('가상 예시 · 실제 입금 아님','Simulated · no money moved'));
   put('rule',t('시작, 확정 대기, 목표 도달 순으로 볼 수 있어요.','Cycle through the baseline, pending and settled views.'));
 }else{
   const sec=NETWORKS[s.network].interval/1000;
   put('seen',t('조회 ','Checked ')+formatTime(Date.now())+t(' · 두 곳 대조 ',' · Compared ')+formatTime(checked));
   put('rule',t('약 '+sec+'초 간격 · 한 시간 뒤 자동 종료','About every '+sec+' seconds · ends after one hour'));
   document.title=step==='reached'?t('목표 도달 · ','Target met · ')+s.token+' · SlipBell':step==='pending'?t('확정 대기 · SlipBell','Pending · SlipBell'):step==='changed'?t('잔액 변동 · SlipBell','Balance change · SlipBell'):t('조회 중 · SlipBell','Watching · SlipBell');
 }
 remember(s,live,final);
}
function demoStep(){
 if(!run?.demo)return;
 const s=run,a=12000000n,b=17000000n;
 if(!s.step){s.previous='';el('rows').replaceChildren()}
 show(s,s.step?b:a,s.step===2?b:a);
 put('next',s.step===2?t('처음으로','Restart demo'):t('다음 단계','Next step'));
 s.step=(s.step+1)%3;
}
function unavailable(s,status){
 const why={
  limited:t('공개 조회 한도에 도달했어요. 잠시 후 다시 시도하세요.','A public source hit a usage limit. Try again later.'),
  single:t('두 번째 조회처에서 확인하지 못했어요.','The second source could not confirm the balance.'),
  conflict:t('두 곳의 결과가 달라서 판정을 보류했어요.','The sources disagree. The result is on hold.'),
  stale:t('블록 정보 갱신이 지연돼요.','A source stopped advancing.'),
  offline:t('현재 네트워크에서 조회할 수 없어요.','A public source is unavailable.'),
  paused:t('이 탭이 보이면 조회를 이어가요.','Resume by returning to this tab.')
 };
 state(status==='paused'?t('일시정지','Paused'):t('확인 보류','On hold'),'blocked');
 put('explain',why[status]||why.offline);
 put('latest','—');put('final','—');put('change','—');put('reached','');
 el('progress').value=0;put('seen',t('현재 수량 미확인','Current amounts unconfirmed'));
 put('rule',t('아래에 이전 기록이 있을 수 있어요.','Past observations may remain below.'));
 document.title=t('확인 보류 · SlipBell','On hold · SlipBell');
}
async function readLoop(s){
 if(run!==s||s.demo||s.busy)return;
 clearTimeout(s.timer);
 const now=Date.now(),remaining=s.started+3600000-now;
 if(remaining<=0||now<s.started){stop(true);return}
 if(document.hidden||!navigator.onLine){
   unavailable(s,document.hidden?'paused':'offline');
   s.timer=setTimeout(()=>{if(run===s)stop(true)},remaining);return;
 }
 const wait=NETWORKS[s.network].interval;
 if(s.last&&now-s.last<Math.min(6500,wait)){
   s.timer=setTimeout(()=>readLoop(s),Math.min(remaining,6700-(now-s.last)));return;
 }
 s.busy=true;s.last=now;
 let next=wait;
 try{
   const out=await s.read();
   if(run!==s)return;
   if(Date.now()-s.started>=3600000){stop(true);return}
   if(document.hidden)unavailable(s,'paused');
   else if(!navigator.onLine)unavailable(s,'offline');
   else if(out.state==='ok')show(s,out.live.latest[0],out.agreed.final[0],out.agreed.checked);
   else{
     unavailable(s,out.state);
     if(['limited','offline','stale'].includes(out.state))next=60000;
   }
 }catch{if(run===s)unavailable(s,'offline');next=60000}
 finally{
   s.busy=false;
   if(run===s)s.timer=setTimeout(()=>readLoop(s),Math.max(100,Math.min(s.started+3600000-Date.now(),next-(Date.now()-now))));
 }
}
function wake(){
 if(run&&!run.demo){
   if(document.hidden||!navigator.onLine)unavailable(run,document.hidden?'paused':'offline');
   readLoop(run);
 }
}
for(const radio of document.querySelectorAll('input[type=radio]'))radio.onchange=selection;
el('start').onclick=()=>run?stop():setup(false);
el('demo').onclick=()=>setup(true);
el('next').onclick=demoStep;
for(const key of ['addr','goal']){
 el(key).oninput=()=>error('');
 el(key).onkeydown=e=>{if(e.key==='Enter'&&!run&&!e.isComposing){e.preventDefault();setup(false)}};
}
document.addEventListener('visibilitychange',wake);
window.addEventListener('offline',wake);window.addEventListener('online',wake);
window.addEventListener('pagehide',()=>stop());
selection();
if(location.hash==='#demo')setup(true);
window.addEventListener('hashchange',()=>{if(location.hash==='#demo'&&!run)setup(true)});
