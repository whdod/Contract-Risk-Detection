'use strict';
// Server-only. Only reviewed, non-identifying legal keywords; caller must authorize and sanitize. Regex is not a complete PII detector. Returned documents are untrusted and not approved legal evidence.

function classifyError(raw){
 const s=String(raw);
 if(/사용자\s*정보\s*검증|서버장비의\s*IP|도메인주소를\s*등록|인증키.{0,40}(?:오류|실패|등록|확인)|인증.{0,20}실패|인증값.{0,30}(?:오류|확인)/i.test(s))return "LAW_AUTH_OR_REGISTRATION";
 if(/이용\s*권한|접근\s*권한|신청하지|승인되지|서비스\s*권한/.test(s))return "LAW_PERMISSION_REQUIRED";
 if(/호출.{0,20}(?:초과|제한)|요청.{0,20}(?:초과|제한)/.test(s))return "LAW_UPSTREAM_LIMIT";
 return "LAW_SCHEMA_MISMATCH";
}
function checkEnvelope(data,target){
 const expected={law:"LawSearch",prec:"PrecSearch"};
 const root=expected[target];
 if(!root)return data;
 const r=data?.[root];
 if(!r||!/^[0-9]+$/.test(String(r.totalCnt??""))||(r.resultCode!=null&&!["00","0"].includes(String(r.resultCode)))){
  const e=Error(classifyError(JSON.stringify(data)));
  const recognized=["LawSearch","PrecSearch","Response","response","error","result","resultCode","resultMsg","msg","message","code"];
  e.diagnostic={expectedRoot:root,recognizedRootFields:recognized.filter(k=>Object.prototype.hasOwnProperty.call(data??{},k)),rootType:Array.isArray(data)?"array":data===null?"null":typeof data,resultCode:r?.resultCode!=null&&/^\d{1,5}$/.test(String(r.resultCode))?String(r.resultCode):null};
  throw e;
 }
 return data;
}

async function httpTransport(path,params){
 const url=new URL("https://www.law.go.kr/DRF/"+path);url.search=new URLSearchParams(params).toString();
 let res;try{res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{accept:"application/json",referer:"https://contract-risk-detection.vercel.app/","user-agent":"ContractSafety-PoC/1.0 (contract-risk-detection.vercel.app)"}})}catch{throw Error("LAW_UPSTREAM_FAILED")}
 if(!res.ok)throw Error("LAW_UPSTREAM_HTTP");
 const reader=res.body?.getReader();if(!reader)throw Error("LAW_EMPTY_RESPONSE");const dec=new TextDecoder();let size=0,raw="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error("LAW_RESPONSE_TOO_LARGE")}raw+=dec.decode(value,{stream:true})}raw+=dec.decode()}catch(e){throw Error(e.message==="LAW_RESPONSE_TOO_LARGE"?"LAW_RESPONSE_TOO_LARGE":"LAW_UPSTREAM_FAILED")}
 let data;try{data=JSON.parse(raw)}catch{const reason=classifyError(raw);throw Error(reason==="LAW_SCHEMA_MISMATCH"?"LAW_INVALID_JSON":reason)}
 if(path==="lawSearch.do")return checkEnvelope(data,params.target);
 if(!data?.["법령"]&&!data?.PrecService){const reason=classifyError(raw);if(reason!=="LAW_SCHEMA_MISMATCH")throw Error(reason);}
 return data;
}
function flattenArticle(article){
 const lines=[];
 const arr=v=>v==null||v===""?[]:Array.isArray(v)?v:[v];
 const order=["항","호","목"];
 function walk(node,kind){
  const rank=order.indexOf(kind);
  const isObject=node!==null&&typeof node==="object"&&!Array.isArray(node);
  const children=isObject?order.slice(rank+1).flatMap(k=>arr(node[k]).map(item=>[k,item])):[];
  const s=isObject?node[kind+"내용"]:undefined;
  const number=isObject?node[kind+"번호"]:undefined;
  const fail=()=>{const e=Error("LAW_SCHEMA_MISMATCH");e.parseNode=kind;e.nodeShape={type:Array.isArray(node)?"array":node===null?"null":typeof node,contentType:Array.isArray(s)?"array":s===null?"null":typeof s,hasNumber:number!=null&&String(number).trim()!=="",children:children.map(([k])=>k)};throw e};
  if(!isObject)fail();
  if(typeof s==="string"&&s.trim())lines.push(s.trim());
  else if(kind==="항"&&(s==null||(typeof s==="string"&&!s.trim()))&&(number==null||String(number).trim()==="")&&children.length>0&&lines.length>0&&Object.keys(node).every(k=>["항내용","항번호","호","목"].includes(k))){
   // Unnumbered structural wrapper: the introductory text is already in 조문내용; retain every descendant.
  }else fail();
  for(const [k,item] of children)walk(item,k);
 }
 walk(article,"조문");
 return lines.join("\n");
}
function createLawClient({oc,transport}={}){
 if(typeof oc!=="string"||!oc.trim())throw Error("LAW_API_NOT_CONFIGURED");
 let calls=0;
 const id=v=>typeof v==="string"&&/^\d{1,12}$/.test(v);
 const term=v=>{if(typeof v!=="string")throw Error("INVALID_QUERY");const s=v.normalize("NFKC").trim();if(!/^[가-힣 ]{2,60}$/.test(s)||s.split(/\s+/).length>8||/(주민등록번호|전화번호|계좌번호|상세주소)/.test(s))throw Error("INVALID_QUERY");return s};
 const list=(root,key)=>{if(!root||!/^\d+$/.test(String(root.totalCnt)))throw Error("LAW_SCHEMA_MISMATCH");if(Number(root.totalCnt)===0)return [];const items=Array.isArray(root[key])?root[key]:root[key]?[root[key]]:[];if(!items.length)throw Error("LAW_SCHEMA_MISMATCH");return items};
 async function request(path,params){if(++calls>12)throw Error("LAW_CALL_BUDGET");return (transport||httpTransport)(path,{OC:oc.trim(),type:"JSON",...params})}
 async function searchCases(query){const data=await request("lawSearch.do",{target:"prec",search:"2",query:term(query),display:"10",page:"1",sort:"ddes",datSrcNm:"대법원"});return list(data.PrecSearch,"prec").map(v=>{const n=String(v["판례일련번호"]??"");if(!id(n)||!v["사건번호"]||!v["법원명"])throw Error("LAW_SCHEMA_MISMATCH");return {id:n,caseNumber:v["사건번호"],name:v["사건명"],court:v["법원명"],date:v["선고일자"],url:"https://www.law.go.kr/LSW/precInfoP.do?precSeq="+n}})}
 async function searchCasePage(query,{page=1,display=10,court="all",sort="ddes",exact=false}={}){
  if(typeof exact!=="boolean"||!Number.isInteger(page)||page<1||page>10||!Number.isInteger(display)||display<1||display>100||!["all","supreme","lower"].includes(court)||!["ddes","dasc"].includes(sort))throw Error("INVALID_SEARCH_OPTIONS");
  const params={target:"prec",search:"2",query:exact?'"'+term(query)+'"':term(query),display:String(display),page:String(page),sort,datSrcNm:"대법원",...(court==="all"?{}:{org:court==="supreme"?"400201":"400202"})};
  const data=await request("lawSearch.do",params),root=data.PrecSearch;
  const rows=list(root,"prec").map(v=>{
   const n=String(v["판례일련번호"]??"");
   if(!id(n)||!v["사건번호"]||!v["법원명"]||!v["선고일자"])throw Error("LAW_SCHEMA_MISMATCH");
   return {id:n,caseNumber:v["사건번호"],name:v["사건명"]??"",court:v["법원명"],date:String(v["선고일자"]),courtCode:String(v["법원종류코드"]??""),caseType:v["사건종류명"]??null,url:"https://www.law.go.kr/LSW/precInfoP.do?precSeq="+n};
  });
  const total=Number(root.totalCnt);
  if(!Number.isSafeInteger(total)||total<0||rows.length>display||rows.length>total||(root.page!=null&&Number(root.page)!==page))throw Error("LAW_SCHEMA_MISMATCH");
  return {total,page,display,court,sort,exact,rows,hasMore:total>page*display};
 }
 async function getCase(n){if(!id(n))throw Error("INVALID_ID");const v=(await request("lawService.do",{target:"prec",ID:n})).PrecService;if(!v||String(v["판례정보일련번호"])!==n||!v["사건번호"]||!v["법원명"]||!v["선고일자"]||typeof v["판례내용"]!=="string"||!v["판례내용"].trim())throw Error("LAW_SCHEMA_MISMATCH");return {id:n,caseNumber:v["사건번호"],court:v["법원명"],date:v["선고일자"],issues:v["판시사항"]??"",summary:v["판결요지"]??"",references:v["참조조문"]??"",relatedCases:v["참조판례"]??"",body:v["판례내용"],url:"https://www.law.go.kr/LSW/precInfoP.do?precSeq="+n,verification:"retrieved_not_legally_reviewed"}}
 async function searchLaws(query){const data=await request("lawSearch.do",{target:"law",search:"1",query:term(query),display:"10",page:"1",sort:"efdes"});return list(data.LawSearch,"law").map(v=>{const mst=String(v["법령일련번호"]??"");if(!id(mst)||!v["법령명한글"])throw Error("LAW_SCHEMA_MISMATCH");return {mst,lawId:String(v["법령ID"]??""),name:v["법령명한글"],effective:v["시행일자"],promulgated:v["공포일자"],promulgationNo:v["공포번호"]}})}
 async function getArticle(mst,jo){if(!id(mst)||typeof jo!=="string"||!/^\d{6}$/.test(jo))throw Error("INVALID_ID");const root=(await request("lawService.do",{target:"law",MST:mst,JO:jo}))["법령"];const info=root?.["기본정보"];const v=root?.["조문"]?.["조문단위"];const a=(Array.isArray(v)?v:v?[v]:[]).find(a=>String(a["조문번호"]??"").padStart(4,"0")+String(a["조문가지번호"]??"0").padStart(2,"0")===jo);if(!info||!a||!a["조문내용"]||!info["법령명_한글"])throw Error("LAW_SCHEMA_MISMATCH");return {mst,jo,name:info["법령명_한글"],effective:a["조문시행일자"]??info["시행일자"],article:a,articleText:flattenArticle(a),addenda:root["부칙"]??null,verification:"retrieved_not_legally_reviewed"}}
 async function getLawDocument(mst,jos){if(!id(mst)||!Array.isArray(jos)||!jos.length||jos.length>100||jos.some(jo=>typeof jo!=="string"||!/^\d{6}$/.test(jo)))throw Error("INVALID_ID");const root=(await request("lawService.do",{target:"law",MST:mst}))["법령"];const info=root?.["기본정보"],v=root?.["조문"]?.["조문단위"];if(!info?.["법령명_한글"]||!v)throw Error("LAW_SCHEMA_MISMATCH");const arr=Array.isArray(v)?v:[v];const articles={};for(const jo of jos){const matches=arr.filter(a=>a["조문여부"]!=="전문"&&String(a["조문번호"]??"").padStart(4,"0")+String(a["조문가지번호"]??"0").padStart(2,"0")===jo);if(matches.length!==1)throw Error("LAW_ARTICLE_MISSING_OR_AMBIGUOUS");const a=matches[0];articles[jo]={title:a["조문제목"]??"",effective:a["조문시행일자"]??info["시행일자"],text:(()=>{try{return flattenArticle(a)}catch(e){e.jo=jo;throw e}})()};}return {mst,name:info["법령명_한글"],effective:info["시행일자"],articles,addenda:root["부칙"]??null};}
 async function getLawVersions(query){const data=await request("lawSearch.do",{target:"law",search:"1",query:term(query),display:"100",page:"1",sort:"efdes"});const root=data.LawSearch;const rows=list(root,"law").filter(v=>v["법령명한글"]===query).map(v=>{const mst=String(v["법령일련번호"]??""),effective=String(v["시행일자"]??"");if(!id(mst)||!/^\d{8}$/.test(effective))throw Error("LAW_SCHEMA_MISMATCH");return {mst,effective,promulgated:String(v["공포일자"]??""),promulgationNo:String(v["공포번호"]??"")};});return {rows,truncated:Number(root.totalCnt)>100};}
 return {searchCases,searchCasePage,getCase,searchLaws,getArticle,getLawDocument,getLawVersions}
}
module.exports={createLawClient,flattenArticle};
