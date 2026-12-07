'use strict';
const assert=require('node:assert/strict');
const {generateSyntheticJson}=require('../lib/analysis-provider');
const env={GEMINI_API_KEY:'synthetic-placeholder',GEMINI_ANALYSIS_MODEL:'gemini-3.8-flash'};
(async()=>{
 let called=0;const transport=async(_url,opts)=>{called++;assert.ok(opts.signal);const e=Error('simulated');e.name='TimeoutError';throw e};
 for(const timeoutMs of [35000,50000])await assert.rejects(()=>generateSyntheticJson({provider:'gemini',system:'synthetic',input:'synthetic',env,transport,timeoutMs}),e=>e.message==='AI_UPSTREAM_TIMEOUT'&&e.phase==='headers'&&e.diagnostic.timeoutMs===timeoutMs);
 await assert.rejects(()=>generateSyntheticJson({provider:'gemini',system:'synthetic',input:'synthetic',env,transport,timeoutMs:60000}),/AI_TIMEOUT_CONFIG_INVALID/);
 assert.equal(called,2);
 const bodyTransport=async()=>({ok:true,json:async()=>{const e=Error('simulated');e.name='TimeoutError';throw e}});
 await assert.rejects(()=>generateSyntheticJson({provider:'gemini',system:'synthetic',input:'synthetic',env,transport:bodyTransport,timeoutMs:50000}),e=>e.message==='AI_UPSTREAM_TIMEOUT'&&e.phase==='body'&&e.diagnostic.timeoutMs===50000);
})().catch(e=>{console.error(e);process.exitCode=1});
