'use strict';
const {authorize,protect}=require('../lib/private-review-guard');
const {analyzeContract}=require('../lib/private-contract-analysis');
const codes=new Set(['INPUT_INVALID','PRIVACY_REVIEW_REQUIRED','BUDGET_EXHAUSTED','BUDGET_UNAVAILABLE','OPENAI_KEY_NOT_CONFIGURED','AI_MODEL_INVALID','AI_INPUT_INVALID','AI_OUTPUT_INCOMPLETE','AI_OUTPUT_REFUSED','AI_OUTPUT_INVALID','AI_OUTPUT_NOT_JSON','AI_UPSTREAM_TIMEOUT','AI_UPSTREAM_DNS','AI_UPSTREAM_CONNECTION','AI_UPSTREAM_TLS','AI_UPSTREAM_FAILED','ISSUE_SCHEMA_INVALID','ISSUE_QUOTE_MISMATCH','REVIEW_SCHEMA_INVALID','REVIEW_QUOTE_MISMATCH','SEARCH_PLAN_INVALID','SEARCH_QUERY_INVALID','SEARCH_TERM_INVALID','SEARCH_QUERY_DUPLICATE_OR_LONG','SEARCH_ISSUE_OMITTED']);
const categories=new Set(['billing_or_quota','model_access','organization_verification','authentication','output_format','reasoning_config','request_parameter','rate_limit','unknown']);
module.exports=async(req,res)=>{
 protect(res);
 const a=authorize(req);if(a)return res.status(a).json({error:'요청 방식 또는 서비스 실행 환경을 확인해 주세요.'});
 try{return res.status(200).json(await analyzeContract(req.body))}
 catch(e){
  const raw=e?.message,m=codes.has(raw)||/^AI_HTTP_[45]\d{2}$/.test(raw||'')?raw:'INTERNAL_REVIEW_ERROR';
  const stage=['issue_generation','evidence_review'].includes(e?.reviewStage)?e.reviewStage:null;
  const category=categories.has(e?.diagnostic?.category)?e.diagnostic.category:null;
  // Never log the request, source excerpts, API response bodies, keys, or raw error messages.
  console.error(JSON.stringify({event:'contract_analysis_failed',code:m,stage,category,elapsedMs:Number.isFinite(e?.elapsedMs)?e.elapsedMs:null}));
  const status=m==='BUDGET_EXHAUSTED'?429:m==='BUDGET_UNAVAILABLE'?503:['INPUT_INVALID','PRIVACY_REVIEW_REQUIRED'].includes(m)?400:502;
  const error=m==='PRIVACY_REVIEW_REQUIRED'?'개인정보로 보이는 부분이 남아 있어 외부 분석을 중단했어요.':m==='BUDGET_EXHAUSTED'?'분석 사용 한도를 초과했어요.':m==='INPUT_INVALID'?'문서 형식 및 비식별 확인을 확인해 주세요.':m==='AI_UPSTREAM_TIMEOUT'?'AI 응답 시간이 초과되었어요.':category==='billing_or_quota'?'AI 서비스의 사용 가능 잔액 또는 한도를 확인해 주세요.':m==='AI_HTTP_401'||m==='AI_HTTP_403'?'AI 서비스 인증 설정을 확인해 주세요.':'분석을 완료하지 못했어요. 직접 검토 가이드를 이용할 수 있어요.';
  return res.status(status).json({error:error+' (오류 코드: '+m+')',code:m});
 }
};
