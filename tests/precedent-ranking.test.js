'use strict';
const assert=require('node:assert/strict');
const {titleSignals,rankMetadataRows,roundRobinUnique}=require('../lib/precedent-retrieval');
const checks=[
()=>titleSignals('임대차보증금 반환',['임대차보증금에서 당연히 공제'],'보증금 반환').queryBigramHits>0,
()=>titleSignals(null,['보증금'],'반환').titleAvailable===false,
()=>titleSignals('손해배상',['보증금'],'반환').queryBigramHits===0,
()=>rankMetadataRows([{id:'1',name:'손해배상'},{id:'2',name:'임대차보증금반환'}],['임대차보증금에서 당연히 공제'],'보증금 반환',()=>1)[0].row.id==='2',
()=>rankMetadataRows([{id:'1',name:''},{id:'2',name:''}],['보증금'],'반환',()=>1)[0].row.id==='1',
()=>rankMetadataRows([{id:'1',name:''},{id:'2',name:''}],['보증금'],'반환',x=>x.id==='2'?2:1)[0].row.id==='2',
()=>JSON.stringify(roundRobinUnique([[{id:'1'},{id:'2'}],[{id:'1'},{id:'3'},{id:'4'}]],x=>x.id,()=>true).map(x=>x.row.id))===JSON.stringify(['1','3','2','4']),
()=>JSON.stringify(roundRobinUnique([[{id:'1'},{id:'2'}],[{id:'2'},{id:'3'}]],x=>x.id,x=>x.id!=='1').map(x=>x.row.id))===JSON.stringify(['2','3']),
()=>roundRobinUnique([[],[]],x=>x.id,()=>true).length===0
];
checks.forEach((check,i)=>assert.ok(check(),'ranking check '+i));
console.log('Metadata ranking checks: '+checks.length+' passed');
