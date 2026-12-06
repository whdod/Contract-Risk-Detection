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
  const key=env.GEMINI_API_KEY,model=env.GEMINI_ANALYSIS_MODEL||'gemini-3.8-flash';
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
  usage={input:d.usage?.input_tokens??null,output:d.usage?.output_tokens??null,total:d.usage?.total_tokens??null};
 }else if(provider==='gemini'){
  const c=d?.candidates?.[0];
  if(c?.finishReason!=='STOP'||!Array.isArray(c.content?.parts))throw Error('AI_OUTPUT_INCOMPLETE');
  raw=c.content.parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');model=d.modelVersion;
  usage={input:d.usageMetadata?.promptTokenCount??null,output:d.usageMetadata?.candidatesTokenCount??null,total:d.usageMetadata?.totalTokenCount??null};
 }else throw Error('AI_PROVIDER_INVALID');
 if(typeof raw!=='string'||!raw.trim()||raw.length>100000)throw Error('AI_OUTPUT_INVALID');
 let value;try{value=JSON.parse(raw)}catch{throw Error('AI_OUTPUT_NOT_JSON')}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('AI_OUTPUT_INVALID');
 return {value,model:typeof model==='string'?model:null,usage};
}
async function generateSyntheticJson({provider,system,input,env=process.env,transport=fetch}){
 const req=buildRequest(provider,system,input,env);const start=Date.now();
 let res;try{res=await transport(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(req.body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(45000)})}catch{throw Error('AI_UPSTREAM_FAILED')}
 if(!res.ok)throw Error('AI_HTTP_'+res.status);
 let d;try{d=await res.json()}catch{throw Error('AI_OUTPUT_NOT_JSON')}
 return {...parseResponse(provider,d),requestedModel:req.model,ms:Date.now()-start};
}
module.exports={buildRequest,parseResponse,generateSyntheticJson};
