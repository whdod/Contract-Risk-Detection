'use strict';
// Provider-neutral structured output validation. No inference, external calls, contract persistence or legal approval.
const policy=require('../docs/legal-analysis-policy-v0.2.json');
const LENSES=new Set(policy.lenses.map(x=>x.id));
const RISK_TYPES=new Set(['registration','deposit_return','security_rights','landlord_authority','loan_guarantee','repairs','restoration','fees','termination','penalty_damages','renewal','other_unfair']);
const invalid=code=>{throw Error(code)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=(x,max=400)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(x);
const enumOf=(v,allowed)=>allowed.includes(v);
const exactKeys=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const textList=(x,max=12)=>Array.isArray(x)&&x.length<=max&&x.every(v=>str(v));
const unique=x=>new Set(x).size===x.length;
function validateIssuePlan(contract,output){
 if(!exactKeys(contract,['syntheticConfirmed','clauses'])||contract.syntheticConfirmed!==true||!Array.isArray(contract.clauses)||!contract.clauses.length||contract.clauses.length>80)invalid('ISSUE_INPUT_NOT_ALLOWED');
 const clauses=new Map();let size=0;
 for(const c of contract.clauses){
  if(!exactKeys(c,['id','kind','text'])||!id(c.id)||clauses.has(c.id)||!enumOf(c.kind,['general','special','condition'])||!str(c.text,4000))invalid('ISSUE_INPUT_INVALID');
  size+=c.text.length;clauses.set(c.id,c);
 }
 if(size>30000)invalid('ISSUE_INPUT_TOO_LARGE');
 if(!exactKeys(output,['policyVersion','clauseCoverage','issues'])||output.policyVersion!==policy.version||!Array.isArray(output.issues)||output.issues.length>40||!Array.isArray(output.clauseCoverage)||output.clauseCoverage.length!==clauses.size)invalid('ISSUE_OUTPUT_INVALID');
 const issues=new Map();
 for(const issue of output.issues){
  if(!exactKeys(issue,['id','tracks','riskTypes','lenses','anchors','connection','question','obligationOrRight','contractCondition','statedConsequence','unknownFacts','referenceDifference','searchNeeded'])||!id(issue.id)||issues.has(issue.id))invalid('ISSUE_SCHEMA_INVALID');
  if(!Array.isArray(issue.tracks)||!issue.tracks.length||!unique(issue.tracks)||!issue.tracks.every(x=>enumOf(x,['A','B'])))invalid('ISSUE_TRACK_VALUES_INVALID');
  if(!Array.isArray(issue.riskTypes)||!unique(issue.riskTypes)||!issue.riskTypes.every(x=>RISK_TYPES.has(x)))invalid('ISSUE_RISK_TYPES_INVALID');
  if(issue.tracks.includes('A')&&!issue.riskTypes.length)invalid('ISSUE_TRACK_A_RISK_TYPE_REQUIRED');
  if(!Array.isArray(issue.lenses)||!issue.lenses.length||!unique(issue.lenses)||!issue.lenses.every(x=>LENSES.has(x)))invalid('ISSUE_LENS_INVALID');
  if(!Array.isArray(issue.anchors)||!issue.anchors.length||issue.anchors.length>8||!unique(issue.anchors.map(a=>a?.clauseId)))invalid('ISSUE_ANCHOR_INVALID');
  for(const a of issue.anchors){
   if(!exactKeys(a,['clauseId','quote'])||!clauses.has(a.clauseId)||!str(a.quote,4000)||!clauses.get(a.clauseId).text.includes(a.quote))invalid('ISSUE_QUOTE_MISMATCH');
  }
  if(issue.anchors.length>1?!str(issue.connection):issue.connection!==null)invalid('ISSUE_CONNECTION_INVALID');
  if(!str(issue.question)||!issue.question.trim().endsWith('?')||!str(issue.obligationOrRight)||!(issue.contractCondition===null||str(issue.contractCondition))||!(issue.statedConsequence===null||str(issue.statedConsequence))||!textList(issue.unknownFacts)||typeof issue.searchNeeded!=='boolean')invalid('ISSUE_QUESTION_INVALID');
  if(issue.tracks.includes('B')?!str(issue.referenceDifference):issue.referenceDifference!==null)invalid('ISSUE_NOVELTY_INVALID');
  issues.set(issue.id,issue);
 }
 const covered=new Set();
 for(const c of output.clauseCoverage){
  if(!exactKeys(c,['clauseId','status','reason','issueIds'])||!clauses.has(c.clauseId)||covered.has(c.clauseId)||!enumOf(c.status,['issue_found','no_issue_identified','insufficient_text'])||!str(c.reason)||!Array.isArray(c.issueIds)||!unique(c.issueIds))invalid('ISSUE_COVERAGE_INVALID');
  const expected=[...issues.values()].filter(i=>i.anchors.some(a=>a.clauseId===c.clauseId)).map(i=>i.id);
  if(expected.length!==c.issueIds.length||expected.some(i=>!c.issueIds.includes(i))||(c.status==='issue_found')!==(expected.length>0))invalid('ISSUE_COVERAGE_MISMATCH');
  covered.add(c.clauseId);
 }
 return {policyVersion:policy.version,clauseCoverage:output.clauseCoverage,issues:output.issues.map(i=>({...i,policyBasis:i.lenses.flatMap(l=>policy.lenses.find(x=>x.id===l).basis),status:'unverified_question'})),decisionAllowed:false,notice:'Structural validation only. Quoted anchors do not establish correct interpretation or legal applicability.'};
}
function validateSearchPlan(validated,plan,{maxQueries=4}={}){
 if(![4,6].includes(maxQueries))invalid('SEARCH_PLAN_INVALID');
 if(!obj(validated)||validated.decisionAllowed!==false||!Array.isArray(validated.issues)||!exactKeys(plan,['queries','deferred'])||!Array.isArray(plan.queries)||plan.queries.length>maxQueries||!Array.isArray(plan.deferred))invalid('SEARCH_PLAN_INVALID');
 const required=new Set(validated.issues.filter(i=>i.searchNeeded).map(i=>i.id)),covered=new Set(),seen=new Set();
 for(const q of plan.queries){
  if(!exactKeys(q,['issueIds','purpose','terms','question'])||!Array.isArray(q.issueIds)||!q.issueIds.length||!unique(q.issueIds)||q.issueIds.some(i=>!required.has(i))||!enumOf(q.purpose,['core','limitation','related'])||!Array.isArray(q.terms)||!q.terms.length||q.terms.length>6||!str(q.question)||!q.question.trim().endsWith('?'))invalid('SEARCH_QUERY_INVALID');
  // Restrictive lexical filter is NOT a PII detector. Future live calls require separate reviewed abstract terms.
  if(q.terms.some(t=>!str(t,40)||!(/^[가-힣 ]{2,40}$/u.test(t.trim()))||/주민등록번호|전화번호|계좌번호|상세주소/u.test(t)))invalid('SEARCH_TERM_INVALID');
  const k=q.terms.map(t=>t.trim()).join(' ');if(k.length>60||seen.has(k))invalid('SEARCH_QUERY_DUPLICATE_OR_LONG');seen.add(k);q.issueIds.forEach(i=>covered.add(i));
 }
 const deferred=new Set();
 for(const d of plan.deferred){if(!exactKeys(d,['issueId','reason'])||!required.has(d.issueId)||covered.has(d.issueId)||deferred.has(d.issueId)||!str(d.reason))invalid('SEARCH_DEFERRED_INVALID');deferred.add(d.issueId)}
 if([...required].some(i=>!covered.has(i)&&!deferred.has(i)))invalid('SEARCH_ISSUE_OMITTED');
 const limitationPending=[...covered].filter(i=>!plan.queries.some(q=>q.issueIds.includes(i)&&q.purpose==='limitation'));
 return {queries:plan.queries,deferred:plan.deferred,limitationPending,externalExecutionAllowed:false,decisionAllowed:false};
}
module.exports={validateIssuePlan,validateSearchPlan,policy};
