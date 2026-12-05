// Domain prototype only. Keep this module behind an authenticated server adapter.
// The caller identity must come from a verified server-side session, never form input.
"use strict";

const roles = Object.freeze({doctor:"醫師",dietitian:"營養師",educator:"衛教師"});
const fields = Object.freeze(["assessment","comment","plan"]);
class TeamCareError extends Error {
  constructor(code,message) { super(message); this.code=code; }
}
function createTeamCareModel({ caseCodes, members, clock=()=>new Date() }) {
  const cases = new Set(caseCodes);
  const roster = new Map();
  const revisions = new Map();
  for (const m of members) {
    if (!m.id || roster.has(m.id) || !Object.hasOwn(roles,m.role) || !m.label) {
      throw new TeamCareError("membership","成員資料不完整或重複");
    }
    roster.set(m.id,{id:m.id,role:m.role,label:m.label,active:m.active===true});
  }
  function authorize(actor, caseCode) {
    const m=roster.get(actor);
    if (!m?.active) throw new TeamCareError("forbidden","此帳號無共照權限");
    if (!cases.has(caseCode)) throw new TeamCareError("not_found","找不到個案");
    return m;
  }
  function latest(caseCode) {
    return [...(revisions.get(caseCode)?.values()??[])].map(x=>x.at(-1));
  }
  function read(actor, caseCode) {
    authorize(actor,caseCode);
    const notes=latest(caseCode);
    const progress=Object.fromEntries(Object.keys(roles).map(role=>[
      role,notes.some(note=>note.role===role&&!!note.assessment.trim())
    ]));
    const own=notes.find(n=>n.author===actor)??null;
    return {caseCode,progress,notes,own};
  }
  function save(actor,caseCode,input) {
    const m=authorize(actor,caseCode);
    if (!input||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<0 ||
        fields.some(key=>typeof input[key]!=="string"||input[key].length>6000) ||
        !fields.some(key=>input[key].trim())) {
      throw new TeamCareError("invalid","請填寫有效的評估、評論或計畫");
    }
    const byAuthor=revisions.get(caseCode)??new Map();
    const history=byAuthor.get(actor)??[];
    const last=history.at(-1);
    const expected=last?.version??0;
    if (expected!==input.expectedVersion) {
      throw new TeamCareError("conflict","此紀錄已有更新；請保留目前文字並重新讀取");
    }
    const note=Object.freeze({
      author:m.id,authorLabel:m.label,role:m.role,version:expected+1,savedAt:clock().toISOString(),
      ...Object.fromEntries(fields.map(k=>[k,input[k]]))
    });
    byAuthor.set(actor,[...history,note]);
    revisions.set(caseCode,byAuthor);
    return note;
  }
  return Object.freeze({read,save});
}
if(typeof module!=="undefined")module.exports={createTeamCareModel,TeamCareError};
