'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {createLawClient}=require('../lib/law-api');
const hash=s=>createHash('sha256').update(s).digest();
let times=[];
const errors=new Set(['LAW_API_NOT_CONFIGURED','INVALID_QUERY','INVALID_ID','LAW_CALL_BUDGET','LAW_UPSTREAM_FAILED','LAW_UPSTREAM_HTTP','LAW_EMPTY_RESPONSE','LAW_RESPONSE_TOO_LARGE','LAW_INVALID_JSON','LAW_SCHEMA_MISMATCH','NO_MATCH','LAW_AUTH_OR_REGISTRATION','LAW_PERMISSION_REQUIRED','LAW_UPSTREAM_LIMIT']);
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,error)=>res.status(status).json({error});
 if(req.method!=='POST')return fail(405,'POST_ONLY');
 const access=process.env.OCR_TEST_ACCESS_CODE;
 const supplied=req.headers['x-ocr-test-code'];
 if(!access||access.length<20)return fail(503,'TEST_ACCESS_NOT_CONFIGURED');
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'INVALID_ACCESS_CODE');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'SAME_ORIGIN_REQUIRED');
 if(!process.env.LAW_API_OC)return fail(503,'LAW_API_NOT_CONFIGURED');
 const mode=req.body?.mode;
 if(!['law','case','complete'].includes(mode))return fail(400,'INVALID_MODE');
 const now=Date.now();times=times.filter(t=>now-t<60000);if(times.length>=6)return fail(429,'TEST_RATE_LIMIT');times.push(now);
 const steps=[];
 const started=Date.now();
 const step=async(name,fn)=>{const t=Date.now();try{const v=await fn();steps.push({name,status:'pass',ms:Date.now()-t});return v}catch(e){steps.push({name,status:'fail',ms:Date.now()-t,error:errors.has(e.message)?e.message:'UNEXPECTED_ERROR',...(e.diagnostic?{diagnostic:e.diagnostic}:{})});throw e}};
 try{
  const c=createLawClient({oc:process.env.LAW_API_OC});
  let result;
  if(mode==='law'){
   const law=await step('법령 목록 검색',async()=>{const rows=await c.searchLaws('민법');const item=rows.find(x=>x.name==='민법');if(!item)throw Error('NO_MATCH');return item});
   const article=await step('민법 제623조 본문 조회',()=>c.getArticle(law.mst,'062300'));
   result={lawName:article.name,articleNumber:'제623조',title:article.article['조문제목']??null,effective:article.effective??null,mst:article.mst,body:article.article['조문내용'],source:'https://www.law.go.kr/법령/민법/제623조'};
  }else if(mode==='complete'){
   const targets=[['공인중개사법','003000'],['공동주택관리법','003000']];
   result=[];
   for(const [name,jo] of targets){
    const law=await step(name+' 목록 검색',async()=>{const rows=await c.searchLaws(name);const item=rows.find(x=>x.name===name);if(!item)throw Error('NO_MATCH');return item});
    const detail=await step(name+' 제30조 전문 조회',async()=>{const x=await c.getArticle(law.mst,jo);if(x.name!==name)throw Error('LAW_SCHEMA_MISMATCH');return x});
    result.push({lawName:name,mst:detail.mst,lawEffective:law.effective,articleEffective:detail.effective,promulgationNo:law.promulgationNo,article:detail.article,source:'https://www.law.go.kr/법령/'+name+'/제30조',notice:'조문내용 및 항·호·목 구조를 포함한 API 원문 데이터; 적용 시점 별도 확인'});
   }
  }else{
   const rows=await step('판례 목록 검색',async()=>{const items=await c.searchCases('임대차');if(!items.length)throw Error('NO_MATCH');return items});
   const item=rows[0];
   const detail=await step('판례 본문 조회',async()=>{const x=await c.getCase(item.id);if(x.caseNumber!==item.caseNumber)throw Error('LAW_SCHEMA_MISMATCH');return x});
   result={returnedCount:rows.length,caseNumber:detail.caseNumber,court:detail.court,date:detail.date,bodyLength:detail.body.length,source:detail.url};
  }
  return res.status(200).json({status:'pass',steps,result,ms:Date.now()-started,notice:'연결 및 응답 형식 확인만 완료. 법률 적용 검증 아님.'});
 }catch{return res.status(502).json({status:'fail',steps,ms:Date.now()-started});}
};
