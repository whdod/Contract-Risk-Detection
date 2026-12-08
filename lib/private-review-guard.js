'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest();
function authorize(req,env=process.env){
 if(req.method!=='POST')return 405;
 if(req.headers.origin!==(env.REVIEW_ALLOWED_ORIGIN||'https://contract-risk-detection.vercel.app')||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return 403;
 const code=env.OCR_TEST_ACCESS_CODE,supplied=req.headers['x-ocr-test-code'];
 if(typeof code!=='string'||code.length<20)return 503;
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(code),hash(supplied)))return 401;
 return 0;
}
async function reserve(operation,{env=process.env,transport=fetch}={}){
 if(!['ocr','analysis'].includes(operation)||!env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_'))throw Error('BUDGET_UNAVAILABLE');
 const r=await transport('https://chlgrnmszitswdamgbra.supabase.co/rest/v1/rpc/reserve_private_review',{method:'POST',headers:{apikey:env.SUPABASE_SECRET_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({p_operation:operation}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('BUDGET_UNAVAILABLE');
 const granted=await r.json();if(granted!==true)throw Error('BUDGET_EXHAUSTED');
}
function protect(res){res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Robots-Tag','noindex, nofollow');}
module.exports={authorize,reserve,protect};
