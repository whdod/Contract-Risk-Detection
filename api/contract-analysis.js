'use strict';
const {authorize,protect}=require('../lib/private-review-guard');
const {analyzeContract}=require('../lib/private-contract-analysis');
module.exports=async(req,res)=>{
 protect(res);
 const a=authorize(req);if(a)return res.status(a).json({error:'접근 코드 또는 실행 환경을 확인해 주세요.'});
 try{return res.status(200).json(await analyzeContract(req.body))}
 catch(e){const m=e.message;return res.status(m==='BUDGET_EXHAUSTED'?429:m==='BUDGET_UNAVAILABLE'?503:['INPUT_INVALID','PRIVACY_REVIEW_REQUIRED'].includes(m)?400:502).json({error:m==='PRIVACY_REVIEW_REQUIRED'?'개인정보로 보이는 부분이 남아 있어 외부 분석을 중단했어요.':m==='BUDGET_EXHAUSTED'?'분석 사용 한도를 초과했어요.':m==='INPUT_INVALID'?'문서 형식 및 비식별 확인을 확인해 주세요.':'분석을 완료하지 못했어요. 직접 검토 가이드를 이용하거나 다시 시도해 주세요.'})}
};
