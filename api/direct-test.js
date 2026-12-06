'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {retrieveDirect}=require('../lib/direct-retrieval');
const hash=s=>createHash('sha256').update(s).digest();
let times=[];
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,error)=>res.status(status).json({error});
 if(req.method!=='POST')return fail(405,'POST_ONLY');
 const access=process.env.OCR_TEST_ACCESS_CODE, supplied=req.headers['x-ocr-test-code'];
 if(!access||access.length<20)return fail(503,'TEST_ACCESS_NOT_CONFIGURED');
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'INVALID_ACCESS_CODE');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
 const now=Date.now();times=times.filter(t=>now-t<60000);if(times.length>=6)return fail(429,'TEST_RATE_LIMIT');times.push(now);
 try{
  const packets=await retrieveDirect();
  const summary=packets.map(p=>({riskTypeId:p.riskTypeId,name:p.policy.name,policyVersion:p.policy.policy_version,policyStatus:p.policy.policy_status,questions:p.policy.analysis_questions.length,officialCandidates:p.officialCandidates.length,approvedEvidence:p.approvedEvidence.length,searchLeads:p.searchLeads.length,referenceDrafts:p.referenceDrafts.length,readiness:p.readiness,decisionAllowed:p.decisionAllowed,sources:p.officialCandidates.map(e=>({chunkId:e.chunkId,law:e.title,article:e.reference,title:e.articleTitle,relation:e.relation,freshness:e.freshness,chars:e.text.length,citationEligible:e.citationEligible}))}));
  const sample=packets.find(p=>p.riskTypeId==='repairs');
  return res.status(200).json({status:'pass',ms:Date.now()-now,riskTypes:packets.length,uniqueArticles:new Set(packets.flatMap(p=>p.officialCandidates.map(e=>e.chunkId))).size,candidateMappings:packets.reduce((n,p)=>n+p.officialCandidates.length,0),approvedMappings:packets.reduce((n,p)=>n+p.approvedEvidence.length,0),summary,sample:{name:sample.policy.name,questions:sample.policy.analysis_questions,law:sample.officialCandidates.find(e=>e.chunkId===16)??null,searchLeads:sample.searchLeads},notice:'직접 검색 연결 테스트. 미승인 근거는 확정 판단에 사용할 수 없으며 실제 계약 적용 여부는 별도 검증합니다.'});
 }catch(e){return fail(502,/^DB_HTTP_\d{3}$/.test(e.message)||['DB_KEY_NOT_CONFIGURED','DIRECT_POLICY_COVERAGE','DIRECT_SCHEMA_MISMATCH','DIRECT_DUPLICATE'].includes(e.message)?e.message:'DIRECT_RETRIEVAL_FAILED')}
};
