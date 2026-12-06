'use strict';
const riskTypes=['registration','deposit_return','security_rights','landlord_authority','loan_guarantee','repairs','restoration','fees','termination','penalty_damages','renewal','other_unfair'];
const en=(...values)=>({type:'string',enum:values});
const text={type:'string'},nullable={type:['string','null']};
// Upstream schema only constrains shape and allowed values. Nested array limits are enforced by local validators, not by Gemini's grammar compiler.
const array=(items,maxItems,minItems=0)=>({type:'array',items});
const obj=properties=>({type:'object',properties,required:Object.keys(properties)});
const novelty={anyOf:[obj({referenceId:en('REF1','REF2'),referenceQuote:text,difference:text}),{type:'null'}]};
const issue=obj({id:text,riskTypes:array(en(...riskTypes),12),lenses:array(en('validity','interpretation','applicability','consequences'),4,1),anchors:array(obj({clauseId:en('A','B','C'),quote:text}),3,1),connection:nullable,question:text,obligationOrRight:text,contractCondition:nullable,statedConsequence:nullable,unknownFacts:array(text,12),referenceDifference:novelty,searchNeeded:{type:'boolean'}});
const issueSchema=obj({issuePlan:obj({policyVersion:en('0.2-draft'),singleIssues:array(issue,6),combinedIssues:array(issue,6),clauseCoverage:array(obj({clauseId:en('A','B','C'),status:en('issue_found','no_issue_identified','insufficient_text'),reason:text,issueIds:array(text,6)}),3,3)}),searchPlan:obj({queries:array(obj({issueIds:array(text,6,1),purpose:en('core','limitation','related'),terms:array(text,6,1),question:text}),4),deferred:array(obj({issueId:text,reason:text}),6)})});
const quote={anyOf:[obj({section:en('body','summary','issues'),text}),{type:'null'}]};
const integer={type:'integer'};
const assessment=obj({issueId:en('I1'),caseId:en('SYN1','SYN2','SYN3'),criteria:obj({issue:integer,facts:integer,rights:integer,holding:integer,harm:integer}),holdingQuote:quote,holdingContext:en('court_reasoning','party_argument','lower_court_reported','unclear','none'),stance:en('supports','limits','contradicts','unclear','irrelevant'),stanceQuote:quote,materialSimilarities:array(text),materialDifferences:array(text),unknownFacts:array(text),legalConditions:array(text),reason:text});
const evaluationSchema=obj({assessments:array(assessment)});
const scenarioSchema=obj({drafts:array(obj({issueId:en('I1'),clauseIds:array(en('A','B')),scope:en('combined'),trigger:text,mechanism:text,potentialHarm:text,evidenceIds:array(en('SYN1')),limitingEvidenceIds:array(en('SYN2')),assumptions:array(text),action:en('review','revise','clarify'),actionReason:text,reviewItems:array(text)}))});
module.exports={issueSchema,evaluationSchema,scenarioSchema,riskTypes};
