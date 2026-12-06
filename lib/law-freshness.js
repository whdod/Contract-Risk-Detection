'use strict';
function date8(value){
 const s=String(value??"");if(!/^\d{8}$/.test(s))throw Error("INVALID_EFFECTIVE_DATE");
 const y=Number(s.slice(0,4)),m=Number(s.slice(4,6)),d=Number(s.slice(6));
 const dt=new Date(Date.UTC(y,m-1,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw Error("INVALID_EFFECTIVE_DATE");
 return s;
}
function canonicalArticle(text,title,jo){
 if(typeof text!=="string"||!text.trim())throw Error("EMPTY_ARTICLE");
 const base=Number(jo.slice(0,4)),branch=Number(jo.slice(4));
 const compact=x=>x.replace(/[“”]/gu,'"').replace(/\s+/gu,"");
 const prefix=compact("제"+base+"조"+(branch?"의"+branch:"")+"("+title+")");
 // Ignore only dated editorial amendment annotations; preserve substantive text and the stored original.
 let s=compact(text.replace(/<(?:개정|신설)\s+\d{4}\.\d{1,2}\.\d{1,2}(?:\s*,\s*\d{4}\.\d{1,2}\.\d{1,2})*\s*>/gu,""));
 if(title&&s.startsWith(prefix))s=s.slice(prefix.length);
 if(!s)throw Error("EMPTY_ARTICLE");
 return s;
}
function chooseVersion(versions,today){
 date8(today);
 if(!Array.isArray(versions.rows)||!versions.rows.length)throw Error("LAW_NO_VERSION");
 const rows=versions.rows.map(v=>({...v,effective:date8(v.effective)}));
 const current=rows.filter(v=>v.effective<=today).sort((a,b)=>b.effective.localeCompare(a.effective));
 if(!current.length)throw Error("LAW_NO_CURRENT_VERSION");
 const newest=current[0];if(current.some(x=>x.effective===newest.effective&&x.mst!==newest.mst))throw Error("LAW_AMBIGUOUS_VERSION");
 return {current:newest,future:rows.filter(v=>v.effective>today),truncated:versions.truncated===true};
}
async function checkLaw({name,targets,client,today}){
 const step=async(stage,fn)=>{try{return await fn()}catch(e){e.lawStage=stage;throw e}};
 const selection=await step("version_list",async()=>chooseVersion(await client.getLawVersions(name),today));
 const doc=await step("article_document",()=>client.getLawDocument(selection.current.mst,targets.map(t=>t.jo)));
 if(doc.name!==name||date8(doc.effective)!==selection.current.effective)throw Error("LAW_VERSION_MISMATCH");
 const articleResults=targets.map(t=>{
  const a=doc.articles[t.jo];if(!a)throw Error("LAW_ARTICLE_MISSING_OR_AMBIGUOUS");
  const effective=date8(a.effective);
  const contentChanged=canonicalArticle(t.content,t.title,t.jo)!==canonicalArticle(a.text,a.title,t.jo);
  const titleChanged=t.title!==a.title;
  const versionChanged=t.baseline_mst!==doc.mst;
  const futureArticle=effective>today;
  const changed=contentChanged||titleChanged||versionChanged||futureArticle;
  return {chunk_id:t.chunk_id,jo:t.jo,baseline_mst:t.baseline_mst,content_changed:contentChanged,title_changed:titleChanged,version_changed:versionChanged,future_article:futureArticle,observed_article_effective:effective,status:changed?"review_required":"unchanged",...(changed?{candidate_title:a.title,candidate_text:a.text}: {})};
 });
 const needsReview=articleResults.some(a=>a.status==="review_required")||selection.future.length>0||selection.truncated;
 return {law_name:name,status:needsReview?"review_required":"unchanged",observed_mst:doc.mst,observed_effective:selection.current.effective.replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"),future_versions:selection.future,article_results:articleResults,addenda:needsReview?doc.addenda:null,error_code:selection.truncated?"LAW_LIST_TRUNCATED":null};
}
module.exports={date8,canonicalArticle,chooseVersion,checkLaw};
