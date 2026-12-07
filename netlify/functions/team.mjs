import { getUser } from '@netlify/identity';
import { fullVerifiedIdentity } from '../lib/verified-identity.mjs';
import { getDatabase } from '@netlify/database';
export const config={path:'/api/team'};
const fail=(status,error)=>output({error},status);
const output=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export default async function handler(req){
 try{
  const url=new URL(req.url), origin=req.headers.get('origin');
  if(req.method!=='GET'&&req.method!=='POST')return fail(405,'不支援的操作');
  if((origin&&origin!==url.origin)||(req.method==='POST'&&origin!==url.origin))return fail(403,'請在共照頁操作');
  const identity=await fullVerifiedIdentity(req,await getUser());
  if(identity.status===401)return fail(401,'請以已受邀帳號重新登入');
  if(identity.status===403)return fail(403,'請先完成受邀信箱驗證');
  if(!identity.user)return fail(503,'暫時無法核對信箱驗證狀態。請稍後重新登入，不必重設密碼。');
  const user=identity.user;
  const allowedRoles={doctor:'醫師',dietitian:'營養師',educator:'衛教師'};
  const assigned=(Array.isArray(user.roles)?[...new Set(user.roles)]:[]).filter(x=>Object.hasOwn(allowedRoles,x));
  if(assigned.length!==1)return fail(403,'此帳號尚未取得明確的試用職類');
  const [trialRole]=assigned;
  const label=(typeof user.name==='string'?user.name.trim().slice(0,80):'')||allowedRoles[trialRole];
  const db=getDatabase(), code=url.searchParams.get('code');
  const conn=await db.pool.connect();
  try{
   await conn.query('BEGIN');
   await conn.query('INSERT INTO team_trial_member(id,label,role) VALUES($1,$2,$3) ON CONFLICT (id) DO NOTHING',[user.id,label,trialRole]);
   const member=(await conn.query('SELECT id,label,role FROM team_trial_member WHERE id=$1 AND active AND role=$2 FOR SHARE',[user.id,trialRole])).rows[0];
   if(!member){await conn.query('ROLLBACK');return fail(403,'此帳號尚未取得試用權限');}
   if(req.method==='GET'&&!code){
    const cases=(await conn.query('SELECT code FROM team_trial_case ORDER BY code')).rows.map(x=>x.code);
    await conn.query('COMMIT');return output({member:{label:member.label,role:member.role},cases});
   }
   if(!/^TEST[0-9]{2}$/.test(code||'')){await conn.query('ROLLBACK');return fail(404,'找不到測試個案');}
   if(req.method==='POST'){
    if(!/application\/json/i.test(req.headers.get('content-type')||'')){await conn.query('ROLLBACK');return fail(415,'需要 JSON 資料');}
    const text=await req.text(); if(text.length>15000){await conn.query('ROLLBACK');return fail(413,'資料太長');}
    let body;try{body=JSON.parse(text);}catch{await conn.query('ROLLBACK');return fail(400,'資料格式錯誤');}
    const fields=['assessment','comment','plan'];
    if(!body||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||body.expectedVersion>=2147483647||
       fields.some(k=>typeof body[k]!=='string'||body[k].length>2000)||!fields.some(k=>body[k].trim())){
      await conn.query('ROLLBACK');return fail(400,'請填寫評估、評論或計畫，每欄最多 2,000 字');
    }
    const has=(await conn.query('SELECT 1 FROM team_trial_case WHERE code=$1 FOR UPDATE',[code])).rowCount;
    if(!has){await conn.query('ROLLBACK');return fail(404,'找不到測試個案');}
    const last=(await conn.query('SELECT version FROM team_trial_note WHERE code=$1 AND author=$2 ORDER BY version DESC LIMIT 1',[code,member.id])).rows[0]?.version??0;
    if(last!==body.expectedVersion){await conn.query('ROLLBACK');return fail(409,'另一處已更新；已保留您目前的文字，請先備份再重新載入');}
    await conn.query('INSERT INTO team_trial_note(code,author,version,author_label,role,assessment,comment,plan) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[code,member.id,last+1,member.label,member.role,...fields.map(k=>body[k])]);
   }else if(!(await conn.query('SELECT 1 FROM team_trial_case WHERE code=$1',[code])).rowCount){await conn.query('ROLLBACK');return fail(404,'找不到測試個案');}
   const entries=(await conn.query('SELECT DISTINCT ON(author) author, version, author_label,role,assessment,comment,plan,saved_at FROM team_trial_note WHERE code=$1 ORDER BY author,version DESC',[code])).rows;
   const mine=entries.find(n=>n.author===member.id)??null;
   const notes=entries.map(({author,...rest})=>({...rest,mine:author===member.id})).sort((a,b)=>new Date(b.saved_at)-new Date(a.saved_at));
   await conn.query('COMMIT');
   return output({notes,mine:mine?{version:mine.version,assessment:mine.assessment,comment:mine.comment,plan:mine.plan}:null});
  }catch(error){try{await conn.query('ROLLBACK');}catch{}throw error;}finally{conn.release();}
 }catch{return fail(503,'登入或資料服務尚未就緒，請稍後再試');}
}
