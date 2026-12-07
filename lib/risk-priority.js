'use strict';
// Internal comparative plausibility only. No probability, severity-based ranking, legal approval or user-facing output.
const levels=['unknown','weak','conditional','strong'];
const dimensions=['triggerFit','conditionFit','mechanismFit'];
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=600;
const fail=x=>{throw Error(x)};
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
function selectRepresentativeRisk({targetClauseId,candidates,assessments,searchComplete,mode}){
 if(mode!=='synthetic_test'||!str(targetClauseId)||!Array.isArray(candidates)||!Array.isArray(assessments)||typeof searchComplete!=='boolean')fail('PRIORITY_INPUT_INVALID');
 const byId=new Map();
 for(const c of candidates){
  if(!str(c?.id)||byId.has(c.id)||!Array.isArray(c.clauseIds)||!c.clauseIds.includes(targetClauseId)||new Set(c.clauseIds).size!==c.clauseIds.length||!c.clauseIds.every(str)||c.scope!==(c.clauseIds.length===1?'single':'combined')||!['supported','insufficient','contradicted'].includes(c.evidenceStatus)||!['addressed','unresolved'].includes(c.exceptionStatus)||![c.trigger,c.mechanism,c.harm,c.action].every(str))fail('PRIORITY_CANDIDATE_INVALID');
  byId.set(c.id,c);
 }
 const seen=new Set(),evaluated=[];
 for(const a of assessments){
  if(!keys(a,['candidateId',...dimensions,'reason'])||!byId.has(a.candidateId)||seen.has(a.candidateId)||!dimensions.every(k=>levels.includes(a[k]))||!str(a.reason))fail('PRIORITY_ASSESSMENT_INVALID');
  seen.add(a.candidateId);const c=byId.get(a.candidateId);
  const blockers=[];
  if(c.evidenceStatus!=='supported')blockers.push('EVIDENCE_INSUFFICIENT_OR_CONTRADICTED');
  if(c.exceptionStatus!=='addressed')blockers.push('EXCEPTION_UNRESOLVED');
  if(dimensions.some(k=>a[k]==='unknown'||a[k]==='weak'))blockers.push('PLAUSIBILITY_INSUFFICIENT');
  evaluated.push({...a,scope:c.scope,blockers});
 }
 if(seen.size!==byId.size)fail('PRIORITY_COVERAGE_MISSING');
 const eligible=evaluated.filter(a=>!a.blockers.length);
 const dominates=(a,b)=>dimensions.every(k=>levels.indexOf(a[k])>=levels.indexOf(b[k]))&&dimensions.some(k=>levels.indexOf(a[k])>levels.indexOf(b[k]));
 const frontier=eligible.filter(a=>!eligible.some(b=>b!==a&&dominates(b,a)));
 const selected=searchComplete&&frontier.length===1?byId.get(frontier[0].candidateId):null;
 return {targetClauseId,status:selected?'representative_draft':'review_required',selected:selected?{candidateId:selected.id,scope:selected.scope,clauseIds:selected.clauseIds,riskSituation:selected.harm,trigger:selected.trigger,mechanism:selected.mechanism,solution:selected.action,reason:frontier[0].reason}:null,reasonCode:!searchComplete?'SEARCH_INCOMPLETE':!eligible.length?'NO_SUPPORTED_CANDIDATE':frontier.length!==1?'COMPARISON_INDETERMINATE':'COMPARATIVE_PLAUSIBILITY',evaluated,frontierIds:frontier.map(x=>x.candidateId),decisionAllowed:false,displayAllowed:false,notice:'Synthetic test only. Ordinal plausibility, not empirical likelihood or a legal conclusion.'};
}
module.exports={selectRepresentativeRisk};
