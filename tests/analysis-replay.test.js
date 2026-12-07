'use strict';
const assert=require('node:assert/strict');
const {buildPipelineReplay,runPipelineReplay}=require('../lib/analysis-replay');
const generation=require('../docs/test-fixtures/test11-sol-result-2026-12-07.json').openai_hypothesis;
const search=require('../docs/test-fixtures/test12-search-result-2026-12-07.json').openai_hypothesis_search;
const fixture=require('../docs/test-fixtures/test11-hypothesis-v1.json');
const result=runPipelineReplay();assert.ok(Object.values(result.checks).every(Boolean));assert.equal(result.liveAnalysis,false);assert.equal(result.displayAllowed,false);assert.ok(Object.values(result.callBudget).every(v=>v===0));assert.equal(result.contracts.find(c=>c.setId==='EXIT').clauses[0].candidateIds.length,2);assert.equal(result.contracts.find(c=>c.setId==='EXIT').candidates.find(c=>c.candidateId==='E2').search.conceptSignals.complete,1);
const reject=mut=>{const x=JSON.parse(JSON.stringify({generation,search,fixture}));mut(x);assert.throws(()=>buildPipelineReplay(x),/PIPELINE_REPLAY_SOURCE_INVALID/)};
reject(x=>x.search.results[0].caseIds=['197934']);reject(x=>x.generation.assessments.sets[0].candidates[0].anchors[0].quote='잘못된 인용');reject(x=>x.search.precedents.cases[0].citationEligible=true);reject(x=>x.search.evidenceScreen.semanticReviewPerformed=true);reject(x=>x.search.results.pop());
