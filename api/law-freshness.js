'use strict';
const {createHash,timingSafeEqual,randomUUID}=require('node:crypto');
const {createLawClient}=require('../lib/law-api');
const {checkLaw}=require('../lib/law-freshness');
const BASE='https://chlgrnmszitswdamgbra.supabase.co/rest/v1/';
const NAMES=['민법','주택임대차보호법','공인중개사법','공동주택관리법','공동주택관리법 시행령'];
const safeErrors=new Set(['LAW_API_NOT_CONFIGURED','LAW_UPSTREAM_FAILED','LAW_UPSTREAM_HTTP','LAW_EMPTY_RESPONSE','LAW_RESPONSE_TOO_LARGE','LAW_INVALID_JSON','LAW_SCHEMA_MISMATCH','LAW_AUTH_OR_REGISTRATION','LAW_PERMISSION_REQUIRED','LAW_UPSTREAM_LIMIT','LAW_ARTICLE_MISSING_OR_AMBIGUOUS','LAW_NO_VERSION','LAW_NO_CURRENT_VERSION','LAW_AMBIGUOUS_VERSION','LAW_VERSION_MISMATCH','INVALID_EFFECTIVE_DATE','EMPTY_ARTICLE']);
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length<=300&&b.length>=20&&timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
let manualTimes=[];
function makeRunRow(id,checkedAt,result){
 return {id,checked_at:checkedAt,law_name:result.law_name,status:result.status,observed_mst:result.observed_mst??null,observed_effective:result.observed_effective??null,future_versions:result.future_versions??[],article_results:result.article_results??[],addenda:result.addenda??null,error_code:result.error_code??null};
}
async function db(path,params,body){
 const key=process.env.SUPABASE_SECRET_KEY;
 if(!key||!key.startsWith('sb_secret_'))throw Error('DB_KEY_NOT_CONFIGURED');
 const url=new URL(path,BASE);if(params)url.search=new URLSearchParams(params).toString();
 const res=await fetch(url,{method:body?'POST':'GET',headers:{apikey:key,accept:'application/json',...(body?{'Content-Type':'application/json',Prefer:'return=minimal'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok){
  let providerCode=null;
  try{const payload=await res.json();if(typeof payload?.code==='string'&&/^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(payload.code))providerCode=payload.code;}catch{}
  const e=Error('DB_HTTP_'+res.status);e.dbStage=body?'insert_runs':path==='law_watch_targets'?'read_targets':'read_articles';e.providerCode=providerCode;throw e;
 }
 return body?null:res.json();
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,error)=>res.status(status).json({error});
 if(req.method==='GET'){
  if(!eq(req.headers.authorization,'Bearer '+(process.env.CRON_SECRET||''))||!process.env.CRON_SECRET||process.env.CRON_SECRET.length<20)return fail(401,'CRON_UNAUTHORIZED');
 }else if(req.method==='POST'){
  if(!eq(req.headers['x-ocr-test-code'],process.env.OCR_TEST_ACCESS_CODE))return fail(401,'INVALID_ACCESS_CODE');
  if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
  const now=Date.now();manualTimes=manualTimes.filter(x=>now-x<60000);if(manualTimes.length>=2)return fail(429,'TEST_RATE_LIMIT');manualTimes.push(now);
 }else return fail(405,'METHOD_NOT_ALLOWED');
 if(!process.env.LAW_API_OC)return fail(503,'LAW_API_NOT_CONFIGURED');
 if(!process.env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_'))return fail(503,'DB_KEY_NOT_CONFIGURED');
 const checkedAt=new Date().toISOString();
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 try{
  const watch=await db('law_watch_targets',{select:'chunk_id,law_name,jo,baseline_mst',order:'law_name,jo',limit:'100'});
  if(!Array.isArray(watch)||watch.length!==34||watch.some(t=>!NAMES.includes(t.law_name)))return fail(409,'WATCH_TARGETS_REQUIRE_REVIEW');
  const chunks=await db('legal_chunks',{select:'id,content,content_kind,text_scope,legal_sources(article_title)',id:'in.('+watch.map(x=>x.chunk_id).join(',')+')',limit:'100'});
  const map=new Map(chunks.map(c=>[String(c.id),c]));
  const targets=watch.map(t=>{const c=map.get(String(t.chunk_id));if(!c||c.content_kind!=='verbatim'||c.text_scope!=='article'||!c.legal_sources?.article_title)throw Error('DB_BASELINE_INCOMPLETE');return {...t,content:c.content,title:c.legal_sources.article_title};});
  const rows=await Promise.all(NAMES.map(async name=>{
   const subset=targets.filter(t=>t.law_name===name);let result;
   try{if(!subset.length)throw Error('WATCH_EMPTY');result=await checkLaw({name,targets:subset,client:createLawClient({oc:process.env.LAW_API_OC}),today});}
   catch(e){result={law_name:name,status:'error',future_versions:[],article_results:[],error_code:safeErrors.has(e.message)?e.message:'CHECK_FAILED',article_results:[{status:'error',stage:['version_list','article_document'].includes(e.lawStage)?e.lawStage:null,jo:/^\d{6}$/.test(e.jo??'')?e.jo:null,node:['조문','항','호','목'].includes(e.parseNode)?e.parseNode:null,...(e.nodeShape?{shape:e.nodeShape}:{})}]};}
   return makeRunRow(randomUUID(),checkedAt,result);
  }));
  await db('law_freshness_runs',null,rows);
  const summary=rows.map(r=>({law:r.law_name,status:r.status,mst:r.observed_mst??null,effective:r.observed_effective??null,futureVersions:r.future_versions.length,checkedArticles:r.article_results.filter(a=>a.status!=='error').length,reviewArticles:r.article_results.filter(a=>a.status==='review_required').map(a=>({chunkId:a.chunk_id,jo:a.jo,contentChanged:a.content_changed,titleChanged:a.title_changed,versionChanged:a.version_changed,futureArticle:a.future_article})),error:r.error_code??null,...(r.status==='error'?{diagnostic:r.article_results[0]??null}:{})}));
  return res.status(rows.some(r=>r.status==='error')?502:200).json({checkedAt,stored:true,summary,notice:'법령 최신성 점검 기록. 변경 후보는 기존 법령을 자동 대체하지 않으며 법률 적용 검증은 별도 수행합니다.'});
 }catch(e){const code=/^DB_HTTP_\d{3}$/.test(e.message)?e.message:['DB_KEY_NOT_CONFIGURED','DB_BASELINE_INCOMPLETE'].includes(e.message)?e.message:'FRESHNESS_RUN_FAILED';return res.status(502).json({error:code,...(e.dbStage?{stage:e.dbStage,providerCode:e.providerCode??null}:{})});}
};
