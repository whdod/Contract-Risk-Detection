'use strict';
// Fixed synthetic fixtures only. No model calls, case text output, storage or legal approval.
const {retrieveDirect}=require('./direct-retrieval');
const {searchLegal}=require('./hybrid-search');
const {createLawClient}=require('./law-api');
const {retrievePrecedents}=require('./precedent-retrieval');
const {validateIssuePlan,validateSearchPlan}=require('./legal-issue-plan');
const {profiles,screenIssueCase,summarizeEvidenceScreen}=require('./evidence-screen');
const fixtures=[
 {id:'RENEWAL',risk:'renewal',text:'임대인이 직접 거주한다고 통보하면 임차인은 계약 갱신을 요구하지 않는다.',question:'실제 거주를 이유로 갱신을 거절할 수 있는 조건과 입증 범위는 무엇인가?',right:'계약갱신 요구 제한',condition:'임대인의 직접 거주 통보',unknown:['실제 거주 의사','통지 시점','갱신요구 행사 여부'],queries:[{purpose:'core',terms:['계약갱신','실제 거주'],question:'실제 거주를 이유로 갱신을 거절할 수 있는 요건은 무엇인가?'},{purpose:'limitation',terms:['갱신거절','증명책임'],question:'갱신거절의 입증 책임과 제한은 무엇인가?'}],keyword:[['계약갱신','거절'],['실제 거주','갱신']],expected:[{title:'주택임대차보호법',reference:'제6조의3'}],benchmarks:[{precId:'238197',label:'실제 거주 의사와 증명책임'},{precId:'232565',label:'갱신거절 기간 및 임대인 지위 승계'}]},
 {id:'RESTORATION',risk:'restoration',text:'임차인은 퇴거 시 이전 임차인이 설치한 시설까지 모두 철거한다.',question:'이전 임차인이 설치한 시설에 관한 원상회복 약정의 범위는 무엇인가?',right:'기존 시설 철거 부담',condition:'퇴거 시',unknown:['기존 시설 설치 경위','별도 약정 범위','계약 유형 및 시설 용도'],queries:[{purpose:'core',terms:['임차인','원상회복의무'],question:'임차인의 원상회복의무 범위는 무엇인가?'},{purpose:'limitation',terms:['원상회복','이전 임차인'],question:'이전 임차인 설치 시설에 대한 원상회복의무의 조건과 예외는 무엇인가?'}],keyword:[['원상회복','임차인'],['원상회복','반환']],expected:[{title:'민법',reference:'제654조'},{title:'민법',reference:'제615조'}],benchmarks:[{precId:'107483',label:'이전 임차인 시설의 원상회복 범위'},{precId:'225479',label:'시설 양수 및 별도 약정에 따른 예외 사례'}]}
];
const contract={syntheticConfirmed:true,clauses:fixtures.map(f=>({id:f.id,kind:'special',text:f.text}))};
const issuePlan=validateIssuePlan(contract,{policyVersion:'0.2-draft',clauseCoverage:fixtures.map(f=>({clauseId:f.id,status:'issue_found',reason:'특약이 정한 권리 또는 부담 범위 확인',issueIds:[f.id]})),issues:fixtures.map(f=>({id:f.id,tracks:['A'],riskTypes:[f.risk],lenses:['interpretation','applicability'],anchors:[{clauseId:f.id,quote:f.text}],connection:null,question:f.question,obligationOrRight:f.right,contractCondition:f.condition,statedConsequence:null,unknownFacts:f.unknown,referenceDifference:null,searchNeeded:true}))});
const queries=fixtures.flatMap(f=>f.queries.map(q=>({...q,issueIds:[f.id]})));
const plan=validateSearchPlan(issuePlan,{queries,deferred:[]});
const reviewedQueries=new Set(queries.map(q=>q.terms.join(' ')));
const meta=r=>({chunkId:Number(r.chunkId??r.chunk_id),title:r.title,reference:r.reference??r.official_reference,citationEligible:false});
function documentReadiness(c){
 const has=k=>typeof c.document?.[k]==='string'&&c.document[k].trim().length>0;
 return {bodyLength:has('body')?c.document.body.length:0,hasIssues:has('issues'),hasSummary:has('summary'),hasReferences:has('references'),hasRelatedCases:has('relatedCases'),evaluationStatus:'not_evaluated',citationEligible:false};
}
async function runExpandedSearch({direct=retrieveDirect,keyword=searchLegal,client=createLawClient({oc:process.env.LAW_API_OC}),evidenceScreen=false,adaptive=false}={}){
 const lists=new Map();
 const wrapped={searchCasePage:async(q,opts)=>{const r=await client.searchCasePage(q,opts);lists.set(q,r.rows.map(c=>({id:c.id,caseNumber:c.caseNumber,court:c.court,date:c.date,caseType:c.caseType??null})));return r},getCase:id=>client.getCase(id)};
 const [packets,keywords,retrieval]=await Promise.all([direct(),Promise.all(fixtures.flatMap(f=>f.keyword.map(async terms=>{try{const r=await keyword({terms,mode:'keyword'});return {issueId:f.id,terms,status:'returned',results:r.results.map(meta)}}catch{return {issueId:f.id,terms,status:'error',results:[]}}}))),retrievePrecedents({plan,client:wrapped,reviewedQueries,selectionMode:'balanced',diagnosticComparison:true,followupScreen:adaptive?(id,c)=>screenIssueCase(id,c,profiles).screenStatus==='screened_candidate':null})]);
 const cases=retrieval.cases.map(c=>{const {document,...m}=c;return {...m,...documentReadiness(c)}});
 const traces=retrieval.traces.map(t=>({...t,returnedCases:lists.get(t.terms.join(' '))??[]}));
 const results=fixtures.map(f=>{
  const articles=packets.filter(p=>p.riskTypeId===f.risk).flatMap(p=>p.officialCandidates.map(meta));
  const ks=keywords.filter(k=>k.issueId===f.id),ts=traces.filter(t=>t.issueIds.includes(f.id)),cs=cases.filter(c=>c.issueIds.includes(f.id));
  const contains=(rows,a)=>rows.some(r=>r.title===a.title&&r.reference===a.reference);
  const benchmarks=f.benchmarks.map(b=>({...b,url:'https://www.law.go.kr/LSW/precInfoP.do?precSeq='+b.precId,listHits:ts.filter(t=>t.returnedIds.includes(b.precId)).map(t=>t.queryId),fullTextRetrieved:cs.some(c=>c.status==='retrieved'&&(c.id===b.precId||c.aliases.includes(b.precId)))}));
  return {issueId:f.id,riskType:f.risk,syntheticClause:f.text,expectedArticles:f.expected.map(a=>({...a,directFound:contains(articles,a),keywordFound:contains(ks.flatMap(k=>k.results),a)})),articles,keywordResults:ks,benchmarks,documentReadiness:{retrieved:cs.filter(c=>c.status==='retrieved').length,withIssues:cs.filter(c=>c.hasIssues).length,withSummary:cs.filter(c=>c.hasSummary).length},decisionAllowed:false};
 });
 const screen=evidenceScreen?summarizeEvidenceScreen({issuePlan,retrieval,profiles}):null;
 return {status:adaptive?'adaptive_evidence_screen_completed':evidenceScreen?'evidence_screen_completed':'expanded_search_completed',...(screen?{evidenceScreen:screen}:{}),modelCallCount:0,queryOrigin:'fixed_reviewed_diagnostic_terms',checks:{searchCompleted:traces.length===4&&traces.every(t=>t.status!=='error'),fullTextsRetrieved:cases.length>0&&cases.every(c=>c.status==='retrieved'),budgetRespected:retrieval.calls<=12,allBenchmarksInList:results.every(r=>r.benchmarks.every(b=>b.listHits.length)),allBenchmarksFullText:results.every(r=>r.benchmarks.every(b=>b.fullTextRetrieved)),publicationBlocked:true},results,precedents:{...retrieval,cases,traces},decisionAllowed:false,displayAllowed:false,notice:'Diagnostic leads only; commercial cases may differ from residential facts. Metadata readiness is not relevance evaluation. No real case text returned or sent to a model.'};
}
const runEvidenceScreen=()=>runExpandedSearch({evidenceScreen:true});
const runAdaptiveEvidenceScreen=()=>runExpandedSearch({evidenceScreen:true,adaptive:true});
module.exports={runExpandedSearch,runEvidenceScreen,runAdaptiveEvidenceScreen,documentReadiness};
