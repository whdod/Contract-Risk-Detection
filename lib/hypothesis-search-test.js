'use strict';
const {retrieveDirect}=require('./direct-retrieval');
const {searchLegal}=require('./hybrid-search');
const {createLawClient}=require('./law-api');
const {retrievePrecedents}=require('./precedent-retrieval');
const {validateSearchPlan}=require('./legal-issue-plan');
const {summarizeEvidenceScreen}=require('./evidence-screen');
const source=require('../docs/test-fixtures/test11-sol-result.json').openai_hypothesis;
const {specs}=require('../docs/test-fixtures/test12-search-replay-v1.json');
function buildReplay(source,specs){
 if(source?.status!=='schema_pass'||source?.qualityStatus!=='fixture_checks_pass'||source?.displayAllowed!==false)throw Error('REPLAY_SOURCE_INVALID');
 const candidates=source.assessments?.sets?.flatMap(s=>s.candidates.map(c=>({...c,setId:s.setId})))??[];
 if(candidates.length!==specs.length)throw Error('REPLAY_SOURCE_INVALID');
 const issuePlan={decisionAllowed:false,issues:[]},queries=[],deferredTerms=[],profiles={},seen=new Map();
 const add=(issueId,purpose,term,question)=>{
  if(typeof term!=='string'||!/^[가-힣 ]{2,40}$/u.test(term)||/주민등록번호|전화번호|계좌번호|상세주소/u.test(term))throw Error('REPLAY_TERM_INVALID');
  if(seen.has(term)){const q=seen.get(term);if(q.purpose!==purpose)throw Error('REPLAY_PURPOSE_CONFLICT');if(!q.issueIds.includes(issueId))q.issueIds.push(issueId);return}
  const q={issueIds:[issueId],purpose,terms:[term],question};queries.push(q);seen.set(term,q);
 };
 for(const s of specs){
  const c=candidates.find(c=>c.id===s.id&&c.setId===s.setId);
  if(!c||c.status!=='unverified_hypothesis'||c.searchPlan.coreTerms.length!==1||!c.searchPlan.limitationTerms.includes(s.selectedLimitation))throw Error('REPLAY_SOURCE_INVALID');
  issuePlan.issues.push({id:c.id,riskTypes:c.riskTypes,searchNeeded:true,question:s.question,unknownFacts:c.unknownFacts});
  profiles[c.id]={groups:s.groups,contextFlags:{commercial:['상가건물','상가임대차','권리금'],nonResidential:['소프트웨어','주식매매','공사도급']}};
  add(c.id,'core',c.searchPlan.coreTerms[0],s.question);
  add(c.id,'limitation',s.selectedLimitation,s.question);
  for(const t of c.searchPlan.limitationTerms.filter(t=>t!==s.selectedLimitation))deferredTerms.push({issueId:c.id,purpose:'limitation',term:t,reason:'12-call budget: one core and one limitation list per hypothesis'});
 }
 if(queries.length>6)throw Error('REPLAY_BUDGET_INVALID');
 return {issuePlan,queries,deferredTerms,profiles};
}
async function runHypothesisSearch({direct=retrieveDirect,keyword=searchLegal,client=createLawClient({oc:process.env.LAW_API_OC}),retrieve=retrievePrecedents,searchMode='keyword',reviewEvidence=null}={}){
 if(!['keyword','sparse'].includes(searchMode)||reviewEvidence!==null&&typeof reviewEvidence!=='function')throw Error('RESEARCH_MODE_INVALID');
 const start=Date.now(),{issuePlan,queries,deferredTerms,profiles}=buildReplay(source,specs);
 const plan=validateSearchPlan(issuePlan,{queries,deferred:[]},{maxQueries:6});
 const reviewedQueries=new Set(queries.map(q=>q.terms.join(' ')));
 const meta=r=>({chunkId:Number(r.chunk_id??r.chunkId),title:r.title??null,reference:r.official_reference??r.reference??null,relation:r.relation??null,url:r.source_url??r.url??null,citationEligible:false});
 // Query words are fixed reviewed abstract phrases, not user text. No embeddings or paid model calls.
 const [directResult,keywords,retrieval]=await Promise.all([
  direct().then(p=>({status:'returned',packets:p})).catch(()=>({status:'error',packets:[]})),
  Promise.all(queries.map(async(q,i)=>{try{const r=await keyword({terms:q.terms[0].split(/\s+/),mode:searchMode});return {queryId:'Q'+(i+1),issueIds:q.issueIds,purpose:q.purpose,originalTerm:q.terms[0],status:'returned',results:r.results.map(meta)}}catch{return {queryId:'Q'+(i+1),issueIds:q.issueIds,purpose:q.purpose,originalTerm:q.terms[0],status:'error',results:[]}}})),
  retrieve({plan,client,reviewedQueries,selectionMode:'balanced',budgetMode:'six_queries',diagnosticComparison:true})
 ]);
 // Internal-only callback: raw case documents remain on the research server. No caller-provided HTTP input.
 const evidenceReview=reviewEvidence?await reviewEvidence({issuePlan,source,directResult,retrieval,keywords}):null;
 const screen=summarizeEvidenceScreen({issuePlan,retrieval,profiles});
 const cases=retrieval.cases.map(({document,...c})=>({...c,bodyLength:document?.body?.length??0,hasIssues:typeof document?.issues==='string'&&!!document.issues.trim(),hasSummary:typeof document?.summary==='string'&&!!document.summary.trim(),citationEligible:false}));
 const results=issuePlan.issues.map(i=>{
  const ts=retrieval.traces.filter(t=>t.issueIds.includes(i.id)),cs=cases.filter(c=>c.issueIds.includes(i.id)),ks=keywords.filter(k=>k.issueIds.includes(i.id)),ps=directResult.packets.filter(p=>i.riskTypes.includes(p.riskTypeId));
  const statutes=[...new Map(ps.flatMap(p=>p.officialCandidates.map(meta)).map(x=>[x.chunkId,x])).values()];
  return {hypothesisId:i.id,riskTypes:i.riskTypes,question:i.question,selectedQueries:ts.map(t=>({queryId:t.queryId,purpose:t.purpose,terms:t.terms,status:t.status,total:t.total,hasMore:t.hasMore})),deferredTerms:deferredTerms.filter(t=>t.issueId===i.id),directStatutes:statutes,keywordResults:ks,caseIds:cs.map(c=>c.id),retrievedCaseCount:cs.filter(c=>c.status==='retrieved').length,coreListReturned:ts.some(t=>t.purpose==='core'&&t.status==='returned'),limitationListReturned:ts.some(t=>t.purpose==='limitation'&&t.status==='returned'),semanticReviewStatus:'pending',evidenceSufficiency:'not_determined',decisionAllowed:false};
 });
 const checks={allGeneratedHypothesesLinked:results.length===3,coreAndLimitationAttempted:results.every(r=>r.selectedQueries.some(t=>t.purpose==='core')&&r.selectedQueries.some(t=>t.purpose==='limitation')),allListRequestsCompleted:retrieval.traces.length===queries.length&&retrieval.traces.every(t=>t.status!=='error'),budgetRespected:retrieval.calls<=12&&retrieval.traces.length<=6&&cases.length<=6,allSelectedDetailsRetrieved:cases.length>0&&cases.every(c=>c.status==='retrieved'),directLookupCompleted:directResult.status==='returned',allKeywordRequestsCompleted:keywords.every(k=>k.status==='returned'),publicationBlocked:true};
 return {status:'hypothesis_search_completed',searchMode,...(evidenceReview?{evidenceReview}:{}),ms:Date.now()-start,source:'test11-sol-result.json',checks,results,evidenceScreen:screen,precedents:{...retrieval,cases},callBudget:{model:0,embedding:0,ocr:0,lawMax:12,lawAttempted:retrieval.calls,supabaseMax:1+queries.length,supabaseAttempted:1+queries.length},decisionAllowed:false,displayAllowed:false,notice:'검색 연결·호출 예산 및 개념 일치 신호만 검증한다. 검색 결과 없음은 안전 또는 반증이 아니다. 후보의 법적 의미와 분쟁 경로 근거는 미검증. 실제 판결문 및 법령 본문은 외부 AI에 전달하거나 응답/저장하지 않는다.'};
}
module.exports={buildReplay,runHypothesisSearch};
