'use strict';
const riskTypes=['registration','deposit_return','security_rights','landlord_authority','loan_guarantee','repairs','restoration','fees','termination','penalty_damages','renewal','other_unfair'];
const en=(...values)=>({type:'string',enum:values});
const text={type:'string'},nullable={type:['string','null']};
// Upstream schema only constrains shape and allowed values. Nested array limits are enforced by local validators, not by Gemini's grammar compiler.
const array=(items,maxItems,minItems=0)=>({type:'array',items});
const obj=properties=>({type:'object',properties,required:Object.keys(properties)});
const issue=obj({id:text,tracks:array(en('A','B'),2,1),riskTypes:array(en(...riskTypes),12),lenses:array(en('validity','interpretation','applicability','consequences'),4,1),anchors:array(obj({clauseId:en('A','B','C'),quote:text}),3,1),connection:nullable,question:text,obligationOrRight:text,contractCondition:nullable,statedConsequence:nullable,unknownFacts:array(text,12),referenceDifference:nullable,searchNeeded:{type:'boolean'}});
const issueSchema=obj({issuePlan:obj({policyVersion:en('0.2-draft'),issues:array(issue,6),clauseCoverage:array(obj({clauseId:en('A','B','C'),status:en('issue_found','no_issue_identified','insufficient_text'),reason:text,issueIds:array(text,6)}),3,3)}),searchPlan:obj({queries:array(obj({issueIds:array(text,6,1),purpose:en('core','limitation','related'),terms:array(text,6,1),question:text}),4),deferred:array(obj({issueId:text,reason:text}),6)})});
module.exports={issueSchema,riskTypes};
