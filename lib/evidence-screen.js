'use strict';
// Diagnostic only: no real text leaves the request and no legal approval is possible.
const profiles={
  "RENEWAL": {
    "groups": {
      "renewal": [
        "계약갱신",
        "갱신거절",
        "갱신요구",
        "갱신을 거절"
      ],
      "actualResidence": [
        "실제 거주",
        "실거주",
        "직접 거주",
        "실제로 거주",
        "거주 의사",
        "거주할 목적"
      ],
      "residentialContext": [
        "주택임대차보호법",
        "목적 주택",
        "임대차 목적 주택",
        "아파트",
        "임대차계약"
      ]
    },
    "contextFlags": {
      "commercial": [
        "상가건물 임대차보호법",
        "상가임대차",
        "권리금"
      ],
      "publicHousing": [
        "공공임대주택",
        "공공건설임대주택",
        "공공주택 특별법"
      ]
    }
  },
  "RESTORATION": {
    "groups": {
      "restoration": [
        "원상회복",
        "원상복구",
        "철거 의무",
        "철거할 의무"
      ],
      "lease": [
        "임차인",
        "임대차",
        "임대인"
      ],
      "previousOccupant": [
        "이전 임차인",
        "종전 임차인",
        "전 임차인",
        "전임차인",
        "직전 임차인",
        "전 임차권자"
      ],
      "facility": [
        "시설",
        "설비",
        "인테리어",
        "구조물",
        "부착물"
      ]
    },
    "contextFlags": {
      "commercial": [
        "상가건물",
        "영업시설",
        "상가임대차",
        "권리금"
      ],
      "otherRestoration": [
        "사해행위",
        "가액배상",
        "공동담보",
        "유치권"
      ]
    }
  }
};
function screenIssueCase(issueId,c,profiles){
 const profile=profiles[issueId];
 if(!profile||!c?.issueIds?.includes(issueId)||c.status!=='retrieved'||!c.detailIdentity)return {issueId,caseId:c?.id??null,screenStatus:'unavailable',relevance:'not_evaluated',applicability:'not_determined',citationEligible:false};
 const normalize=v=>typeof v==='string'?v.normalize('NFKC').replace(/\s+/gu,''):'';
 const sections=['issues','summary'].map(section=>{
  const value=normalize(c.document?.[section]);
  return {section,available:!!value,matchedGroups:Object.entries(profile.groups).filter(([,terms])=>terms.some(t=>value.includes(normalize(t)))).map(([key])=>key),contextFlags:Object.entries(profile.contextFlags).filter(([,terms])=>terms.some(t=>value.includes(normalize(t)))).map(([key])=>key)};
 });
 const requiredGroups=Object.keys(profile.groups);
 const complete=sections.filter(s=>s.available&&requiredGroups.every(g=>s.matchedGroups.includes(g)));
 const combined=new Set(sections.flatMap(s=>s.matchedGroups));
 const flags=[...new Set(sections.flatMap(s=>s.contextFlags))];
 const status=!sections.some(s=>s.available)?'unavailable':complete.length?'screened_candidate':combined.size?'partial_signal':'no_signal';
 return {issueId,caseId:c.id,screenStatus:status,requiredGroups,sections,contextFlags:flags,missingGroups:requiredGroups.filter(g=>!combined.has(g)),reviewRequired:true,relevance:'not_evaluated',applicability:'not_determined',citationEligible:false};
}
function summarizeEvidenceScreen({issuePlan,retrieval,profiles}){
 if(issuePlan?.decisionAllowed!==false||retrieval?.decisionAllowed!==false)throw Error('EVIDENCE_SCREEN_INPUT_INVALID');
 const issues=issuePlan.issues.map(i=>{
  const pairs=retrieval.cases.filter(c=>c.issueIds.includes(i.id)).map(c=>screenIssueCase(i.id,c,profiles));
  const count=status=>pairs.filter(p=>p.screenStatus===status).length;
  return {issueId:i.id,reviewQuestion:i.question,unknownFacts:i.unknownFacts,screenedCandidateCount:count('screened_candidate'),partialSignalCount:count('partial_signal'),noSignalCount:count('no_signal'),unavailableCount:count('unavailable'),retrievedCount:retrieval.cases.filter(c=>c.status==='retrieved'&&c.issueIds.includes(i.id)).length,pairs,semanticReviewStatus:'pending',evidenceSufficiency:'not_determined',decisionAllowed:false};
 });
 return {method:'local_section_concept_screen_v1',issues,modelCallCount:0,semanticReviewPerformed:false,frequencyClaimAllowed:false,decisionAllowed:false,displayAllowed:false,notice:'Concept co-occurrence is a diagnostic retrieval signal, not a judicial holding, legal relevance score or sufficiency verdict. No signal does not exclude a relevant case. Review official case links for semantic classification, material differences, legal conditions, counterevidence and current law. No real text is returned, stored or sent to an AI provider.'};
}
module.exports={profiles,screenIssueCase,summarizeEvidenceScreen};
