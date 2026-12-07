'use strict';
// Server-only. No LLM, persistence, raw user input or legal conclusions.
// Reviewed query allowlist is supplied by trusted server code, never by the request.
const MAX_LIST=4,MAX_DETAIL=6,MAX_TOTAL=12;
const safeErrors=new Set(['LAW_API_NOT_CONFIGURED','INVALID_QUERY','INVALID_ID','INVALID_SEARCH_OPTIONS','LAW_CALL_BUDGET','LAW_UPSTREAM_FAILED','LAW_UPSTREAM_HTTP','LAW_EMPTY_RESPONSE','LAW_RESPONSE_TOO_LARGE','LAW_INVALID_JSON','LAW_SCHEMA_MISMATCH','LAW_AUTH_OR_REGISTRATION','LAW_PERMISSION_REQUIRED','LAW_UPSTREAM_LIMIT','CASE_IDENTITY_MISMATCH']);
const safeError=e=>safeErrors.has(e?.message)?e.message:'CASE_RETRIEVAL_FAILED';
const keyFor=q=>q.terms.map(t=>t.trim().replace(/\s+/g,' ')).join(' ');
function normalizedDate(value){
 const s=String(value??'').replace(/[.\-\s]/g,'');
 if(!/^\d{8}$/.test(s))throw Error('LAW_SCHEMA_MISMATCH');
 const y=Number(s.slice(0,4)),m=Number(s.slice(4,6)),d=Number(s.slice(6));
 const dt=new Date(Date.UTC(y,m-1,d));
 if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw Error('LAW_SCHEMA_MISMATCH');
 return s;
}
function identity(c){
 if(!c||!/^\d{1,12}$/.test(String(c.id??''))||typeof c.caseNumber!=='string'||!c.caseNumber.trim()||typeof c.court!=='string'||!c.court.trim())throw Error('LAW_SCHEMA_MISMATCH');
 return JSON.stringify([c.caseNumber.trim().replace(/\s+/g,''),c.court.trim(),normalizedDate(c.date)]);
}
// A list may report one of several joined case numbers; allow only exact tokens.
function caseNumbers(v){
 if(typeof v!=='string'||v.length>512)return null;
 const s=v.normalize('NFKC').replace(/\s/g,'');
 const parts=s.split(/[,·ㆍ、]/);
 if(!parts.length||parts.length>20)return null;
 const out=[];let prefix=null;
 for(const part of parts){
  // Official joined-case formats: full number, or serial-only after a full number.
  // Strip only explicit procedural labels; never strip arbitrary parentheses.
  const token=part.replace(/\((?:본소|반소|본건|병합)\)$/u,'');
  const full=/^(\d{2,4}[가-힣]{1,4})(\d{1,10})$/u.exec(token);
  if(full){prefix=full[1];out.push(full[0]);continue;}
  if(prefix&&/^\d{1,10}$/.test(token)){out.push(prefix+token);continue;}
  return null;
 }
 return [...new Set(out)];
}
function canonicalCourt(v){
 return String(v??'').normalize('NFKC').replace(/\s/g,'').replace(/고법/g,'고등법원').replace(/지법/g,'지방법원').replace(/가법/g,'가정법원');
}
function matchesCaseNumber(list,detail){
 const a=caseNumbers(list),b=caseNumbers(detail);
 return !!(a&&b&&a.every(n=>b.includes(n)));
}
function detailMismatch(list,detail){
 const mismatch=[];
 if(String(detail.id)!==String(list.id))mismatch.push('id');
 if(!matchesCaseNumber(list.caseNumber,detail.caseNumber))mismatch.push('caseNumber');
 if(canonicalCourt(list.court)!==canonicalCourt(detail.court))mismatch.push('court');
 if(normalizedDate(list.date)!==normalizedDate(detail.date))mismatch.push('date');
 if(typeof detail.body!=='string'||!detail.body.trim())mismatch.push('body');
 return mismatch;
}
function titleSignals(name,terms,question){
 const words=v=>String(v??'').normalize('NFKC').slice(0,512).match(/[가-힣]{2,}/gu)??[];
 const bigrams=ws=>new Set(ws.flatMap(w=>Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2))));
 const titleWords=typeof name==='string'?words(name):[];
 const title=titleWords.join(''),tb=bigrams(titleWords);
 const qw=[...new Set(terms.flatMap(words))];
 const intersection=xs=>[...xs].filter(x=>tb.has(x)).length;
 return {titleAvailable:!!title,queryWordHits:qw.filter(w=>title.includes(w)).length,queryBigramHits:intersection(bigrams(qw)),questionBigramHits:intersection(bigrams(words(question)))};
}
function rankMetadataRows(rows,terms,question,sharedCount){
 return rows.map((row,index)=>({row,index,...titleSignals(row.name,terms,question),sharedQueryCount:sharedCount(row)}))
 .sort((a,b)=>b.queryWordHits-a.queryWordHits||b.queryBigramHits-a.queryBigramHits||b.questionBigramHits-a.questionBigramHits||b.sharedQueryCount-a.sharedQueryCount||a.index-b.index);
}
function roundRobinUnique(queues,key,eligible){
 const positions=queues.map(()=>0),used=new Set(),out=[];
 let advanced=true;
 while(advanced){
  advanced=false;
  for(let i=0;i<queues.length;i++){
   while(positions[i]<queues[i].length){
    const row=queues[i][positions[i]++],k=key(row);
    if(!k||used.has(k)||!eligible(row))continue;
    used.add(k);out.push({row,queueIndex:i});advanced=true;break;
   }
  }
 }
 return out;
}
function comparisonDiagnostics(queues,rankedQueues,key,eligible,limit){
 const baseline=[],seen=new Set(),max=Math.max(0,...queues.map(q=>q.length));
 for(let rank=0;rank<max;rank++)for(const rows of queues){
  const row=rows[rank];if(!row||!eligible(row))continue;
  const id=key(row);if(!id||seen.has(id))continue;
  seen.add(id);baseline.push(id);
 }
 const ranked=roundRobinUnique(rankedQueues,x=>key(x.row),x=>eligible(x.row)).map(x=>key(x.row.row));
 return {basis:'same_list_results_no_additional_api_calls',detailLimit:limit,balancedOrder:baseline,metadataRankedOrder:ranked,balancedSelected:baseline.slice(0,limit),metadataRankedSelected:ranked.slice(0,limit)};
}
function chooseFollowupCandidate(ordered,alternate,attemptedIds,gapIssueIds){
 const byId=new Map(ordered.map(item=>[item.meta.id,item]));
 const remaining=ordered.filter(item=>!attemptedIds.has(item.meta.id));
 const gaps=new Set(gapIssueIds);
 const covers=item=>[...item.issueIds].some(id=>gaps.has(id));
 const fromAlternate=alternate.map(id=>byId.get(id)).find(item=>item&&!attemptedIds.has(item.meta.id)&&covers(item));
 if(fromAlternate)return {item:fromAlternate,source:'alternate_metadata_order_for_uncovered_issue'};
 const fromBaseline=remaining.find(covers);
 if(fromBaseline)return {item:fromBaseline,source:'baseline_order_for_uncovered_issue'};
 return remaining.length?{item:remaining[0],source:'baseline_remaining'}:null;
}
async function retrievePrecedents({plan,client,reviewedQueries,selectionMode='original',exactQueries=new Set(),diagnosticComparison=false,followupScreen=null,budgetMode='default'}){
 if(!['default','six_queries'].includes(budgetMode))throw Error('PRECEDENT_PLAN_INVALID');
 const listMax=budgetMode==='six_queries'?6:MAX_LIST;
 if(budgetMode==='six_queries'&&(selectionMode!=='balanced'||followupScreen!==null))throw Error('PRECEDENT_PLAN_INVALID');
 if(!(exactQueries instanceof Set)||![...exactQueries].every(q=>reviewedQueries instanceof Set&&reviewedQueries.has(q))||!['original','balanced','metadata_ranked'].includes(selectionMode))throw Error('PRECEDENT_PLAN_INVALID');
 if(followupScreen!==null&&(typeof followupScreen!=='function'||selectionMode!=='balanced'||diagnosticComparison!==true))throw Error('PRECEDENT_PLAN_INVALID');
 const ranked=selectionMode==='metadata_ranked',balanced=ranked||selectionMode==='balanced',display=balanced?30:10,detailMax=budgetMode==='six_queries'?6:balanced?8:MAX_DETAIL;
 if(!plan||plan.externalExecutionAllowed!==false||plan.decisionAllowed!==false||!Array.isArray(plan.queries)||plan.queries.length>listMax||!Array.isArray(plan.deferred)||!Array.isArray(plan.limitationPending)||!(reviewedQueries instanceof Set)||!client?.searchCasePage||!client?.getCase)throw Error('PRECEDENT_PLAN_INVALID');
 const seen=new Set();
 for(const q of plan.queries){
  if(!q||!Array.isArray(q.terms)||!q.terms.length||q.terms.some(t=>typeof t!=='string'||!(/^[가-힣 ]{2,40}$/u.test(t.trim())))||!Array.isArray(q.issueIds)||!q.issueIds.length||!['core','limitation','related'].includes(q.purpose))throw Error('PRECEDENT_PLAN_INVALID');
  const k=keyFor(q);if(!reviewedQueries.has(k)||seen.has(k))throw Error('PRECEDENT_QUERY_NOT_REVIEWED');seen.add(k);
 }
 let calls=0;
 const call=async fn=>{if(calls>=MAX_TOTAL)throw Error('LAW_CALL_BUDGET');calls++;return fn()};
 const traces=await Promise.all(plan.queries.map(async(q,i)=>{
  const exact=exactQueries.has(keyFor(q));
  const base={queryId:'Q'+(i+1),issueIds:q.issueIds,purpose:q.purpose,terms:q.terms,page:1,display,court:'all',sort:'ddes',exact,source:'국가법령정보센터'};
  try{
   const r=await call(()=>client.searchCasePage(keyFor(q),{page:1,display,court:'all',sort:'ddes',exact}));
   if(!r||!Array.isArray(r.rows)||!Number.isSafeInteger(r.total)||r.total<0||r.rows.length>display||r.rows.length>r.total)throw Error('LAW_SCHEMA_MISMATCH');
   for(const c of r.rows)identity(c);
   return {...base,status:r.rows.length?'returned':'no_results',total:r.total,hasMore:r.hasMore===true,rows:r.rows,returnedIds:r.rows.map(c=>c.id)};
  }catch(e){return {...base,status:'error',total:null,hasMore:null,rows:[],returnedIds:[],error:safeError(e)}}
 }));
 // Retain search provenance; do not confuse provider sort or multiple query hits with legal relevance.
 const candidates=new Map(),byIdentity=new Map(),conflicts=new Set();
 for(const t of traces)for(const c of t.rows){
  const k=identity(c);
  if(candidates.has(c.id)&&identity(candidates.get(c.id).meta)!==k){conflicts.add(c.id);continue;}
  let canonical=byIdentity.get(k);
  if(!canonical){canonical=c.id;byIdentity.set(k,canonical);candidates.set(canonical,{meta:c,queryIds:new Set(),issueIds:new Set(),purposes:new Set(),aliases:new Set()})}
  const item=candidates.get(canonical);item.queryIds.add(t.queryId);t.issueIds.forEach(x=>item.issueIds.add(x));item.purposes.add(t.purpose);item.aliases.add(c.id);
 }
 // Prefer civil candidates for residential contract disputes; retain unknown case types for review.
 // Date diversity is a sampling heuristic, not a relevance or authority conclusion.
 const queues=traces.map(t=>{
  const rs=balanced?t.rows.filter(c=>!c.caseType||c.caseType==='민사'):t.rows;
  if(!balanced)return rs;
  const supreme=rs.filter(c=>c.court==='대법원'),others=rs.filter(c=>c.court!=='대법원');
  const spread=a=>{const out=[];for(let lo=0,hi=a.length-1;lo<=hi;lo++,hi--){out.push(a[lo]);if(hi!==lo)out.push(a[hi])}return out};
  return [...spread(supreme),...spread(others)];
 });
 const ordered=[],used=new Set();
 const rankedQueues=(ranked||diagnosticComparison)?queues.map((rows,i)=>rankMetadataRows(rows,traces[i].terms,plan.queries[i].question,c=>candidates.get(byIdentity.get(identity(c)))?.queryIds.size??0)):null;
 const comparisonKey=c=>byIdentity.get(identity(c));
 const comparisonEligible=c=>{const item=candidates.get(comparisonKey(c));return !!item&&![...item.aliases].some(id=>conflicts.has(id))};
 const comparison=diagnosticComparison&&balanced?comparisonDiagnostics(queues,rankedQueues,comparisonKey,comparisonEligible,Math.min(detailMax,MAX_TOTAL-calls)):null;
 if(ranked){
  // Title overlap and query coverage are retrieval hints only, not legal relevance.
  const key=x=>byIdentity.get(identity(x.row));
  const eligible=x=>{const item=candidates.get(key(x));return !!item&&![...item.aliases].some(id=>conflicts.has(id))};
  for(const {row:x,queueIndex} of roundRobinUnique(rankedQueues,key,eligible)){
   const item=candidates.get(key(x));
   const {row,index,...signals}=x;
   item.selectionHint={method:'title_overlap_and_query_coverage',queryId:traces[queueIndex].queryId,...signals};
   ordered.push(item);
  }
 }else for(let rank=0;rank<display;rank++){
  for(const rows of queues){const c=rows[rank];if(!c)continue;
   const canonical=byIdentity.get(identity(c)),item=candidates.get(canonical);
   if(!item||used.has(canonical)||[...item.aliases].some(x=>conflicts.has(x)))continue;
   used.add(canonical);ordered.push(item);
  }
 }
 const chosen=ordered.slice(0,Math.min(MAX_DETAIL,detailMax,MAX_TOTAL-calls));
 const followup=followupScreen?{initialIds:chosen.map(x=>x.meta.id),steps:[],method:'reserve_two_detail_calls_for_screening_gaps',decisionAllowed:false}:null;
 const fetchCase=async item=>{

  const base={id:item.meta.id,caseNumber:item.meta.caseNumber,court:item.meta.court,date:normalizedDate(item.meta.date),url:'https://www.law.go.kr/LSW/precInfoP.do?precSeq='+item.meta.id,queryIds:[...item.queryIds],issueIds:[...item.issueIds],purposes:[...item.purposes],aliases:[...item.aliases],...(item.selectionHint?{selectionHint:item.selectionHint}:{}),citationEligible:false};
  try{
   const d=await call(()=>client.getCase(base.id));
   const mismatch=detailMismatch(item.meta,d);
   if(mismatch.length){const e=Error('CASE_IDENTITY_MISMATCH');e.mismatch=mismatch;throw e;}
   return {...base,detailIdentity:{caseNumbers:caseNumbers(d.caseNumber),court:canonicalCourt(d.court),date:normalizedDate(d.date),match:'exact_tokens_and_normalized_court'},status:'retrieved',retrievedAt:new Date().toISOString(),document:{issues:d.issues,summary:d.summary,references:d.references,relatedCases:d.relatedCases,body:d.body},applicability:'not_determined',relevance:'not_evaluated'};
  }catch(e){return {...base,status:'error',error:safeError(e),...(e.mismatch?{mismatchFields:e.mismatch}:{})}}
 };
 const cases=await Promise.all(chosen.map(fetchCase));
 if(followup){
  const issueIds=[...new Set(plan.queries.flatMap(q=>q.issueIds))];
  const gapIds=()=>issueIds.filter(id=>!cases.some(c=>c.status==='retrieved'&&c.issueIds.includes(id)&&followupScreen(id,c)===true));
  while(chosen.length<detailMax&&calls<MAX_TOTAL){
   const before=gapIds();
   const selected=chooseFollowupCandidate(ordered,comparison?.metadataRankedOrder??[],new Set(chosen.map(x=>x.meta.id)),before);
   if(!selected)break;
   chosen.push(selected.item);
   const result=await fetchCase(selected.item);cases.push(result);
   followup.steps.push({caseId:result.id,issueIds:result.issueIds,source:selected.source,gapIssueIdsBefore:before,gapIssueIdsAfter:gapIds(),retrievalStatus:result.status});
  }
  followup.remainingScreeningGapIssueIds=gapIds();
 }else if(balanced){const extra=ordered.slice(chosen.length,Math.min(detailMax,MAX_TOTAL-calls+chosen.length));chosen.push(...extra);cases.push(...await Promise.all(extra.map(fetchCase)))}
 const issueIds=[...new Set([...plan.queries.flatMap(q=>q.issueIds),...plan.deferred.map(d=>d.issueId)])];
 const coverage=issueIds.map(id=>{
  const ts=traces.filter(t=>t.issueIds.includes(id)),ds=cases.filter(c=>c.issueIds.includes(id)&&c.status==='retrieved');
  const limitation=ts.filter(t=>t.purpose==='limitation');
  return {issueId:id,searches:ts.length,successfulSearches:ts.filter(t=>t.status!=='error').length,retrievedCases:ds.length,limitationSearch:limitation.length?limitation.some(t=>t.status!=='error')?'searched_not_evaluated':'error':'not_searched',limitationCandidateRetrieved:ds.some(c=>c.purposes.includes('limitation')),deferred:plan.deferred.find(d=>d.issueId===id)?.reason??null,status:'review_required'};
 });
 return {selectionMode,...(comparison?{selectionComparison:comparison}:{}),...(followup?{adaptiveFollowup:followup}:{}),calls,budget:{max:MAX_TOTAL,listMax,detailMax,unused:MAX_TOTAL-calls},traces:traces.map(({rows,...t})=>t),candidateCount:candidates.size,conflictingIds:[...conflicts],unretrievedCandidateCount:candidates.size-chosen.length,cases,coverage,decisionAllowed:false,notice:ranked?'Search is bounded; title overlap and query coverage are unverified retrieval hints only. No result does not mean safe. Full texts must not be persisted or sent to another provider before privacy review.':'Search is bounded; balanced mode samples civil cases across decision dates, not verified relevance. No result does not mean safe. Full texts are not legally reviewed and must not be persisted or sent to another provider before privacy review.'};
}
module.exports={retrievePrecedents,normalizedDate,detailMismatch,titleSignals,rankMetadataRows,roundRobinUnique,comparisonDiagnostics,chooseFollowupCandidate};
