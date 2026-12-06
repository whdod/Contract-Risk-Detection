'use strict';
// Structural checks only; no legal conclusions, model calls, raw document persistence or approval.
const policy=require('../docs/precedent-evaluation-policy-v0.3.json');
const str=(x,n=600)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const arr=x=>Array.isArray(x);
const unique=x=>new Set(x).size===x.length;
const fail=x=>{throw Error(x)};
const keys=(x,k)=>x&&typeof x==='object'&&!arr(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const check=(x,a)=>a.includes(x);
const quoteOk=(c,q)=>keys(q,['section','text'])&&check(q.section,['body','summary','issues'])&&str(q.text,2000)&&typeof c.document?.[q.section]==='string'&&c.document[q.section].includes(q.text);
const id=(i,c)=>JSON.stringify([i,c]);
function evaluatePrecedents({issuePlan,retrieval,assessments,reviewChecks=[]}){
 if(issuePlan?.decisionAllowed!==false||retrieval?.decisionAllowed!==false||!arr(issuePlan.issues)||!arr(retrieval.cases)||!arr(retrieval.coverage)||!arr(retrieval.traces)||!arr(assessments)||!arr(reviewChecks))fail('EVALUATION_INPUT_INVALID');
 const issues=new Map(issuePlan.issues.map(x=>[x.id,x]));
 const candidates=new Map();
 for(const c of retrieval.cases.filter(x=>x.status==='retrieved')){
  if(!c.document||!str(c.document.body,2000000)||!arr(c.issueIds))fail('EVALUATION_DOCUMENT_INVALID');
  for(const i of c.issueIds){if(!issues.has(i))fail('EVALUATION_ISSUE_UNKNOWN');candidates.set(id(i,c.id),c)}
 }
 const checks=new Map();
 // reviewChecks is a separately verified server-side record, NOT model output or HTTP request data.
 // This version does not implement the verifier that creates it.
 for(const r of reviewChecks){
  if(!keys(r,['issueId','caseId','authority','currency','timing','sources'])||!candidates.has(id(r.issueId,r.caseId))||checks.has(id(r.issueId,r.caseId))||!check(r.authority,['confirmed','unknown','superseded'])||!check(r.currency,['confirmed','unknown','changed'])||!check(r.timing,['confirmed','unknown','inapplicable'])||!arr(r.sources)||r.sources.some(s=>!str(s,1000)||!/^https:\/\/(?:www\.)?(?:law\.go\.kr|scourt\.go\.kr|glaw\.scourt\.go\.kr)\//.test(s))||(r.authority==='confirmed'||r.currency==='confirmed'||r.timing==='confirmed')&&!r.sources.length)fail('EVALUATION_REVIEW_CHECK_INVALID');
  checks.set(id(r.issueId,r.caseId),r)
 }
 const rows=[],seen=new Set();
 for(const a of assessments){
  if(!keys(a,['issueId','caseId','criteria','holdingQuote','holdingContext','stance','stanceQuote','materialSimilarities','materialDifferences','unknownFacts','legalConditions','reason']))fail('EVALUATION_SCHEMA_INVALID');
  const k=id(a.issueId,a.caseId),c=candidates.get(k);
  if(!c||seen.has(k))fail('EVALUATION_CASE_UNKNOWN_OR_DUPLICATE');seen.add(k);
  if(!keys(a.criteria,policy.criteria.map(x=>x.id))||Object.values(a.criteria).some(v=>!Number.isInteger(v)||v<0||v>2))fail('EVALUATION_SCORE_INVALID');
  if(!check(a.holdingContext,['court_reasoning','party_argument','lower_court_reported','unclear','none'])||!check(a.stance,['supports','limits','contradicts','unclear','irrelevant'])||!str(a.reason)||![a.materialSimilarities,a.materialDifferences,a.unknownFacts,a.legalConditions].every(v=>arr(v)&&v.length<=12&&v.every(s=>str(s))))fail('EVALUATION_CONTEXT_INVALID');
  if(a.holdingQuote!==null&&!quoteOk(c,a.holdingQuote))fail('EVALUATION_QUOTE_MISMATCH');
  if(a.stanceQuote!==null&&!quoteOk(c,a.stanceQuote))fail('EVALUATION_STANCE_QUOTE_MISMATCH');
  if(a.criteria.holding===2&&(a.holdingContext!=='court_reasoning'||!a.holdingQuote||a.holdingQuote.section!=='body'))fail('EVALUATION_HOLDING_REQUIRED');
  if(check(a.stance,['supports','limits','contradicts'])&&(!a.stanceQuote||a.stanceQuote.section!=='body'||a.holdingContext!=='court_reasoning'))fail('EVALUATION_STANCE_UNSUPPORTED');
  const score=policy.criteria.reduce((sum,p)=>sum+p.weight*a.criteria[p.id]/2,0);
  const relevance=a.criteria.issue===2&&a.criteria.holding===2?'direct_candidate':a.criteria.issue===0||a.criteria.holding===0?'excluded':'indirect_candidate';
  const review=checks.get(k);
  const usability=review&&[review.authority,review.currency,review.timing].every(v=>v==='confirmed')?'checks_recorded':'review_required';
  rows.push({...a,score,relevance,usability,authority:review?.authority??'unknown',currency:review?.currency??'unknown',timing:review?.timing??'unknown',reviewSources:review?.sources??[],citationEligible:false});
 }
 if(seen.size!==candidates.size)fail('EVALUATION_COVERAGE_MISSING');
 const summary=issuePlan.issues.map(i=>{
  const rs=rows.filter(r=>r.issueId===i.id).sort((a,b)=>b.score-a.score||a.caseId.localeCompare(b.caseId));
  const coverage=retrieval.coverage.find(c=>c.issueId===i.id);
  const traces=retrieval.traces.filter(t=>t.issueIds.includes(i.id));
  const limits=rs.filter(r=>r.relevance==='direct_candidate'&&check(r.stance,['limits','contradicts']));
  const gaps=[];
  if(!rs.some(r=>r.relevance==='direct_candidate'))gaps.push('DIRECT_CASE_NOT_FOUND');
  if(!rs.some(r=>r.relevance==='direct_candidate'&&r.usability==='checks_recorded'))gaps.push('AUTHORITY_CURRENCY_TIMING_UNVERIFIED');
  if(coverage?.limitationSearch!=='searched_not_evaluated')gaps.push('LIMITATION_SEARCH_INCOMPLETE');
  if(!limits.length)gaps.push('COUNTER_OR_EXCEPTION_NOT_ESTABLISHED');
  else if(!limits.some(r=>r.usability==='checks_recorded'))gaps.push('COUNTER_OR_EXCEPTION_UNVERIFIED');
  if(traces.some(t=>t.hasMore||t.status==='error')||retrieval.unretrievedCandidateCount>0)gaps.push('SEARCH_SCOPE_LIMITED');
  if(coverage?.deferred)gaps.push('ISSUE_DEFERRED');
  return {issueId:i.id,scope:i.anchors.length>1?'combined':'single',ranked:rs,limitingCaseIds:limits.map(r=>r.caseId),gaps,status:'review_required',decisionAllowed:false};
 });
 return {policyVersion:policy.version,issues:summary,decisionAllowed:false,notice:'Scores and checked quotes are structural only. Actual legal interpretation, applicability and expert approval remain unverified.'};
}
function validateScenarioDraft({issuePlan,evaluation,drafts}){
 if(issuePlan?.decisionAllowed!==false||evaluation?.decisionAllowed!==false||!arr(issuePlan.issues)||!arr(evaluation.issues)||!arr(drafts)||drafts.length>40)fail('SCENARIO_INPUT_INVALID');
 const out=[],seen=new Set();
 for(const d of drafts){
  if(!keys(d,['issueId','clauseIds','scope','trigger','mechanism','potentialHarm','evidenceIds','limitingEvidenceIds','assumptions','action','actionReason','reviewItems'])||!str(d.trigger)||!str(d.mechanism)||!str(d.potentialHarm)||!str(d.actionReason)||!check(d.action,['review','revise','clarify'])||!arr(d.reviewItems)||!d.reviewItems.length||!d.reviewItems.every(s=>str(s))||!arr(d.assumptions)||!d.assumptions.length||!d.assumptions.every(s=>str(s))||!arr(d.clauseIds)||!arr(d.evidenceIds)||!arr(d.limitingEvidenceIds))fail('SCENARIO_SCHEMA_INVALID');
  const i=issuePlan.issues.find(x=>x.id===d.issueId),e=evaluation.issues.find(x=>x.issueId===d.issueId);
  if(!i||!e||seen.has(d.issueId))fail('SCENARIO_ISSUE_INVALID');seen.add(d.issueId);
  const anchors=i.anchors.map(a=>a.clauseId);
  if(d.scope!==e.scope||d.clauseIds.length!==anchors.length||!unique(d.clauseIds)||anchors.some(a=>!d.clauseIds.includes(a)))fail('SCENARIO_ANCHOR_MISMATCH');
  const direct=e.ranked.filter(r=>r.relevance==='direct_candidate'&&r.stance==='supports');
  if(!d.evidenceIds.length||!unique(d.evidenceIds)||d.evidenceIds.some(x=>!direct.some(r=>r.caseId===x)))fail('SCENARIO_EVIDENCE_INVALID');
  if(!unique(d.limitingEvidenceIds)||d.limitingEvidenceIds.length!==e.limitingCaseIds.length||e.limitingCaseIds.some(x=>!d.limitingEvidenceIds.includes(x)))fail('SCENARIO_LIMITATION_OMITTED');
  out.push({...d,status:'review_required',displayAllowed:false,gaps:e.gaps,notice:'Internal conditional draft only. Do not present as verified legal advice; no exact occurrence probability or validity conclusion.'});
 }
 return {drafts:out,unresolvedIssueIds:issuePlan.issues.filter(i=>!seen.has(i.id)).map(i=>i.id),decisionAllowed:false};
}
module.exports={evaluatePrecedents,validateScenarioDraft};
