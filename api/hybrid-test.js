'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {indexCurrentStatutes,searchLegal}=require('../lib/hybrid-search');
const hash=s=>createHash('sha256').update(s).digest();
let times=[];
const tests=[{name:'장기수선충당금 반환',terms:['장기수선충당금','반환'],expected:49,excluded:[]},{name:'수선 책임',terms:['수선','임대인의 의무'],expected:16,excluded:[]},{name:'보증금 회수',terms:['보증금','회수'],expected:18,excluded:[]},{name:'이미 확보한 조문 제외',terms:['장기수선충당금','반환'],expected:48,excluded:[49]}];
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(s,error)=>res.status(s).json({error});
 if(req.method!=='POST')return fail(405,'POST_ONLY');
 const access=process.env.OCR_TEST_ACCESS_CODE,supplied=req.headers['x-ocr-test-code'];
 if(!access||access.length<20)return fail(503,'TEST_ACCESS_NOT_CONFIGURED');
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'INVALID_ACCESS_CODE');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
 const action=req.body?.action??'keyword';
 if(!['keyword','index','hybrid'].includes(action))return fail(400,'INVALID_ACTION');
 const now=Date.now();times=times.filter(t=>now-t<60000);if(times.length>=4)return fail(429,'TEST_RATE_LIMIT');times.push(now);
 try{
  if(action==='index')return res.status(200).json({status:'pass',action,...await indexCurrentStatutes(),ms:Date.now()-now});
  const summary=await Promise.all(tests.map(async t=>{const r=await searchLegal({terms:t.terms,excluded:t.excluded,mode:action});return {query:t.name,expectedChunk:t.expected,expectedFound:r.results.some(x=>Number(x.chunk_id)===t.expected),excluded:t.excluded,coverage:r.coverage,results:r.results.map(x=>({chunkId:x.chunk_id,title:x.title,article:x.official_reference,articleTitle:x.article_title,keywordRank:x.keyword_rank,vectorRank:x.vector_rank,similarity:x.cosine_similarity,rrf:x.rrf_score,citationEligible:x.citation_eligible}))}}));
  return res.status(200).json({status:'pass',action,ms:Date.now()-now,expectedFound:summary.filter(x=>x.expectedFound).length,total:summary.length,summary,notice:'고정된 비식별 검색어만 사용. 검색 순위는 법률 적용 가능성이나 위험 판단이 아닙니다.'});
 }catch(e){return fail(502,/^(DB|OPENAI)_HTTP_\d{3}$/.test(e.message)||['DB_KEY_NOT_CONFIGURED','OPENAI_KEY_NOT_CONFIGURED','EMBEDDINGS_NOT_READY','EMBEDDING_SCHEMA_MISMATCH','EMBEDDING_INVALID_INPUT','EMBEDDING_INVALID_VECTOR','EMBEDDING_QUEUE_INVALID','HYBRID_SCHEMA_MISMATCH'].includes(e.message)?e.message:'HYBRID_TEST_FAILED')}
};
