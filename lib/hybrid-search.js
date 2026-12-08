'use strict';
const {hybridRank}=require('./sparse-hybrid-search');
const MODEL='text-embedding-3-small',DIM=1536;
const BASE='https://chlgrnmszitswdamgbra.supabase.co/rest/v1/';
function validateVector(v){if(!Array.isArray(v)||v.length!==DIM||v.some(x=>typeof x!=='number'||!Number.isFinite(x))||!v.some(x=>x!==0))throw Error('EMBEDDING_INVALID_VECTOR');return v;}
async function db(path,{body,prefer,transport=fetch,key=process.env.SUPABASE_SECRET_KEY}={}){
 if(!key?.startsWith('sb_secret_'))throw Error('DB_KEY_NOT_CONFIGURED');
 const res=await transport(BASE+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('DB_HTTP_'+res.status);
 if(prefer?.includes('return=minimal'))return null;
 return res.json();
}
async function embedTexts(inputs,{key=process.env.OPENAI_API_KEY,transport=fetch}={}){
 if(!key)throw Error('OPENAI_KEY_NOT_CONFIGURED');
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>40||inputs.some(s=>typeof s!=='string'||!s.trim()||s.length>12000))throw Error('EMBEDDING_INVALID_INPUT');
 const res=await transport('https://api.openai.com/v1/embeddings',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:MODEL,input:inputs,dimensions:DIM,encoding_format:'float'}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error('OPENAI_HTTP_'+res.status);
 const data=await res.json();
 if(data.model!==MODEL||!Array.isArray(data.data)||data.data.length!==inputs.length)throw Error('EMBEDDING_SCHEMA_MISMATCH');
 const map=new Map(data.data.map(x=>[x.index,validateVector(x.embedding)]));
 if(map.size!==inputs.length||inputs.some((_,i)=>!map.has(i)))throw Error('EMBEDDING_SCHEMA_MISMATCH');
 return inputs.map((_,i)=>map.get(i));
}
async function indexCurrentStatutes({read=db,embed=embedTexts}={}){
 // Only public statutory text from the server-owned view; never user contracts.
 const queue=await read('hybrid_embedding_queue?select=chunk_id,input_hash,embedding_input&order=chunk_id&limit=40');
 if(!Array.isArray(queue)||queue.length>40||queue.some(r=>!Number.isSafeInteger(Number(r.chunk_id))||Number(r.chunk_id)<=0||!/^[a-f0-9]{64}$/.test(r.input_hash)||typeof r.embedding_input!=='string'))throw Error('EMBEDDING_QUEUE_INVALID');
 if(queue.length){
  const vectors=await embed(queue.map(r=>r.embedding_input));
  if(!Array.isArray(vectors)||vectors.length!==queue.length)throw Error('EMBEDDING_SCHEMA_MISMATCH');
  const rows=queue.map((r,i)=>({chunk_id:r.chunk_id,input_hash:r.input_hash,model:MODEL,embedding:validateVector(vectors[i])}));
  await read('legal_embeddings?on_conflict=chunk_id,model,input_hash',{body:rows,prefer:'resolution=ignore-duplicates,return=minimal'});
 }
 const remaining=await read('hybrid_embedding_queue?select=chunk_id&limit=100');
 if(!Array.isArray(remaining))throw Error('EMBEDDING_QUEUE_INVALID');
 return {requested:queue.length,remaining:remaining.length,model:MODEL,dimensions:DIM};
}
function validateTerms(terms){
 if(!Array.isArray(terms)||!terms.length||terms.length>12||terms.some(t=>typeof t!=='string'||!(/^[가-힣0-9 ]{2,60}$/u.test(t.trim()))||/\d{5,}|주민등록번호|전화번호|계좌번호|상세주소/u.test(t)))throw Error('INVALID_LEGAL_TERMS');
 return [...new Set(terms.map(t=>t.trim()))];
}
async function searchLegal({terms,excluded=[],mode='keyword',read=db,embed=embedTexts}){
 // Caller must supply reviewed, abstract non-identifying legal terms; regex alone is not a PII detector.
 const queryTerms=validateTerms(terms);
 if(!['keyword','hybrid','sparse'].includes(mode)||!Array.isArray(excluded)||excluded.length>100||excluded.some(n=>!Number.isSafeInteger(n)||n<=0))throw Error('INVALID_SEARCH_OPTIONS');
 if(mode==='sparse'){
  const docs=await read('hybrid_search_documents?select=chunk_id,title,article_title,official_reference,source_url,content,keywords&order=chunk_id&limit=100');
  if(!Array.isArray(docs)||docs.length!==34)throw Error('SPARSE_CORPUS_NOT_READY');
  const results=hybridRank(docs,queryTerms,excluded,8);
  return {mode,coverage:{documents:docs.length},results,decisionAllowed:false};
 }
 let vector=null,coverage=null;
 if(mode==='hybrid'){
  const [documents,pending]=await Promise.all([read('hybrid_search_documents?select=chunk_id&limit=100'),read('hybrid_embedding_queue?select=chunk_id&limit=100')]);
  if(!Array.isArray(documents)||!Array.isArray(pending)||documents.length===0||pending.length>0)throw Error('EMBEDDINGS_NOT_READY');
  coverage={documents:documents.length,pending:pending.length};
  const vectors=await embed([queryTerms.join(' ')]);
  vector=validateVector(vectors[0]);
 }
 const rows=await read('rpc/search_legal_hybrid',{body:{query_terms:queryTerms,query_embedding:vector,excluded_chunks:excluded,match_count:8}});
 if(!Array.isArray(rows)||rows.length>8||rows.some(r=>!Number.isSafeInteger(Number(r.chunk_id))||excluded.includes(Number(r.chunk_id))||typeof r.content!=='string'||typeof r.rrf_score!=='number'))throw Error('HYBRID_SCHEMA_MISMATCH');
 return {mode,coverage,results:rows,decisionAllowed:false};
}
module.exports={MODEL,DIM,validateVector,validateTerms,embedTexts,indexCurrentStatutes,searchLegal};
