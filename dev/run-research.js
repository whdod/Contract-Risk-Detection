'use strict';
// Internal CLI; no HTTP route. No user file input. The default mode is a replay with no external requests.
const {runPipelineReplay}=require('../lib/analysis-replay');
const {runHypothesisSearch}=require('../lib/hypothesis-search-test');
const {reviewRetrievedEvidence}=require('../lib/reviewed-rag');
async function main(){
 if(process.argv.length===2){const r=runPipelineReplay();console.log(JSON.stringify({status:r.status,checks:r.checks,displayAllowed:false},null,2));return}
 if(process.argv.length!==3||process.argv[2]!=='--retrieve-reviewed-fixtures'||process.env.RESEARCH_RETRIEVAL_EXECUTION!=='approved')throw Error('RESEARCH_EXECUTION_DISABLED');
 const r=await runHypothesisSearch({searchMode:'sparse',reviewEvidence:input=>reviewRetrievedEvidence(input)});
 console.log(JSON.stringify({status:r.status,searchMode:r.searchMode,checks:r.checks,evidenceReview:r.evidenceReview,displayAllowed:false},null,2));
}
main().catch(()=>{console.error('Research run stopped; check private environment and approval settings.');process.exitCode=1});
