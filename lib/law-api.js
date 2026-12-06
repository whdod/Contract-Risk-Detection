'use strict';
// Server-only. Only reviewed, non-identifying legal keywords; caller must authorize and sanitize. Regex is not a complete PII detector. Returned documents are untrusted and not approved legal evidence.
async function httpTransport(path,params){
 const url=new URL("https://www.law.go.kr/DRF/"+path);url.search=new URLSearchParams(params).toString();
 let res;try{res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{accept:"application/json"}})}catch{throw Error("LAW_UPSTREAM_FAILED")}
 if(!res.ok)throw Error("LAW_UPSTREAM_HTTP");
 const reader=res.body?.getReader();if(!reader)throw Error("LAW_EMPTY_RESPONSE");const dec=new TextDecoder();let size=0,raw="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error("LAW_RESPONSE_TOO_LARGE")}raw+=dec.decode(value,{stream:true})}raw+=dec.decode()}catch(e){throw Error(e.message==="LAW_RESPONSE_TOO_LARGE"?"LAW_RESPONSE_TOO_LARGE":"LAW_UPSTREAM_FAILED")}
 try{return JSON.parse(raw)}catch{throw Error("LAW_INVALID_JSON")}
}
function createLawClient({oc,transport}={}){
 if(typeof oc!=="string"||!oc.trim())throw Error("LAW_API_NOT_CONFIGURED");
 let calls=0;
 const id=v=>typeof v==="string"&&/^\d{1,12}$/.test(v);
 const term=v=>{if(typeof v!=="string")throw Error("INVALID_QUERY");const s=v.normalize("NFKC").trim();if(!/^[가-힣 ]{2,60}$/.test(s)||s.split(/\s+/).length>8||/(주민등록번호|전화번호|계좌번호|상세주소)/.test(s))throw Error("INVALID_QUERY");return s};
 const list=(root,key)=>{if(!root||!/^\d+$/.test(String(root.totalCnt)))throw Error("LAW_SCHEMA_MISMATCH");if(Number(root.totalCnt)===0)return [];const items=Array.isArray(root[key])?root[key]:root[key]?[root[key]]:[];if(!items.length)throw Error("LAW_SCHEMA_MISMATCH");return items};
 async function request(path,params){if(++calls>12)throw Error("LAW_CALL_BUDGET");return (transport||httpTransport)(path,{OC:oc,type:"JSON",...params})}
 async function searchCases(query){const data=await request("lawSearch.do",{target:"prec",search:"2",query:term(query),display:"10",page:"1",sort:"ddes",datSrcNm:"대법원"});return list(data.PrecSearch,"prec").map(v=>{const n=String(v["판례일련번호"]??"");if(!id(n)||!v["사건번호"]||!v["법원명"])throw Error("LAW_SCHEMA_MISMATCH");return {id:n,caseNumber:v["사건번호"],name:v["사건명"],court:v["법원명"],date:v["선고일자"],url:"https://www.law.go.kr/LSW/precInfoP.do?precSeq="+n}})}
 async function getCase(n){if(!id(n))throw Error("INVALID_ID");const v=(await request("lawService.do",{target:"prec",ID:n})).PrecService;if(!v||String(v["판례정보일련번호"])!==n||!v["사건번호"]||!v["법원명"]||!v["선고일자"]||typeof v["판례내용"]!=="string"||!v["판례내용"].trim())throw Error("LAW_SCHEMA_MISMATCH");return {id:n,caseNumber:v["사건번호"],court:v["법원명"],date:v["선고일자"],issues:v["판시사항"]??"",summary:v["판결요지"]??"",references:v["참조조문"]??"",relatedCases:v["참조판례"]??"",body:v["판례내용"],url:"https://www.law.go.kr/LSW/precInfoP.do?precSeq="+n,verification:"retrieved_not_legally_reviewed"}}
 async function searchLaws(query){const data=await request("lawSearch.do",{target:"law",search:"1",query:term(query),display:"10",page:"1",sort:"efdes"});return list(data.LawSearch,"law").map(v=>{const mst=String(v["법령일련번호"]??"");if(!id(mst)||!v["법령명한글"])throw Error("LAW_SCHEMA_MISMATCH");return {mst,lawId:String(v["법령ID"]??""),name:v["법령명한글"],effective:v["시행일자"],promulgated:v["공포일자"],promulgationNo:v["공포번호"]}})}
 async function getArticle(mst,jo){if(!id(mst)||typeof jo!=="string"||!/^\d{6}$/.test(jo))throw Error("INVALID_ID");const root=(await request("lawService.do",{target:"law",MST:mst,JO:jo}))["법령"];const info=root?.["기본정보"];const v=root?.["조문"]?.["조문단위"];const a=(Array.isArray(v)?v:v?[v]:[]).find(a=>String(a["조문번호"]??"").padStart(4,"0")+String(a["조문가지번호"]??"0").padStart(2,"0")===jo);if(!info||!a||!a["조문내용"]||!info["법령명_한글"])throw Error("LAW_SCHEMA_MISMATCH");return {mst,jo,name:info["법령명_한글"],effective:a["조문시행일자"]??info["시행일자"],article:a,addenda:root["부칙"]??null,verification:"retrieved_not_legally_reviewed"}}
 return {searchCases,getCase,searchLaws,getArticle}
}
module.exports={createLawClient};
