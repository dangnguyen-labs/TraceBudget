import * as S from '@sentry/node';
import {getLlama,LlamaCompletion} from 'node-llama-cpp';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const path=process.argv[2];
assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),'9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031');
const llama=await getLlama({gpu:false,build:'never'});
const model=await llama.loadModel({modelPath:path});
const grammar=await llama.createGrammarForJsonSchema({type:'object',properties:{tool:{enum:['lookup','reject']},tier:{enum:['standard','express']}},required:['tool','tier'],additionalProperties:false});
const name='Qwen3-0.6B-Q8_0';
const modelAttrs={'gen_ai.provider.name':'llama.cpp','gen_ai.request.model':name};
async function decide(order){
 const ctx=await model.createContext({contextSize:512,threads:2});
 try{
 const seq=ctx.getSequence();
 const bot=new LlamaCompletion({contextSequence:seq});
 const prompt='<|im_start|>system\nReturn JSON only. Use lookup for shipping requests, reject unrelated queries. Choose standard for regular delivery, express for urgent delivery. Example: {"tool":"lookup","tier":"standard"}<|im_end|>\n<|im_start|>user\n'+order+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
 const tokens=model.tokenize(prompt,true);
 const response=await bot.generateCompletion(tokens,{grammar,seed:42,temperature:0,maxTokens:48});
 return {...JSON.parse(response),input:seq.tokenMeter.usedInputTokens,output:seq.tokenMeter.usedOutputTokens};
 }finally{await ctx.dispose()}
}
const orders=['Order A: quote standard shipping','Order B: quote standard shipping'];
const price={standard:12,express:18};

if(process.argv.includes('--send')){
 assert(process.env.SENTRY_DSN);
 const client=S.init({dsn:process.env.SENTRY_DSN,traceLifecycle:'static',tracesSampleRate:1,sendDefaultPii:false,sendClientReports:false,serverName:'local-test',beforeSend:()=>null,beforeSendTransaction(e){
 if(e.transaction!=='invoke_agent ShippingQuote')return null;
 delete e.request;delete e.user;delete e.breadcrumbs;delete e.modules;
 e.contexts={trace:e.contexts.trace};
 e.spans=e.spans.filter(s=>s.op?.startsWith('gen_ai.')||s.op==='price.read');
 console.log('event',e.event_id,e.spans.map(s=>s.op));return e;
 }});
 client.on('afterSendEvent',(event,response)=>console.log('ingest',event.event_id,response?.statusCode));
}
try{
 for(const cache of [false,true]){
 const result={cache,reads:0,total:0,steps:[]};
 await S.startSpan({name:'invoke_agent ShippingQuote',op:'gen_ai.invoke_agent',attributes:{...modelAttrs,'gen_ai.operation.name':'invoke_agent','gen_ai.agent.name':'ShippingQuote','cache.enabled':cache}},async root=>{
 if(process.argv.includes('--send'))result.trace=root.spanContext().traceId;
 const seen=new Map();
 for(const order of orders){
 const step=await S.startSpan({op:'gen_ai.chat',name:'chat '+name,attributes:{...modelAttrs,'gen_ai.operation.name':'chat'}},async s=>{
 const d=await decide(order);
 s.setAttributes({'gen_ai.usage.input_tokens':d.input,'gen_ai.usage.output_tokens':d.output,'gen_ai.response.model':name});
 return d;
 });
 assert.equal(step.tool,'lookup');assert.equal(step.tier,'standard');
 const hit=cache&&seen.has(step.tier);
 result.total+=await S.startSpan({op:'gen_ai.execute_tool',name:'execute_tool lookup',attributes:{'gen_ai.operation.name':'execute_tool','gen_ai.tool.name':'lookup','cache.hit':hit,'shipping.tier':step.tier}},()=>{
 if(hit)return seen.get(step.tier);
 return S.startSpan({op:'price.read',name:'read synthetic tariff'},()=>{result.reads++;seen.set(step.tier,price[step.tier]);return price[step.tier]});
 });
 result.steps.push({...step,hit});
 }
 root.setAttributes({'quote.usd':result.total,'price.reads':result.reads});
 });
 console.log(JSON.stringify(result));
 assert.equal(result.total,24);assert.equal(result.reads,cache?1:2);
 }
}finally{await model.dispose();await llama.dispose();await S.close(10000)}


