'use strict';
const assert=require('node:assert/strict');
const {chooseFollowupCandidate}=require('../lib/precedent-retrieval');
const mk=(id,issueIds)=>({meta:{id},issueIds:new Set(issueIds)});
const ordered=[mk('1',['A']),mk('2',['B']),mk('3',['A']),mk('4',['B']),mk('5',['A','B'])],alt=['1','3','4','2','5'];
const checks=[[["1","2"],["B"],"4","alternate_metadata_order_for_uncovered_issue"],[["1","2","4"],["B"],"5","alternate_metadata_order_for_uncovered_issue"],[["1","2"],[],"3","baseline_remaining"],[["1","2"],["C"],"3","baseline_remaining"],[["1","2","3","4","5"],["B"],null,null]];
for(const [attempted,gaps,id,source] of checks){const r=chooseFollowupCandidate(ordered,alt,new Set(attempted),gaps);assert.equal(r?.item.meta.id??null,id);assert.equal(r?.source??null,source)}
assert.equal(chooseFollowupCandidate(ordered,[],new Set(['1','2']),['B']).item.meta.id,'4');
console.log('Adaptive candidate selection checks passed');
