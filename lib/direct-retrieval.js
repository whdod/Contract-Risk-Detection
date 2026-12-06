'use strict';
function buildPackets(rows){
 const ids=["registration","deposit_return","security_rights","landlord_authority","loan_guarantee","repairs","restoration","fees","termination","penalty_damages","renewal","other_unfair"];
 if(!Array.isArray(rows)||rows.length!==ids.length||new Set(rows.map(r=>r.risk_type_id)).size!==ids.length)throw Error("DIRECT_POLICY_COVERAGE");
 const byId=new Map(rows.map(r=>[r.risk_type_id,r]));
 return ids.map(id=>{
  const row=byId.get(id),policy=row?.policy;
  if(!row||policy?.id!==id||!Array.isArray(policy.analysis_questions)||!policy.analysis_questions.length||!Array.isArray(row.evidence)||!Array.isArray(row.reference_drafts))throw Error("DIRECT_SCHEMA_MISMATCH");
  const seen=new Set(),officialCandidates=[],approvedEvidence=[],searchLeads=[];
  for(const e of row.evidence){
   if(e.risk_type_id!==id||!Number.isSafeInteger(Number(e.chunk_id))||Number(e.chunk_id)<=0||!["basis","exception","guidance","example"].includes(e.relation)||typeof e.title!=="string"||typeof e.official_reference!=="string"||typeof e.source_url!=="string")throw Error("DIRECT_SCHEMA_MISMATCH");
   const k=e.chunk_id+":"+e.relation;if(seen.has(k))throw Error("DIRECT_DUPLICATE");seen.add(k);
   const ref={chunkId:e.chunk_id,sourceId:e.source_id,relation:e.relation,sourceType:e.source_type,title:e.title,articleTitle:e.article_title,reference:e.official_reference,url:e.source_url,version:e.version_label,effectiveFrom:e.effective_from,effectiveTo:e.effective_to,freshness:e.freshness_status,checkedAt:e.checked_at,sourceStatus:e.source_status};
   const candidate=e.source_type==="statute"&&e.content_kind==="verbatim"&&e.text_scope==="article"&&e.freshness_status==="unchanged"&&e.reuse_status==="statute_public_text"&&e.source_status!=="retired"&&typeof e.candidate_text==="string"&&e.candidate_text.trim().length>0;
   if(candidate){
    const item={...ref,text:e.candidate_text,interpretationDraft:e.interpretation_draft??null,applicability:"not_determined",citationEligible:e.citation_eligible===true&&e.verified_for_citation===true&&e.source_status==="source_verified"};
    officialCandidates.push(item);if(item.citationEligible)approvedEvidence.push(item);
   }else searchLeads.push({...ref,usage:"lookup_only"});
  }
  const referenceDrafts=row.reference_drafts.map(r=>({id:r.id,key:r.clause_key,summary:r.clause_summary,actor:r.actor,obligation:r.obligation,conditions:r.conditions,status:r.status,usageNote:r.usage_note,usage:"comparison_only"}));
  return {riskTypeId:id,policy,officialCandidates,approvedEvidence,searchLeads,referenceDrafts,decisionAllowed:false,readiness:approvedEvidence.length&&policy.policy_status==="approved"?"requires_case_applicability_validation":"review_required"};
 });
}
async function retrieveDirect({key=process.env.SUPABASE_SECRET_KEY,transport=fetch}={}){
 if(typeof key!=='string'||!key.startsWith('sb_secret_'))throw Error('DB_KEY_NOT_CONFIGURED');
 const url='https://chlgrnmszitswdamgbra.supabase.co/rest/v1/direct_retrieval_packets?select=risk_type_id,policy,evidence,reference_drafts&order=sort_order&limit=100';
 const res=await transport(url,{method:'GET',headers:{apikey:key,accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('DB_HTTP_'+res.status);
 return buildPackets(await res.json());
}
module.exports={buildPackets,retrieveDirect};
