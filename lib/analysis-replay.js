'use strict';
// Recorded PoC only. No external requests or legal publication.
const generation=require('../docs/test-fixtures/test11-sol-result-2026-12-07.json').openai_hypothesis;
const search=require('../docs/test-fixtures/test12-search-result-2026-12-07.json').openai_hypothesis_search;
const fixture=require('../docs/test-fixtures/test11-hypothesis-v1.json');
function buildPipelineReplay({generation,search,fixture}){
 const fail=()=>{throw Error('PIPELINE_REPLAY_SOURCE_INVALID')};
 if(generation?.stage!=='hypothesis'||generation.model!=='gpt-6.2-sol'||generation.qualityStatus!=='fixture_checks_pass'||generation.displayAllowed!==false||generation.decisionAllowed!==false||search?.stage!=='hypothesis_search'||search.status!=='hypothesis_search_completed'||search.source!=='test11-sol-result-2026-12-07.json'||search.displayAllowed!==false||search.decisionAllowed!==false||search.evidenceScreen?.semanticReviewPerformed!==false||fixture?.synthetic!==true)fail();
 const sets=generation.assessments.sets,expectedSets=fixture.sets;
 if(sets.length!==expectedSets.length||new Set(sets.map(s=>s.setId)).size!==sets.length)fail();
 const all=sets.flatMap(s=>s.candidates.map(c=>c.id));
 if(new Set(all).size!==all.length||search.results.length!==all.length||new Set(search.results.map(s=>s.hypothesisId)).size!==all.length||!search.results.every(s=>all.includes(s.hypothesisId)))fail();
 if(search.precedents.cases.some(c=>c.citationEligible!==false||Object.hasOwn(c,'document')))fail();
 const contracts=sets.map(s=>{
  const input=expectedSets.find(x=>x.id===s.setId);if(!input)fail();
  if(s.coverage.length!==input.clauses.length||new Set(s.coverage.map(c=>c.clauseId)).size!==s.coverage.length||s.coverage.some(c=>!input.clauses.some(x=>x.id===c.clauseId)))fail();
  const candidates=s.candidates.map(c=>{
   if(c.status!=='unverified_hypothesis'||!c.anchors.length||c.anchors.some(a=>!input.clauses.some(x=>x.id===a.clauseId&&x.text.includes(a.quote))))fail();
   const r=search.results.find(x=>x.hypothesisId===c.id),screen=search.evidenceScreen.issues.find(x=>x.issueId===c.id);
   if(!r||!screen||r.semanticReviewStatus!=='pending'||screen.semanticReviewStatus!=='pending'||r.evidenceSufficiency!=='not_determined')fail();
   if(r.selectedQueries.some(q=>!q.terms.every(t=>[...c.searchPlan.coreTerms,...c.searchPlan.limitationTerms].includes(t))))fail();
   if(!r.caseIds.every(id=>search.precedents.cases.some(x=>x.id===id&&x.issueIds.includes(c.id))))fail();
   return {candidateId:c.id,scope:c.scope,riskTypes:c.riskTypes,anchors:c.anchors,trigger:c.trigger,mechanism:c.mechanism,potentialHarm:c.potentialHarm,unknownFacts:c.unknownFacts,searchPlan:c.searchPlan,search:{status:'retrieval_completed_not_evaluated',queries:r.selectedQueries,deferredTerms:r.deferredTerms,directStatuteCount:r.directStatutes.length,retrievedCaseCount:r.retrievedCaseCount,conceptSignals:{complete:screen.screenedCandidateCount,partial:screen.partialSignalCount,none:screen.noSignalCount,unavailable:screen.unavailableCount},semanticReviewStatus:'pending'},evidenceStatus:'not_determined',state:'review_required',preventionAllowed:false,displayAllowed:false};
  });
  const clauses=input.clauses.map(c=>{const cv=s.coverage.find(x=>x.clauseId===c.id),candidateIds=candidates.filter(x=>x.anchors.some(a=>a.clauseId===c.id)).map(x=>x.candidateId);if(!cv||cv.candidateIds.length!==candidateIds.length||cv.candidateIds.some(id=>!candidateIds.includes(id))||cv.status!==(candidateIds.length?'candidate_found':'no_material_candidate'))fail();return {clauseId:c.id,text:c.text,candidateIds,analysisState:candidateIds.length?'review_required':'no_material_candidate_in_fixture',representativeRisk:null,representativeSelectionState:candidateIds.length?'blocked_pending_evidence':'not_applicable',decisionAllowed:false}});
  return {setId:s.setId,clauses,candidates,state:candidates.length?'review_required':'no_material_candidate_in_fixture',decisionAllowed:false,displayAllowed:false};
 });
 return {status:'pipeline_replay_completed',mode:'recorded_synthetic_fixture_replay',synthetic:true,liveAnalysis:false,sourceRecords:{generation:'test11-sol-result-2026-12-07.json',retrieval:'test12-search-result-2026-12-07.json'},checks:{allContractsLinked:contracts.length===4,allHypothesesLinked:contracts.flatMap(c=>c.candidates).length===3,allClausesCovered:contracts.flatMap(c=>c.clauses).length===10,unverifiedEvidenceWithheld:contracts.flatMap(c=>c.candidates).every(c=>c.evidenceStatus==='not_determined'&&!c.preventionAllowed&&!c.displayAllowed),representativeSelectionBlocked:contracts.flatMap(c=>c.clauses).every(c=>c.representativeRisk===null),noCandidateNotSafety:contracts.filter(c=>!c.candidates.length).every(c=>c.state==='no_material_candidate_in_fixture'&&!c.decisionAllowed)},contracts,callBudget:{model:0,law:0,supabase:0,ocr:0,embedding:0},decisionAllowed:false,displayAllowed:false,notice:'저장된 가상 계약 가설 생성 결과와 실제 검색 메타데이터를 재생한 개발용 연결 시험. 실시간 분석, 실제 판례 의미 검증, 법적 결론, 예방 특약 공개 또는 계약 안전 판정이 아니다.'};
}
const runPipelineReplay=()=>buildPipelineReplay({generation,search,fixture});
module.exports={buildPipelineReplay,runPipelineReplay};
