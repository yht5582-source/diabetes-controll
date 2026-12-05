"use strict";
const {createTeamCareModel}=require("./model.cjs");
const assert=require("node:assert/strict");
const m=createTeamCareModel({
  caseCodes:["TEST01","TEST02"],
  members:[
    {id:"doctor-test",role:"doctor",label:"測試醫師",active:true},
    {id:"nutri-test",role:"dietitian",label:"測試營養師",active:true},
    {id:"edu-test",role:"educator",label:"測試衛教師",active:true},
    {id:"revoked-test",role:"educator",label:"撤銷測試",active:false}
  ],
  clock:()=>new Date("2026-01-01T00:00:00Z")
});
const entry=(assessment,comment="",expectedVersion=0)=>({expectedVersion,assessment,comment,plan:""});
assert.throws(()=>m.read(null,"TEST01"),{code:"forbidden"});
assert.throws(()=>m.read("revoked-test","TEST01"),{code:"forbidden"});
assert.throws(()=>m.save("revoked-test","TEST01",entry("Blocked")),{code:"forbidden"});
assert.throws(()=>m.read("doctor-test","NO_CASE"),{code:"not_found"});
m.save("doctor-test","TEST01",entry("醫師評估"));
m.save("nutri-test","TEST01",{...entry("營養評估"),author:"doctor-test",role:"doctor"});
m.save("edu-test","TEST01",entry("","留言不列入已填評估"));
assert.deepEqual(m.read("doctor-test","TEST01").progress,{doctor:true,dietitian:true,educator:false});
const visible=m.read("edu-test","TEST01").notes;
assert.equal(visible.length,3);
assert.equal(visible[1].author,"nutri-test");
assert.equal(visible[1].role,"dietitian");
assert.equal(visible[0].savedAt,"2026-01-01T00:00:00.000Z");
m.save("edu-test","TEST01",entry("衛教評估","保留留言",1));
assert.deepEqual(m.read("doctor-test","TEST01").progress,{doctor:true,dietitian:true,educator:true});
assert.throws(()=>m.save("doctor-test","TEST01",entry("舊頁面送出的修改")),{code:"conflict"});
assert.equal(m.read("doctor-test","TEST01").own.assessment,"醫師評估");
assert.equal(m.read("edu-test","TEST02").notes.length,0);
console.log("PASS: three roles, attribution, visibility, progress, isolation, revocation and stale-write checks (synthetic only)");
