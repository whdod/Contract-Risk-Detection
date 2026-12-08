'use strict';
// Sparse character n-gram TF-IDF cosine + keyword ranking; not neural semantic embeddings.
// Server-owned statutory corpus only. Candidate ranking never establishes legal applicability.
function hybridRank(documents,terms,excluded=[],limit=8){
 if(!Array.isArray(documents)||!documents.length||documents.length>1000||!Array.isArray(terms)||!terms.length||terms.length>12||terms.some(t=>typeof t!=="string"||!/^[가-힣0-9 ]{2,60}$/u.test(t.trim())||/\d{5,}/.test(t))||!Number.isInteger(limit)||limit<1||limit>20)throw Error("HYBRID_INPUT_INVALID");
 const normalize=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[^가-힣a-z0-9]+/gu," ").trim();
 const grams=s=>{const out=new Map();for(const word of normalize(s).split(/\s+/)){const chars=Array.from(word);for(const n of [2,3])for(let i=0;i+n<=chars.length;i++){const g=chars.slice(i,i+n).join("");out.set(g,(out.get(g)||0)+1)}}return out};
 const seen=new Set(),df=new Map(),corpus=documents.map(d=>{const id=Number(d.chunk_id);if(!Number.isSafeInteger(id)||id<=0||seen.has(id)||typeof d.content!=="string"||!d.content.trim())throw Error("CORPUS_INVALID");seen.add(id);const heading=normalize([d.title,d.article_title,d.official_reference,...(Array.isArray(d.keywords)?d.keywords:[])].join(" ")),body=normalize(d.content),vec=grams(heading+" "+heading+" "+body);for(const g of vec.keys())df.set(g,(df.get(g)||0)+1);return {d,id,heading,body,vec}});
 const idf=g=>Math.log((corpus.length+1)/((df.get(g)||0)+1))+1;
 const query=grams(terms.join(" ")),norm=v=>Math.sqrt([...v].reduce((a,[g,n])=>a+((1+Math.log(n))*idf(g))**2,0)),qn=norm(query);
 const tokens=[...new Set(normalize(terms.join(" ")).split(/\s+/).filter(x=>x.length>=2))],skip=new Set(excluded.map(Number));
 const rows=corpus.filter(r=>!skip.has(r.id)).map(r=>{let dot=0;for(const [g,n] of query){const k=r.vec.get(g);if(k)dot+=(1+Math.log(n))*(1+Math.log(k))*idf(g)**2}const vn=norm(r.vec);const vector=qn&&vn?dot/(qn*vn):0;const keyword=tokens.reduce((n,t)=>n+(r.heading.includes(t)?3:0)+(r.body.includes(t)?1:0),0);return {id:r.id,keyword,vector}});
 const sorted=k=>rows.filter(x=>x[k]>0).sort((a,b)=>b[k]-a[k]||a.id-b.id);
 const kr=new Map(sorted("keyword").map((r,i)=>[r.id,i+1])),vr=new Map(sorted("vector").map((r,i)=>[r.id,i+1]));
 return rows.map(r=>({...r,rrf:(kr.has(r.id)?1/(60+kr.get(r.id)):0)+(vr.has(r.id)?1/(60+vr.get(r.id)):0)})).filter(r=>r.rrf>0).sort((a,b)=>b.rrf-a.rrf||a.id-b.id).slice(0,limit).map(r=>{const d=corpus.find(c=>c.id===r.id).d;return {chunk_id:r.id,title:d.title,article_title:d.article_title,official_reference:d.official_reference,source_url:d.source_url,keyword_score:r.keyword,vector_score:r.vector,rrf_score:r.rrf,citation_eligible:false}});
}
module.exports={hybridRank};
