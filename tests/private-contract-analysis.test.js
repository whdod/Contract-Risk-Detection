'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeContract,normalizeInput}=require('../lib/private-contract-analysis');
const {authorize}=require('../lib/private-review-guard');
test('public review requires same-origin JSON POST and pre-redacted consent',()=>{
 const headers={origin:'https://contract-risk-detection.vercel.app','content-type':'application/json','sec-fetch-site':'same-origin'};
 assert.equal(authorize({method:'POST',headers},{}),0);
 assert.equal(authorize({method:'POST',headers:{...headers,origin:'https://example.com'}},{}),403);
 assert.equal(authorize({method:'POST',headers:{...headers,'sec-fetch-site':'cross-site'}},{}),403);
 assert.equal(authorize({method:'GET',headers},{}),405);
 assert.equal(authorize({method:'POST',headers:{...headers,'content-type':'text/plain'}},{}),415);
 assert.throws(()=>normalizeInput({general:'성명: 홍길동',special:'',redactedConfirmed:true,externalConsent:true}));
});
test('document-specific analysis with bounded mock dependencies',async()=>{
 let calls=0,charges=0;
 const result=await analyzeContract({general:'제1조 보증금은 일천만원이다.',special:'1. 입주 후 전입신고를 하지 않는다.',redactedConfirmed:true,externalConsent:true},{
 charge:async()=>{charges++},
 generate:async({input})=>{calls++;assert.ok(!input.includes('비공개 판결문'));return {value:calls===1?{issues:[{id:'I1',type:'registration',anchors:[{clauseId:'C2',quote:'입주 후 전입신고를 하지 않는다.'}],question:'전입신고 제한 이유는?'}]}:{reviews:[{issueId:'I1',explanation:'신고 제한을 확인하세요.',question:'제한 이유가 있나요?',unknownFacts:['실제 계약 조건'],citations:[{id:'S17',quote:'주택의 인도'}]}]}}},
 direct:async()=>[{riskTypeId:'registration',officialCandidates:[{chunkId:17,title:'주택임대차보호법',reference:'제3조',url:'https://www.law.go.kr/example',text:'주택의 인도',citationEligible:false}]}],
 search:async()=>({results:[{chunk_id:17}]}),
 retrieve:async({plan})=>{assert.equal(plan.queries.length,2);return {cases:[{id:'1',status:'retrieved',issueIds:['I1'],url:'https://www.law.go.kr/LSW/precInfoP.do?precSeq=1',caseNumber:'가상 사건',court:'법원',document:{body:'비공개 판결문 전입신고'}}],traces:[{status:'returned'}]}},
 clientFactory:()=>({})
 });
 assert.equal(calls,2);assert.equal(charges,2);assert.equal(result.reviews[0].statutes[0].quote,'주택의 인도');assert.equal(result.reviews[0].cases.length,1);assert.equal(result.reviews[0].legalDecisionAllowed,false);assert.equal(result.coverage.clauseCount,2);assert.equal(result.coverage.anchoredClauseCount,1);
});
