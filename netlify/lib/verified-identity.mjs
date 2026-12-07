// Netlify's SDK can return token claims without full account metadata.
// Ask the same Identity service to authenticate the token and verify the user.
// Never authorize based on decoded, unverified JWT fields or cookie contents.
const identityUserUrl='https://diabetes-controll-team.netlify.app/.netlify/identity/user';
export async function fullVerifiedIdentity(req,sdkUser,fetchUser=fetch){
 if(!sdkUser?.id)return {status:401};
 if(sdkUser.confirmedAt)return {user:sdkUser};
 const cookies=(req.headers.get('cookie')||'').split(';').map(s=>s.trim());
 const raw=cookies.find(s=>s.startsWith('nf_jwt='))?.slice(7);
 if(!raw)return {status:503};
 try{
  const jwt=decodeURIComponent(raw);
  if(jwt.length>8192||!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt))return {status:401};
  const res=await fetchUser(identityUserUrl,{headers:{Authorization:'Bearer '+jwt},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)});
  if(res.status===401||res.status===403)return {status:401};
  if(!res.ok)return {status:503};
  const full=await res.json();
  if(full.id!==sdkUser.id)return {status:401};
  if(typeof full.confirmed_at!=='string'||!full.confirmed_at)return {status:403};
  const metadata=full.user_metadata??{};
  return {user:{id:full.id,confirmedAt:full.confirmed_at,
    roles:full.app_metadata?.roles,
    name:metadata.full_name??metadata.name}};
 }catch{return {status:503};}
}
