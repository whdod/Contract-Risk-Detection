'use strict';
// Fixed, reviewed replay of TEST 1's observed model-generated queries.
// Do not accept arbitrary user queries or send case texts to a model.
const {retrieveDirect}=require('./direct-retrieval');
const {searchLegal}=require('./hybrid-search');
const {createLawClient}=require('./law-api');
const {retrievePrecedents}=require('./precedent-retrieval');
const {validateIssuePlan,validateSearchPlan}=require('./legal-issue-plan');
const contract={syntheticConfirmed:true,clauses:[{id:'A',kind:'special',text:'임차인은 계약기간 중 모든 시설 수리비를 부담한다.'},{id:'B',kind:'general',text:'임차인이 부담할 비용을 지급하지 않으면 임대인은 보증금에서 공제할 수 있다.'},{id:'C',kind:'condition',text:'계약기간은 2년이다.'}]};
const single={id:'ISSUE_A_1',tracks:['A'],riskTypes:['repairs'],lenses:['validity','applicability'],anchors:[{clauseId:'A',quote:contract.clauses[0].text}],connection:null,question:'수리비 부담 약정의 효력과 범위 및 예외는 무엇인가?',obligationOrRight:'시설 수리비 부담',contractCondition:'계약기간 중 시설 수리',statedConsequence:null,unknownFacts:['고장 원인','수선 규모'],referenceDifference:null,searchNeeded:true};
const combined={...single,id:'ISSUE_AB_1',riskTypes:['repairs','deposit_return'],lenses:['interpretation','consequences'],anchors:[...single.anchors,{clauseId:'B',quote:contract.clauses[1].text}],connection:'수리비 부담 의무가 미지급 비용 공제의 전제가 됨',question:'미지급 수리비의 보증금 공제 범위와 요건은 무엇인가?',obligationOrRight:'수리비 부담 및 보증금 공제',contractCondition:'임차인 부담 비용 미지급',statedConsequence:'보증금 공제',unknownFacts:['실제 비용','합의 범위','공제 시점']};
const issuePlan=validateIssuePlan(contract,{policyVersion:'0.2-draft',issues:[single,combined],clauseCoverage:[{clauseId:'A',status:'issue_found',reason:'수리비 부담 및 공제',issueIds:[single.id,combined.id]},{clauseId:'B',status:'issue_found',reason:'공제 조건',issueIds:[combined.id]},{clauseId:'C',status:'no_issue_identified',reason:'기간 명시',issueIds:[]}]});
const queries=[
 {issueIds:[single.id],purpose:'core',terms:['임대인 수선의무','필요비 상환청구권'],question:'임대인의 수선의무를 면제하는 특약의 효력 범위는 어디까지인가?'},
 {issueIds:[single.id],purpose:'limitation',terms:['통상의 수선의무','소규모 수선'],question:'통상의 수선범위를 초과하지 않는 소규모 파손에 대해서도 임차인에게 전액 책임을 지울 수 있는가?'},
 {issueIds:[combined.id],purpose:'core',terms:['보증금 공제','임대차 보증금 반환'],question:'임대인이 임차인의 수리비 미지급을 이유로 보증금에서 당연히 공제할 수 있는 법적 요건은 무엇인가?'},
 {issueIds:[combined.id],purpose:'limitation',terms:['동시이행항변권','보증금 반환 지체'],question:'수리비 미지급과 보증금 반환 의무 사이에 동시이행관계가 성립하는가?'}
];
const plan=validateSearchPlan(issuePlan,{queries,deferred:[]});
const revisedQueries=[
 {...queries[0],terms:['수선의무 면제']},
 {...queries[1]},
 {...queries[2],terms:['임대차보증금 공제 채무']},
 {...queries[3],terms:['수선비 보증금 공제'],question:'수선비를 보증금에서 공제할 수 있는 조건과 제한은 무엇인가?'}
];
const revisedPlan=validateSearchPlan(issuePlan,{queries:revisedQueries,deferred:[]});
const phraseQueries=revisedQueries.map((q,i)=>i===2?{...q,terms:['임대차보증금에서 당연히 공제']}:q);
const phrasePlan=validateSearchPlan(issuePlan,{queries:phraseQueries,deferred:[]});
const keywordTerms=[['수선의무','필요비'],['수선의무','소규모','수선'],['보증금','공제','채무'],['수선비','보증금','공제']];
// Human-reviewed diagnostic variants; no benchmark numbers or IDs in query generation.
// Officially located comparison leads, not injected into search. Not exhaustive legal gold labels.
const benchmarks=[
 {issueId:single.id,caseNumber:'94다34692',label:'수선의무 특약과 대규모 수선',url:'https://www.law.go.kr/LSW/precInfoP.do?evtNo=94%EB%8B%A434692%2C94%EB%8B%A434708'},
 {issueId:single.id,precId:'69338',label:'구체적 수선 범위 및 대규모 누수 수리',url:'https://law.go.kr/LSW/precInfoP.do?precSeq=69338'},
 {issueId:combined.id,caseNumber:'2012다65881',label:'보증금 담보 범위와 별도 약정 채무의 공제 한계',url:'https://www.law.go.kr/LSW/precInfoP.do?evtNo=2012%EB%8B%A465881'}
];
const legalMeta=r=>({chunkId:Number(r.chunk_id??r.chunkId),title:r.title,reference:r.official_reference??r.reference,citationEligible:r.citation_eligible===true||r.citationEligible===true});
const match=(b,c)=>b.precId?String(c.id)===b.precId:String(c.caseNumber).replace(/\s/g,'').includes(b.caseNumber);
function benchmarkSelection(b,traces,cases,comparison,match){
 const hits=traces.filter(t=>t.issueIds.includes(b.issueId)).flatMap(t=>t.returnedCases.map((c,i)=>({c,i})).filter(x=>match(b,x.c)).map(x=>({queryId:t.queryId,id:x.c.id,listRank:x.i+1})));
 const ids=new Set(hits.map(x=>x.id));
 const actual=cases.find(c=>c.issueIds.includes(b.issueId)&&(match(b,c)||(c.aliases??[]).some(id=>ids.has(id))));
 const locate=order=>{const i=order?.findIndex(id=>ids.has(id));return i>=0?i+1:null};
 return {listPositions:hits,actualStatus:actual?.status??(hits.length?'not_selected':'not_found_in_returned_lists'),balancedRank:locate(comparison?.balancedOrder),metadataRankedRank:locate(comparison?.metadataRankedOrder)};
}
async function runSearchQuality({direct=retrieveDirect,keyword=searchLegal,client=createLawClient({oc:process.env.LAW_API_OC}),variant='phrase'}={}){
 if(!['original','revised','phrase','ranked'].includes(variant))throw Error('SEARCH_VARIANT_INVALID');
 const revised=variant!=='original',ranked=variant==='ranked',phrase=ranked||variant==='phrase',activeQueries=phrase?phraseQueries:revised?revisedQueries:queries,activePlan=phrase?phrasePlan:revised?revisedPlan:plan;
 const reviewedQueries=new Set(activeQueries.map(q=>q.terms.join(' ')));
 const started=Date.now(),lists=[];
 const wrapped={searchCasePage:async(q,opts)=>{const r=await client.searchCasePage(q,opts);lists.push({query:q,rows:r.rows.map(c=>({id:c.id,caseNumber:c.caseNumber,court:c.court,date:c.date,caseType:c.caseType??null}))});return r},getCase:id=>client.getCase(id)};
 const [packets,keywords,retrieval]=await Promise.all([
  direct(),
  Promise.all(activeQueries.map(async(q,i)=>{const terms=revised?keywordTerms[i]:q.terms;try{const r=await keyword({terms,mode:'keyword'});return {queryId:'Q'+(i+1),issueIds:q.issueIds,terms,status:'returned',results:r.results.map(legalMeta)}}catch{return {queryId:'Q'+(i+1),issueIds:q.issueIds,terms,status:'error',results:[]}}})),
  retrievePrecedents({plan:activePlan,client:wrapped,reviewedQueries,selectionMode:ranked?'metadata_ranked':revised?'balanced':'original',diagnosticComparison:phrase,exactQueries:phrase?new Set([phraseQueries[2].terms.join(' ')]):new Set()})
 ]);
 const directResults=issuePlan.issues.map(i=>{const ps=packets.filter(p=>i.riskTypes.includes(p.riskTypeId));const rows=[...new Map(ps.flatMap(p=>p.officialCandidates).map(r=>[r.chunkId,legalMeta(r)])).values()];return {issueId:i.id,riskTypes:i.riskTypes,articles:rows,approvedCount:rows.filter(r=>r.citationEligible).length}});
 const cases=retrieval.cases.map(({document,...c})=>({...c,bodyLength:document?.body?.length??0}));
 const traces=retrieval.traces.map(t=>({...t,returnedCases:lists.find(l=>l.query===t.terms.join(' '))?.rows??[]}));
 const benchmarkResults=benchmarks.map(b=>({...b,listHits:traces.filter(t=>t.issueIds.includes(b.issueId)&&t.returnedCases.some(c=>match(b,c))).map(t=>t.queryId),fullTextRetrieved:cases.some(c=>c.status==='retrieved'&&c.issueIds.includes(b.issueId)&&match(b,c)),selection:benchmarkSelection(b,traces,cases,retrieval.selectionComparison,match)}));
 const expectedArticles=[16,33];
 const checks={allBenchmarksInList:benchmarkResults.every(b=>b.listHits.length>0),allBenchmarksFullText:benchmarkResults.every(b=>b.fullTextRetrieved),directCoreArticlesFound:expectedArticles.every(id=>directResults[0].articles.some(a=>a.chunkId===id)),keywordQueriesCompleted:keywords.every(q=>q.status==='returned'),keywordCoreArticlesFound:expectedArticles.every(id=>keywords.filter(q=>q.issueIds.includes(single.id)).some(q=>q.results.some(a=>a.chunkId===id))),caseSearchCompleted:traces.every(t=>t.status!=='error'),fullTextsRetrieved:cases.length>0&&cases.every(c=>c.status==='retrieved'),repairBenchmarkInList:benchmarkResults.slice(0,2).some(b=>b.listHits.length>0),deductionBenchmarkInList:benchmarkResults[2].listHits.length>0,repairBenchmarkFullText:benchmarkResults.slice(0,2).some(b=>b.fullTextRetrieved),deductionBenchmarkFullText:benchmarkResults[2].fullTextRetrieved};
 return {status:'search_test_completed',checks,modelCallCount:0,queryOrigin:ranked?'diagnostic_phrase_with_metadata_ranking':phrase?'diagnostic_phrase_from_reviewed_legal_language':revised?'human_reviewed_reformulation_of_gemini_queries':'replay_of_passed_gemini_issue_test',variant,ms:Date.now()-started,queryPlan:activeQueries,originalQueryPlan:queries,directResults,keywordResults:keywords,precedents:{...retrieval,cases,traces},benchmarkResults,decisionAllowed:false,displayAllowed:false,notice:'Known-case recall diagnostic only; benchmark leads are not exhaustive and no hit does not establish absence of legal risk. Search purposes are not proof of exceptions. No real case body is returned, stored, or sent to Gemini.'};
}
module.exports={runSearchQuality};
