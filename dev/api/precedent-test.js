'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {createLawClient}=require('../lib/law-api');
const {validateIssuePlan,validateSearchPlan}=require('../lib/legal-issue-plan');
const {retrievePrecedents}=require('../lib/precedent-retrieval');
const hash=s=>createHash('sha256').update(s).digest();
let times=[];
const contract={syntheticConfirmed:true,clauses:[{id:'S1',kind:'special',text:'임차인은 계약기간 중 발생하는 모든 시설 수리비를 부담한다.'}]};
const draft={policyVersion:'0.2-draft',clauseCoverage:[{clauseId:'S1',status:'issue_found',reason:'수선 부담의 범위가 포괄적임',issueIds:['I1']}],issues:[{id:'I1',tracks:['A'],riskTypes:['repairs'],lenses:['validity','interpretation','applicability'],anchors:[{clauseId:'S1',quote:'모든 시설 수리비를 부담한다'}],connection:null,question:'포괄적 수선비 부담 약정이 적용되는 범위와 예외는 무엇인가?',obligationOrRight:'시설 수리비 부담',contractCondition:'계약기간 중 발생하는 수리',statedConsequence:null,unknownFacts:['수리 규모','고장 원인','수선 범위의 별도 합의 여부'],referenceDifference:null,searchNeeded:true}]};
const plan={queries:[{issueIds:['I1'],purpose:'core',terms:['수선의무'],question:'임대인의 수선의무에 관한 판례는 무엇인가?'},{issueIds:['I1'],purpose:'limitation',terms:['수선의무 면제'],question:'수선의무 면제 약정의 범위와 한계는 무엇인가?'}],deferred:[]};
// Fixed synthetic fixture, no arbitrary request text or user-supplied allowlist.
const reviewed=new Set(['수선의무','수선의무 면제']);
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,error)=>res.status(status).json({error});
 if(req.method!=='POST')return fail(405,'POST_ONLY');
 const access=process.env.OCR_TEST_ACCESS_CODE,supplied=req.headers['x-ocr-test-code'];
 if(!access||access.length<20)return fail(503,'TEST_ACCESS_NOT_CONFIGURED');
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'INVALID_ACCESS_CODE');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
 const now=Date.now();times=times.filter(t=>now-t<60000);if(times.length>=2)return fail(429,'TEST_RATE_LIMIT');times.push(now);
 if(!process.env.LAW_API_OC)return fail(503,'LAW_API_NOT_CONFIGURED');
 try{
  const checked=validateIssuePlan(contract,draft),search=validateSearchPlan(checked,plan);
  const result=await retrievePrecedents({plan:search,client:createLawClient({oc:process.env.LAW_API_OC}),reviewedQueries:reviewed});
  const cases=result.cases.map(({document,...c})=>({...c,bodyLength:document?.body?.length??0,hasIssues:typeof document?.issues==='string'&&!!document.issues.trim(),hasSummary:typeof document?.summary==='string'&&!!document.summary.trim()}));
  const ok=result.traces.every(t=>t.status!=='error')&&cases.some(c=>c.status==='retrieved')&&cases.every(c=>c.status==='retrieved')&&!result.conflictingIds.length;
  return res.status(ok?200:502).json({...result,cases,status:ok?'pass':'review_required',ms:Date.now()-now,fixture:'가상 수선비 부담 특약',note:'검색 연결 검증이며 판례 관련성과 적용 가능성은 미평가. 원문은 반환하거나 저장하지 않음.'});
 }catch(e){return fail(502,'PRECEDENT_TEST_FAILED')}
};
