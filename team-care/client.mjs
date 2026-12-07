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
function showPasswordSetup(kind){
 $('emailLabel').hidden=$('email').hidden=true;$('email').required=false;
 $('loginTitle').textContent=kind==='invite'?'接受測試邀請並設定密碼':'重設密碼';
 $('authSubmit').textContent='設定密碼';
 $('password').autocomplete='new-password';
 $('passwordHelp').hidden=false;
}
function showLoginForm(email){
 $('emailLabel').hidden=$('email').hidden=false;$('email').required=true;
 $('email').value=email||'';$('loginTitle').textContent='受邀成員登入';
 $('authSubmit').textContent='登入';$('password').autocomplete='current-password';
 $('passwordHelp').hidden=true;
}
$('authForm').onsubmit=async e=>{
 e.preventDefault();$('authSubmit').disabled=true;
 const pass=$('password').value;$('password').value='';
 const mode=invite?'invite':recovery?'recovery':'login';
 try{
  if(mode==='invite'||mode==='recovery'){
   const user=mode==='invite'?await acceptInvite(invite,pass):await recoverPassword(recovery,pass);
   invite=recovery=null;
   showLoginForm(user.email);
   try{await login(user.email,pass);}
   catch{
    say('authStatus','新密碼已設定，請用同一組新密碼登入。',true);
    return;
   }
  }else await login($('email').value,pass);
  await open();
 }catch(e){
  const message=String(e?.message??'').toLowerCase();
  const passwordRule=/password.{0,65}(minimum|at least|too short|too weak|characters|length)|(minimum|too short|too weak).{0,65}password/.test(message);
  const rejectedLink=/invalid.{0,24}token|token.{0,24}(expired|invalid)|expired.{0,24}token/.test(message);
  const failure=mode==='login'?'登入失敗，請確認使用受邀的院內信箱與本網站密碼。':
   passwordRule?'這組新密碼未符合登入服務的要求。請改用瀏覽器建議的強密碼，或使用至少 12 個字元後再試。':
   rejectedLink?'這個設定連結已失效或已使用。請使用最新一封信，若仍失敗請聯絡管理員。':
   '未能設定新密碼，無法確認原因。請聯絡管理員，不要提供密碼或信件連結。';
  say('authStatus',failure,true);
 }
 finally{$('authSubmit').disabled=false;}
};
try{
 // Keep recovery unredeemed until the user actually submits a new password.
 // SDK 2.0.1's handleAuthCallback redeems recovery immediately and returns user, not a token.
 const params=new URLSearchParams(location.hash.slice(1));
 const recoveryToken=params.get('recovery_token');
 if(recoveryToken && !params.has('access_token') && !params.has('confirmation_token')){
  recovery=recoveryToken;
  history.replaceState(history.state,'',location.pathname+location.search);
  showPasswordSetup('recovery');
 }else{
  const state=await handleAuthCallback();
  if(state?.type==='invite'&&state.token){invite=state.token;showPasswordSetup('invite');}
  else await open();
 }
}catch{say('authStatus','未能讀取登入狀態，請使用最新的邀請或重設信。',true);}
