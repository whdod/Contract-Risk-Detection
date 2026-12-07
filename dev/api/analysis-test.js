'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {generateSyntheticJson,checkGeminiModel,pingGemini}=require('../lib/analysis-provider');
const {fixture,validateFixtureOutput}=require('../lib/analysis-fixtures');
const {priorityFixture,validatePriorityFixture}=require('../lib/risk-priority-fixtures');
const {disputeFixture,validateDisputeFixture}=require('../lib/dispute-fixtures');
const {generalizationFixture,validateGeneralization}=require('../lib/generalization-fixtures');
const {hypothesisFixture,validateHypothesis}=require('../lib/hypothesis-fixtures');
const {runHypothesisSearch}=require('../lib/hypothesis-search-test');
const {runPipelineReplay}=require('../lib/analysis-replay');
const {runSearchQuality}=require('../lib/search-quality-test');
const {runExpandedSearch,runEvidenceScreen,runAdaptiveEvidenceScreen}=require('../lib/expanded-search-test');
const hash=s=>createHash('sha256').update(s).digest();
let times=[];
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,error)=>res.status(status).json({error,decisionAllowed:false});
 if(req.method!=='POST')return fail(405,'POST_ONLY');
 const access=process.env.OCR_TEST_ACCESS_CODE,supplied=req.headers['x-ocr-test-code'];
 if(!access||access.length<20)return fail(503,'TEST_ACCESS_NOT_CONFIGURED');
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'INVALID_ACCESS_CODE');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
 const b=req.body;if(!b||Object.keys(b).length!==2||!['openai','gemini'].includes(b.provider)||!['connection','ping','issue','evaluation','scenario','priority','search','search_expanded','evidence_screen','evidence_adaptive','dispute','dispute_flash','generalization','hypothesis','hypothesis_search','pipeline_replay'].includes(b.stage)||(['connection','ping','priority','search','search_expanded','evidence_screen','evidence_adaptive','dispute_flash'].includes(b.stage)&&b.provider!=='gemini'))return fail(400,'INVALID_TEST_OPTIONS');
 if(['generalization','hypothesis'].includes(b.stage)&&(b.provider!=='openai'||process.env.OPENAI_ANALYSIS_MODEL!=='gpt-6.2-sol'))return fail(400,'SELECTED_TEST_REQUIRES_SOL');
 const now=Date.now();times=times.filter(t=>now-t<60000);if(times.length>=6)return fail(429,'TEST_RATE_LIMIT');times.push(now);
 try{
  if(b.stage==='connection'){
   const r=await checkGeminiModel();return res.status(200).json({status:'metadata_pass',provider:b.provider,stage:b.stage,...r,decisionAllowed:false,notice:'모델 조회 성공은 생성 호출 성공을 보장하지 않음.'});
  }
  if(b.stage==='ping'){
   const r=await pingGemini();
   const ok=r.ok;
   return res.status(ok?200:422).json({status:ok?'ping_pass':'ping_unexpected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,decisionAllowed:false});
  }
  if(b.stage==='evidence_adaptive'){
   try{const r=await runAdaptiveEvidenceScreen();return res.status(200).json({...r,provider:b.provider,stage:b.stage})}catch{return fail(502,'ADAPTIVE_EVIDENCE_SCREEN_FAILED')}
  }
  if(b.stage==='evidence_screen'){
   try{const r=await runEvidenceScreen();return res.status(200).json({...r,provider:b.provider,stage:b.stage})}catch{return fail(502,'EVIDENCE_SCREEN_TEST_FAILED')}
  }
  if(b.stage==='search_expanded'){
   try{const r=await runExpandedSearch();return res.status(200).json({...r,provider:b.provider,stage:b.stage})}catch{return fail(502,'EXPANDED_SEARCH_TEST_FAILED')}
  }
  if(b.stage==='search'){
   try{const r=await runSearchQuality();return res.status(200).json({...r,provider:b.provider,stage:b.stage})}
   catch(e){return res.status(502).json({error:/^(DB_HTTP_\d{3}|DB_KEY_NOT_CONFIGURED|LAW_API_NOT_CONFIGURED|DIRECT_[A-Z_]+|PRECEDENT_[A-Z_]+)$/.test(e.message)?e.message:'SEARCH_QUALITY_TEST_FAILED',decisionAllowed:false})}
  }
  if(b.stage==='pipeline_replay'){
   try{return res.status(200).json({...runPipelineReplay(),provider:'none',stage:b.stage})}catch{return fail(502,'PIPELINE_REPLAY_FAILED')}
  }
  if(b.stage==='hypothesis_search'){
   try{const r=await runHypothesisSearch();return res.status(200).json({...r,provider:'none',stage:b.stage})}catch{return fail(502,'HYPOTHESIS_SEARCH_FAILED')}
  }
  if(b.stage==='hypothesis'){
   const r=await generateSyntheticJson({provider:'openai',...hypothesisFixture(),timeoutMs:50000,strictOpenaiDispute:true});
   let checked;try{checked=validateHypothesis(r.value)}catch(e){return res.status(422).json({status:'schema_rejected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,error:'HYPOTHESIS_SCHEMA_INVALID',diagnostic:e.message==='HYPOTHESIS_SCHEMA_INVALID'?e.diagnostic:{code:'INTERNAL_VALIDATOR_ERROR'},decisionAllowed:false,displayAllowed:false})}
   return res.status(200).json({status:'schema_pass',qualityStatus:Object.values(checked.qualityChecks).every(Boolean)?'fixture_checks_pass':'fixture_checks_failed',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,...checked});
  }
  if(b.stage==='generalization'){
   const r=await generateSyntheticJson({provider:'openai',...generalizationFixture(),timeoutMs:50000,strictOpenaiDispute:true});
   let checked;try{checked=validateGeneralization(r.value)}catch(e){return res.status(422).json({status:'schema_rejected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,error:'GENERALIZATION_SCHEMA_INVALID',diagnostic:e.message==='GENERALIZATION_SCHEMA_INVALID'?e.diagnostic:{code:'INTERNAL_VALIDATOR_ERROR'},decisionAllowed:false,displayAllowed:false})}
   return res.status(200).json({status:'schema_pass',qualityStatus:Object.values(checked.qualityChecks).every(Boolean)?'fixture_checks_pass':'fixture_checks_failed',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,...checked});
  }
  if(b.stage==='dispute'||b.stage==='dispute_flash'){
   // Fixed server-side model override for this protected synthetic comparison only.
   const comparisonEnv=b.stage==='dispute_flash'?{GEMINI_API_KEY:process.env.GEMINI_API_KEY,GEMINI_ANALYSIS_MODEL:'gemini-3.8-flash'}:process.env;
   const r=await generateSyntheticJson({provider:b.provider,...disputeFixture(),env:comparisonEnv,timeoutMs:b.stage==='dispute_flash'||b.provider==='openai'?50000:35000,strictOpenaiDispute:b.provider==='openai'});
   let checked;try{checked=validateDisputeFixture(r.value)}catch(e){return res.status(422).json({status:'schema_rejected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,error:'DISPUTE_SCHEMA_INVALID',diagnostic:e.message==='DISPUTE_SCHEMA_INVALID'?(e.diagnostic??{code:'UNKNOWN_VALIDATION_ERROR'}):{code:'INTERNAL_VALIDATOR_ERROR'},decisionAllowed:false,displayAllowed:false})}
   return res.status(200).json({status:'schema_pass',qualityStatus:Object.values(checked.qualityChecks).every(Boolean)?'fixture_checks_pass':'fixture_checks_failed',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,...checked});
  }
  if(b.stage==='priority'){
   const r=await generateSyntheticJson({provider:'gemini',...priorityFixture()});
   let checked;try{checked=validatePriorityFixture(r.value)}catch(e){return res.status(422).json({status:'schema_rejected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,error:/^PRIORITY_[A-Z_]+$/.test(e.message)?e.message:'VALIDATION_FAILED',decisionAllowed:false})}
   return res.status(200).json({status:'schema_pass',qualityStatus:Object.values(checked.qualityChecks).every(x=>x===true)?'fixture_checks_pass':'fixture_checks_failed',qualityChecks:checked.qualityChecks,provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,details:checked,decisionAllowed:false,notice:'가상 후보 비교 시험. 실제 검색/법적 근거 또는 발생 확률 검증이 아님.'});
  }
  const p=fixture(b.stage),r=await generateSyntheticJson({provider:b.provider,...p});
  let checked;try{checked=validateFixtureOutput(b.stage,r.value)}catch(e){return res.status(422).json({status:'schema_rejected',provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,error:/^(ISSUE|SEARCH|EVALUATION|SCENARIO|AI_FIXTURE)_[A-Z_]+$/.test(e.message)?e.message:'VALIDATION_FAILED',decisionAllowed:false})}
  const o=checked.observations;
  const qualityChecks=b.stage==='issue'?{singleIssue:o.singleIssueFound,combinedIssue:o.combinedIssueFound,coreQueriesComplete:o.corePending.length===0&&checked.search.deferred.length===0,exceptionQueriesComplete:o.limitationPending.length===0&&checked.search.deferred.length===0}:b.stage==='evaluation'?{mainCaseDirect:o.directCandidateFound,exceptionIdentified:o.limitationFound,unrelatedExcluded:o.unrelatedExcluded,materialDifferenceRecognized:o.materialDifferenceRecognized,mainNotRankedBelowException:o.mainNotRankedBelowException}:{combinedDraft:o.combinedDraftFound,publicationBlocked:o.allDraftsBlocked};
  const qualityPass=Object.values(qualityChecks).every(x=>x===true);
  return res.status(200).json({status:'schema_pass',qualityStatus:qualityPass?'fixture_checks_pass':'fixture_checks_failed',qualityChecks,provider:b.provider,stage:b.stage,model:r.model??r.requestedModel,ms:r.ms,usage:r.usage,observations:o,details:checked,decisionAllowed:false,notice:'가상 데이터 기반 구조 시험. 실제 판례 검색/법률 해석 정확도 또는 전문가 검증을 의미하지 않음.'});
 }catch(e){return res.status(502).json({error:/^(AI_[A-Z_]+|AI_HTTP_\d{3}|OPENAI_KEY_NOT_CONFIGURED|GEMINI_KEY_NOT_CONFIGURED)$/.test(e.message)?e.message:'AI_TEST_FAILED',provider:b.provider,stage:b.stage,elapsedMs:Number.isFinite(e.elapsedMs)?e.elapsedMs:Date.now()-now,phase:e.phase??null,diagnostic:e.diagnostic??null,decisionAllowed:false})}
};
