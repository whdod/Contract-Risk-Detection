'use strict';
const assert=require('node:assert/strict');
const {generateSyntheticJson,safeUpstreamDiagnostic}=require('../lib/analysis-provider');
const {disputeFixture}=require('../lib/dispute-fixtures');
(async()=>{
 const env={OPENAI_API_KEY:'dummy-test-key',OPENAI_ANALYSIS_MODEL:'gpt-6.2-sol'};
 const fixture=disputeFixture();
 let calls=0;
 const transport=async(url,opts)=>{
  calls++;const body=JSON.parse(opts.body);
  assert.equal(body.model,'gpt-6.2-sol');assert.equal(body.store,false);
  assert.equal(body.max_output_tokens,6000);assert.equal(body.reasoning.effort,'low');
  assert.equal(body.text.format.type,'json_schema');assert.equal(body.text.format.strict,true);
  const visit=s=>{if(!s||typeof s!=='object')return;if(s.type==='object')assert.equal(s.additionalProperties,false);Object.values(s).forEach(visit)};
  visit(body.text.format.schema);assert.equal(fixture.responseSchema.additionalProperties,undefined);
  return {ok:false,status:400,json:async()=>({error:{code:'unsupported_value',type:'invalid_request_error',param:'reasoning.effort',message:'fake secret should not be echoed'}})};
 };
 await assert.rejects(()=>generateSyntheticJson({provider:'openai',...fixture,env,transport,strictOpenaiDispute:true}),e=>e.message==='AI_HTTP_400'&&e.diagnostic.category==='reasoning_config'&&e.diagnostic.param==='reasoning.effort'&&!JSON.stringify(e.diagnostic).includes('fake secret'));
 assert.equal(calls,1);
 const d=await safeUpstreamDiagnostic({json:async()=>({error:{code:'model_not_found',param:'model',message:'fake secret'}})},'openai');assert.equal(d.category,'model_access');
 const unknown=await safeUpstreamDiagnostic({json:async()=>({error:{code:'fake secret',param:'fake secret',message:'fake secret'}})},'openai');assert.equal(unknown.code,null);assert.equal(unknown.param,null);
})().catch(e=>{console.error(e);process.exitCode=1});
