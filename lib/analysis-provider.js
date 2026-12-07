'use strict';
// Server-only, deliberately restricted to server-owned synthetic fixture prompts.
// JSON mode + local strict validators; not a guarantee of semantic correctness.
function buildRequest(provider,system,input,env){
 if(typeof system!=='string'||typeof input!=='string'||system.length+input.length>60000)throw Error('AI_INPUT_INVALID');
 if(provider==='openai'){
  const key=env.OPENAI_API_KEY,model=env.OPENAI_ANALYSIS_MODEL||'gpt-4.1-mini';
  if(!key)throw Error('OPENAI_KEY_NOT_CONFIGURED');
  if(!/^gpt-[A-Za-z0-9.\-]+$/.test(model))throw Error('AI_MODEL_INVALID');
  return {url:'https://api.openai.com/v1/responses',model,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:{model,store:false,instructions:system,input,max_output_tokens:6000,text:{format:{type:'json_object'}}}};
 }
 if(provider==='gemini'){
  const key=env.GEMINI_API_KEY,model=env.GEMINI_ANALYSIS_MODEL||'gemini-3.5-flash-lite';
  if(!key)throw Error('GEMINI_KEY_NOT_CONFIGURED');
  if(!/^gemini-[A-Za-z0-9.\-]+$/.test(model))throw Error('AI_MODEL_INVALID');
  return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',model,headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:{systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:input}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:6000}}};
 }
 throw Error('AI_PROVIDER_INVALID');
}
function parseResponse(provider,d){
 let raw,model,usage;
 if(provider==='openai'){
  if(d?.status!=='completed'||!Array.isArray(d.output))throw Error('AI_OUTPUT_INCOMPLETE');
  const items=d.output.filter(x=>x.type==='message').flatMap(x=>x.content||[]);
  if(items.some(x=>x.type==='refusal'))throw Error('AI_OUTPUT_REFUSED');
  raw=items.filter(x=>x.type==='output_text').map(x=>x.text).join('');model=d.model;
  usage={input:d.usage?.input_tokens??null,output:d.usage?.output_tokens??null,total:d.usage?.total_tokens??null,reasoning:d.usage?.output_tokens_details?.reasoning_tokens??null,cachedInput:d.usage?.input_tokens_details?.cached_tokens??null};
 }else if(provider==='gemini'){
  const c=d?.candidates?.[0];
  if(c?.finishReason!=='STOP'||!Array.isArray(c.content?.parts))throw Error('AI_OUTPUT_INCOMPLETE');
  raw=c.content.parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');model=d.modelVersion;
  usage={input:d.usageMetadata?.promptTokenCount??null,output:d.usageMetadata?.candidatesTokenCount??null,total:d.usageMetadata?.totalTokenCount??null};
 }else throw Error('AI_PROVIDER_INVALID');
 const outputError=(code,category)=>{const e=Error(code);e.diagnostic={category,outputChars:typeof raw==='string'?raw.length:0};return e};
 if(typeof raw!=='string'||!raw.trim())throw outputError('AI_OUTPUT_INVALID','empty_output');
 if(raw.length>100000)throw outputError('AI_OUTPUT_INVALID','output_too_large');
 let value;try{value=JSON.parse(raw)}catch{throw outputError('AI_OUTPUT_NOT_JSON','invalid_json')}
 if(!value||typeof value!=='object'||Array.isArray(value))throw outputError('AI_OUTPUT_INVALID',Array.isArray(value)?'array_instead_of_object':'non_object_output');
 return {value,model:typeof model==='string'?model:null,usage};
}
function classifyTransportError(e){
 const name=String(e?.name||''),cause=String(e?.cause?.code||e?.code||'');
 if(name==='TimeoutError'||name==='AbortError'||['UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','ETIMEDOUT'].includes(cause))return 'AI_UPSTREAM_TIMEOUT';
 if(['ENOTFOUND','EAI_AGAIN'].includes(cause))return 'AI_UPSTREAM_DNS';
 if(['UND_ERR_CONNECT_TIMEOUT','ECONNREFUSED','ECONNRESET','UND_ERR_SOCKET'].includes(cause))return 'AI_UPSTREAM_CONNECTION';
 if(['CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID'].includes(cause))return 'AI_UPSTREAM_TLS';
 return 'AI_UPSTREAM_FAILED';
}
async function checkGeminiModel({env=process.env,transport=fetch}={}){
 const req=buildRequest('gemini','JSON','test',env);
 const start=Date.now();
 const url='https://generativelanguage.googleapis.com/v1beta/models/'+req.model;
 let res;try{res=await transport(url,{method:'GET',headers:{'x-goog-api-key':req.headers['x-goog-api-key']},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})}catch(e){const x=Error(classifyTransportError(e));x.elapsedMs=Date.now()-start;throw x}
 if(!res.ok){const x=Error('AI_HTTP_'+res.status);x.elapsedMs=Date.now()-start;throw x}
 const d=await res.json();
 if(d?.name!=='models/'+req.model||!Array.isArray(d.supportedGenerationMethods))throw Error('AI_MODEL_METADATA_INVALID');
 return {model:req.model,generationSupported:d.supportedGenerationMethods.includes('generateContent'),ms:Date.now()-start};
}
async function pingGemini({env=process.env,transport=fetch}={}){
 const req=buildRequest('gemini','JSON','test',env),start=Date.now();
 // Minimal plain-text generation, without JSON mode or system instructions.
 const payload={contents:[{parts:[{text:'Reply with OK only.'}]}],generationConfig:{maxOutputTokens:256,thinkingConfig:{thinkingLevel:req.model==='gemini-3.5-flash-lite'?'MINIMAL':'LOW'}}};
 let phase='headers';
 try{
  const res=await transport(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(payload),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('AI_HTTP_'+res.status);
  phase='body';
  const d=await res.json(),c=d?.candidates?.[0];
  const output=(c?.content?.parts??[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('').trim();
  if(c?.finishReason!=='STOP')throw Error('AI_OUTPUT_INCOMPLETE');
  return {ok:output==='OK',model:d.modelVersion??req.model,ms:Date.now()-start,usage:{input:d.usageMetadata?.promptTokenCount??null,output:d.usageMetadata?.candidatesTokenCount??null,thinking:d.usageMetadata?.thoughtsTokenCount??null,total:d.usageMetadata?.totalTokenCount??null}};
 }catch(e){
  const code=/^AI_(HTTP_\d{3}|OUTPUT_INCOMPLETE)$/.test(e.message)?e.message:classifyTransportError(e);
  const x=Error(code);x.elapsedMs=Date.now()-start;x.phase=phase;throw x;
 }
}
function strictSchema(node){
 if(Array.isArray(node))return node.map(strictSchema);
 if(!node||typeof node!=='object')return node;
 const result=Object.fromEntries(Object.entries(node).map(([k,v])=>[k,strictSchema(v)]));
 if(node.type==='object')result.additionalProperties=false;
 return result;
}
function openaiErrorDiagnostic(err){
 const allowedCodes=['invalid_request_error','invalid_api_key','insufficient_quota','model_not_found','unsupported_parameter','unsupported_value','invalid_value','invalid_json_schema','missing_required_parameter','rate_limit_exceeded','billing_hard_limit_reached','permission_denied','organization_verification_required','model_not_available','invalid_parameter','invalid_model','context_length_exceeded','invalid_prompt','server_error'];
 const code=allowedCodes.includes(err?.code)?err.code:null,type=allowedCodes.includes(err?.type)?err.type:null;
 const params=['model','reasoning','reasoning.effort','store','input','instructions','max_output_tokens','text','text.format','text.format.type','text.format.schema','text.format.name','text.format.strict','temperature','top_p','service_tier'];
 const param=params.includes(err?.param)?err.param:null;
 const msg=typeof err?.message==='string'?err.message:'';
 let category='unknown';
 if(code==='insufficient_quota'||code==='billing_hard_limit_reached'||/billing|credit balance|insufficient quota/i.test(msg))category='billing_or_quota';
 else if(code==='model_not_found'||code==='model_not_available'||param==='model'||/model.{0,80}(not found|not exist|not have access|not available)|access to.{0,40}model/i.test(msg))category='model_access';
 else if(/verif.{0,50}organization|organization.{0,50}verif/i.test(msg)||code==='organization_verification_required')category='organization_verification';
 else if(/permission|api.?key|credential/i.test(msg)||code==='permission_denied'||code==='invalid_api_key')category='authentication';
 else if(code==='invalid_json_schema'||param?.startsWith('text.format')||/json.schema|response.format|text.format/i.test(msg))category='output_format';
 else if(param?.startsWith('reasoning')||/reasoning.effort|reasoning effort/i.test(msg))category='reasoning_config';
 else if(code==='unsupported_parameter'||code==='unsupported_value'||param||/unsupported (parameter|value)/i.test(msg))category='request_parameter';
 else if(code==='rate_limit_exceeded')category='rate_limit';
 return {category,code,type,param};
}
async function safeUpstreamDiagnostic(res,provider){
 // Do not return raw provider messages: they can contain request text or credentials.
 try{
  const d=await res.json(),err=d?.error;
  if(provider==='openai')return openaiErrorDiagnostic(err);
  const status=typeof err?.status==='string'&&/^[A-Z_]{1,50}$/.test(err.status)?err.status:null;
  const msg=typeof err?.message==='string'?err.message:'';
  let category='unknown';
  if(/too many states|too much branching|schema.{0,80}(complex|large)|constraint.{0,80}(states|branch)|grammar|complexity/i.test(msg))category='schema_complexity';
  else if(/response.?json.?schema|response.?schema|schema|propertyOrdering/i.test(msg))category='schema_invalid';
  else if(/thinking|generation.?config|max.?output.?tokens/i.test(msg))category='generation_config';
  else if(/api.?key|credential|permission/i.test(msg))category='authentication';
  else if(/quota|rate limit|resource exhausted/i.test(msg))category='quota';
  const fields=(Array.isArray(err?.details)?err.details:[]).flatMap(x=>Array.isArray(x?.fieldViolations)?x.fieldViolations:[]).map(x=>x?.field).filter(x=>typeof x==='string'&&/^(?:generation_config|generationConfig|response_json_schema|responseJsonSchema)(?:[.\[\]0-9A-Za-z_]{0,180})$/.test(x)).slice(0,5);
  return {status,category,fields};
 }catch{return {status:null,category:'unknown',fields:[]}}
}
async function generateSyntheticJson({provider,system,input,responseSchema,env=process.env,transport=fetch,timeoutMs=35000,strictOpenaiDispute=false}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>50000)throw Error('AI_TIMEOUT_CONFIG_INVALID');
 const req=buildRequest(provider,system,input,env);const start=Date.now();
 if(provider==='openai'&&strictOpenaiDispute&&req.model==='gpt-6.2-sol'&&responseSchema){
  req.body.reasoning={effort:'low'};
  req.body.text={format:{type:'json_schema',name:'dispute_assessment',strict:true,schema:strictSchema(responseSchema)}};
 }
 if(provider==='gemini'&&responseSchema)req.body.generationConfig.responseJsonSchema=responseSchema;
 if(provider==='gemini'&&['gemini-3.8-flash','gemini-3.5-flash-lite'].includes(req.model))req.body.generationConfig.thinkingConfig={thinkingLevel:'LOW'};
 let res;try{res=await transport(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(req.body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(timeoutMs)})}catch(e){const x=Error(classifyTransportError(e));x.elapsedMs=Date.now()-start;x.phase='headers';x.diagnostic={timeoutMs};throw x}
 if(!res.ok){const x=Error('AI_HTTP_'+res.status);x.elapsedMs=Date.now()-start;x.phase='headers';if(res.status===400||provider==='openai')x.diagnostic=await safeUpstreamDiagnostic(res,provider);throw x}
 let d;try{d=await res.json()}catch(e){const x=Error(e instanceof SyntaxError?'AI_OUTPUT_NOT_JSON':classifyTransportError(e));x.elapsedMs=Date.now()-start;x.phase='body';x.diagnostic={timeoutMs};throw x}
 try{return {...parseResponse(provider,d),requestedModel:req.model,ms:Date.now()-start}}catch(e){e.elapsedMs=Date.now()-start;e.phase='parse';throw e}
}
module.exports={buildRequest,parseResponse,generateSyntheticJson,checkGeminiModel,classifyTransportError,pingGemini,safeUpstreamDiagnostic};
