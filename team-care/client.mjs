import {login,logout,handleAuthCallback,acceptInvite,recoverPassword} from '@netlify/identity';
const $=id=>document.getElementById(id);
const roles={doctor:'醫師',dietitian:'營養師',educator:'衛教師'};
const fields=['assessment','comment','plan'];
let code='',version=0,number=0,saved=0,timer,pending,blocked=false, invite=null,recovery=null, generation=0, loading=false;
const dirty=()=>number!==saved;
function say(id,t,err=false){$(id).textContent=t;$(id).classList.toggle('error',err);}
const node=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
async function api(c='',body){
 const res=await fetch('/api/team'+(c?'?code='+encodeURIComponent(c):''),{cache:'no-store',credentials:'same-origin',
  ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 if(res.redirected)throw Error('無法確認連線');
 const result=await res.json();
 if(!res.ok)throw Object.assign(Error(result.error||'未能完成操作'),{status:res.status});
 return result;
}
function show(d){
 const parts=d.notes.map(n=>{
  const el=node('article','');
  let stamp=new Intl.DateTimeFormat('zh-TW',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Taipei'}).format(new Date(n.saved_at));
  el.append(node('h3',roles[n.role]+'｜'+n.author_label+(n.mine?'（我）':'')),node('small',stamp+' 台灣時間'));
  for(const [k,l] of Object.entries({assessment:'評估',comment:'評論',plan:'追蹤'})){
   if(n[k]){const line=node('p',l+'：'+n[k]);line.className='note';el.append(line);}
  }
  return el;
 });
 $('notes').replaceChildren(...(parts.length?parts:[node('p','尚無已儲存的團隊紀錄。')]));
 $('progress').replaceChildren(...Object.entries(roles).map(([k,l])=>node('li',l+'：'+(d.notes.some(n=>n.role===k&&n.assessment.trim())?'已填評估':'待填評估'))));
}
async function load(c){
 if(loading)return;
 if(dirty()&&!await save()){$('case').value=code;return;}
 const g=++generation;loading=true;
 for(const k of [...fields,'case','refresh','logout'])$(k).disabled=true;
 try{
  const d=await api(c);if(g!==generation)return;
  code=c;version=d.mine?.version??0;number=saved=0;blocked=false;
  $('case').value=code;
  $('sample').textContent=code+'｜此為虛構個案。';
  for(const k of fields)$(k).value=d.mine?.[k]??'';
  $('save').disabled=true;show(d);say('saveStatus',d.mine?'已載入您儲存的內容。':'尚未填寫；輸入後會自動儲存。');
 }catch(e){$('case').value=code;say('saveStatus',e.message,true);}
 finally{loading=false;for(const k of [...fields,'case','refresh','logout'])$(k).disabled=false;}
}
async function save(){
 clearTimeout(timer);
 if(pending){await pending;return !dirty()||(!blocked&&await save());}
 if(!dirty())return true;
 if(blocked||!code||loading)return false;
 const seq=number, body=Object.fromEntries(fields.map(k=>[k,$(k).value]));
 if(!Object.values(body).some(x=>x.trim())){say('saveStatus','請先填寫內容；不會以空白覆蓋舊紀錄。',true);return false;}
 pending=(async()=>{
  try{
   const result=await api(code,{expectedVersion:version,...body});version=result.mine.version;saved=seq;show(result);
   $('save').disabled=!dirty();say('saveStatus',dirty()?'尚有未儲存的修改…':'已儲存於伺服器');
  }catch(e){blocked=true;say('saveStatus',e.message+'。目前文字未清除。',true);}
 })();
 await pending;pending=null;
 return !dirty()||(!blocked&&await save());
}
for(const k of fields)$(k).oninput=()=>{
 number++;$('save').disabled=false;clearTimeout(timer);
 if(!blocked){say('saveStatus','尚有未儲存的修改…');timer=setTimeout(save,650);}
};
$('save').onclick=()=>{blocked=false;void save();};
$('case').onchange=()=>void load($('case').value);
$('refresh').onclick=()=>void load(code);
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
$('logout').onclick=async()=>{try{if(await save()){await logout();location.replace('/');}}catch{say('saveStatus','未能登出，請稍後重試。',true);}};
async function open(){
 try{
  const d=await api();$('who').textContent=roles[d.member.role]+'｜'+d.member.label;
  $('case').replaceChildren(...d.cases.map(k=>new Option(k,k)));
  if(!d.cases.length)throw Error('沒有可用的測試個案');
  $('workspace').hidden=false;$('login').hidden=true; say('authStatus','');
  await load(d.cases[0]);
 }catch(e){say('authStatus',e.message,e.status!==401);}
}
$('authForm').onsubmit=async e=>{
 e.preventDefault();$('authSubmit').disabled=true;
 const pass=$('password').value;$('password').value='';
 try{
  if(invite){await acceptInvite(invite,pass);invite=null;}
  else if(recovery){await recoverPassword(recovery,pass);recovery=null;}
  else await login($('email').value,pass);
  await open();
 }catch{say('authStatus','未能登入或設定密碼，請核對邀請及帳號。',true);}
 finally{$('authSubmit').disabled=false;}
};
try{
 const state=await handleAuthCallback();
 if(state?.type==='invite'||state?.type==='recovery'){
  if(state.type==='invite')invite=state.token;else recovery=state.token;
  $('emailLabel').hidden=$('email').hidden=true;$('email').required=false;
  $('loginTitle').textContent=invite?'接受測試邀請並設定密碼':'重設密碼';
  $('authSubmit').textContent='設定密碼';
  $('password').autocomplete='new-password';
 }else await open();
}catch{say('authStatus','未能讀取登入狀態，請使用有效的邀請或重新登入。',true);}
