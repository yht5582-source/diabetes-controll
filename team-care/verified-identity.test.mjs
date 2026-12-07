import assert from 'node:assert/strict';
import {fullVerifiedIdentity as verify} from '../netlify/lib/verified-identity.mjs';
const req=new Request('https://diabetes-controll-team.netlify.app/api/team',{headers:{cookie:'nf_jwt=fake.synthetic.token'}});
const pending={id:'sample',roles:['admin']}, confirmed={id:'sample',confirmed_at:'2026-12-07T01:00:00Z',app_metadata:{roles:['doctor']}};
const mock=(payload,status=200)=>(url,opts)=>{
 assert.equal(url,'https://diabetes-controll-team.netlify.app/.netlify/identity/user');
 assert.equal(opts.headers.Authorization,'Bearer fake.synthetic.token'); assert.equal(opts.redirect,'error');
 return Response.json(payload,{status});
};
assert.deepEqual(await verify(req,null,()=>{throw Error('no remote request for anonymous');}),{status:401});
assert.deepEqual((await verify(req,pending,mock(confirmed))).user.roles,['doctor']);
assert.deepEqual(await verify(req,pending,mock({...confirmed,id:'other'})),{status:401});
assert.deepEqual(await verify(req,pending,mock({...confirmed,confirmed_at:null})),{status:403});
assert.deepEqual(await verify(req,pending,mock({},401)),{status:401});
assert.deepEqual(await verify(req,pending,mock({},500)),{status:503});
assert.deepEqual(await verify(new Request(req.url),pending,()=>{throw Error('missing cookie');}),{status:503});
console.log('PASS: no access without validated confirmed Identity; trusted provider roles only');
