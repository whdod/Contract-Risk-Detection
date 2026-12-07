const {createHash,timingSafeEqual,randomUUID}=require('node:crypto');
const MAX=3100000;
let calls=[];
const hash=x=>createHash('sha256').update(x).digest();
function readResult(image){
 const fields=Array.isArray(image.fields)?image.fields:[];
 const text=fields.map(f=>String(f.inferText??'')+(f.lineBreak?'\n':' ')).join('').trim();
 const tables=(Array.isArray(image.tables)?image.tables:[]).map(t=>({cells:(Array.isArray(t.cells)?t.cells:[]).map(c=>({
   row:c.rowIndex,column:c.columnIndex,rowSpan:c.rowSpan,columnSpan:c.columnSpan,
   text:(c.cellTextLines??[]).map(l=>(l.cellWords??[]).map(w=>w.inferText??'').join(' ')).join('\n')
 }))}));
 const scores=fields.map(f=>f.inferConfidence).filter(n=>typeof n==='number'&&Number.isFinite(n));
 const tokens=fields.map(f=>({text:String(f.inferText??''),confidence:typeof f.inferConfidence==='number'&&Number.isFinite(f.inferConfidence)?f.inferConfidence:null,lineBreak:f.lineBreak===true,vertices:Array.isArray(f.boundingPoly?.vertices)?f.boundingPoly.vertices.filter(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)).map(v=>({x:v.x,y:v.y})):[]}));
 return {text,tables,tokens,confidence:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null};
}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const fail=(status,message)=>res.status(status).json({error:message});
 if(req.method!=='POST')return fail(405,'POST 요청만 지원합니다.');
 const secret=process.env.CLOVA_OCR_SECRET_KEY, invoke=process.env.CLOVA_OCR_INVOKE_URL, access=process.env.OCR_TEST_ACCESS_CODE;
 if(!secret||!invoke||!access||access.length<20)return fail(503,'서버 환경변수 또는 20자 이상 테스트 접근 코드 설정이 필요합니다.');
 const supplied=req.headers['x-ocr-test-code'];
 if(typeof supplied!=='string'||supplied.length>256||!timingSafeEqual(hash(supplied),hash(access)))return fail(401,'테스트 접근 코드가 올바르지 않습니다.');
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return fail(403,'동일 사이트에서만 호출할 수 있습니다.');
 let url;try{url=new URL(invoke);}catch{return fail(503,'OCR URL 설정 오류');}
 if(url.protocol!=='https:'||!url.hostname.endsWith('.apigw.ntruss.com')||!url.pathname.endsWith('/general')||url.username||url.password)return fail(503,'OCR URL 설정 오류');
 const body=req.body;
 if(!body||typeof body!=='object'||!['jpg','png'].includes(body.format)||typeof body.data!=='string'||body.data.length>Math.ceil(MAX/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.data)||body.syntheticConfirmed!==true)return fail(400,'개인정보 없는 JPG/PNG 테스트 이미지(3.1MB 이하)와 확인이 필요합니다.');
 const bytes=Buffer.from(body.data,'base64');
 if(bytes.length>MAX||bytes.length<8)return fail(400,'파일 크기를 확인하세요.');
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if((body.format==='png'&&!png)||(body.format==='jpg'&&!jpg))return fail(400,'파일 형식이 올바르지 않습니다.');
 const now=Date.now();calls=calls.filter(t=>now-t<60000);if(calls.length>=6)return fail(429,'테스트 호출이 많습니다. 잠시 후 다시 시도하세요.');calls.push(now);
 try{
  const response=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-OCR-SECRET':secret},body:JSON.stringify({version:'V2',requestId:randomUUID(),timestamp:now,lang:'ko',enableTableDetection:body.table===true,images:[{format:body.format,name:'test-document',data:body.data}]}),signal:AbortSignal.timeout(25000)});
  let payload;try{payload=await response.json();}catch{return fail(502,'OCR 응답 형식을 확인할 수 없습니다.');}
  if(!response.ok){
   const code=String(payload?.code??'');
   if(code==='0028')return fail(422,'CLOVA 도메인의 표 추출 여부를 ON으로 설정하거나 표 추출 옵션을 해제하세요.');
   if(response.status===401)return fail(502,'CLOVA 인증 실패: 서버에 등록한 Secret Key와 Invoke URL을 확인하세요.');
   return fail(502,'CLOVA OCR 호출 실패 (HTTP '+response.status+'). 네이버 콘솔 설정을 확인하세요.');
  }
  const image=payload?.images?.[0];if(!image||image.inferResult!=='SUCCESS')return fail(422,'문서 인식에 실패했습니다. 선명한 이미지로 다시 시도하세요.');
  const result=readResult(image);return res.status(200).json(result);
 }catch{return fail(502,'OCR 서비스 연결 실패 또는 시간 초과');}
};
