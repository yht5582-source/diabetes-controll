const {readFileSync}=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const src=readFileSync('team-care/client.mjs','utf8').split('function showPasswordSetup(kind)')[1];
async function trial(hash,{callback=null,fail=null,failLogin=false}={}){
 const els={}, calls=[]; const id='dummy@example.invalid';
 const ctx={invite:null,recovery:null,URLSearchParams,location:{hash,pathname:'/',search:''},history:{replaceState(){calls.push('scrub');}},
  $:id=>els[id]??={},say:(...args)=>{els.authMessage=args[1];},open:async()=>{calls.push('open');},
  login:async(email,pass)=>{assert.equal(pass,'A-fictional-password');if(failLogin)throw Error('no'); calls.push('login '+email);},
  recoverPassword:async(token,pass)=>{assert.equal(token,'fictional');calls.push('recover');if(fail)throw Error(fail);return {email:id};},
  acceptInvite:async(token,pass)=>{assert.equal(token,'fictional');calls.push('invite');if(fail)throw Error(fail);return {email:id};},
  handleAuthCallback:async()=>{calls.push('callback');return callback;}
 };
 await vm.runInNewContext('(async()=>{function showPasswordSetup(kind)'+src+'})()',ctx);
 return {calls,els,submit:async()=>{ctx.$('password').value='A-fictional-password';await els.authForm.onsubmit({preventDefault(){}});}};
}
(async()=>{
 let x=await trial('#recovery_token=fictional'); assert.deepEqual(x.calls,['scrub']); assert.equal(x.els.loginTitle.textContent,'重設密碼'); await x.submit(); assert.deepEqual(x.calls,['scrub','recover','login dummy@example.invalid','open']);
 x=await trial('#invite_token=fictional',{callback:{type:'invite',token:'fictional'}}); assert.equal(x.els.loginTitle.textContent,'接受測試邀請並設定密碼');await x.submit();assert.deepEqual(x.calls,['callback','invite','login dummy@example.invalid','open']);
 x=await trial('#recovery_token=fictional',{fail:'invalid token'});await x.submit();assert.match(x.els.authMessage,/連結已失效/);assert.deepEqual(x.calls,['scrub','recover']);
 x=await trial('#invite_token=fictional',{callback:{type:'invite',token:'fictional'},fail:'Password must be at least 8 characters'});await x.submit();assert.match(x.els.authMessage,/密碼未符合/);
 x=await trial('#recovery_token=fictional',{failLogin:true});await x.submit();assert.match(x.els.authMessage,/新密碼已設定/);assert.equal(x.els.loginTitle.textContent,'受邀成員登入');
 x=await trial('');assert.deepEqual(x.calls,['callback','open']);
 console.log('PASS: recovery, invite, invalid link, weak password, login fallback, normal entry');
})().catch(e=>{console.error(e);process.exitCode=1;});
