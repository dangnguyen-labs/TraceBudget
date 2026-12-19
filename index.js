const S=require('@sentry/node');
const prices={standard:12,express:18};
async function quote(client,cache=true){
 const messages=[{role:'user',content:'Use lookup to quote standard shipping on two orders, then give their total in USD.'}];
 const seen=new Map();let calls=0;
 for(let i=0;i<4;i++){
 const result=await S.startSpan({op:'gen_ai.chat',name:'chat shipping',attributes:{'gen_ai.operation.name':'chat','gen_ai.request.model':process.env.MODEL||'fixture'}},async span=>{
 const r=await client.chat.completions.create({model:process.env.MODEL||'fixture',messages,tools:[{type:'function',function:{name:'lookup',description:'USD per order',parameters:{type:'object',properties:{tier:{type:'string',enum:Object.keys(prices)}},required:['tier']}}}]});
 if(r.usage)span.setAttributes({'gen_ai.usage.input_tokens':r.usage.prompt_tokens,'gen_ai.usage.output_tokens':r.usage.completion_tokens});
 return r.choices[0].message});
 messages.push(result);
 if(!result.tool_calls?.length)return {answer:result.content,calls};
 for(const c of result.tool_calls){
 if(c.function.name!=='lookup')throw Error('Unsupported tool');
 const {tier}=JSON.parse(c.function.arguments);
 if(!Object.hasOwn(prices,tier))throw Error('Unknown tier');
 const hit=cache&&seen.has(tier);
 const value=await S.startSpan({op:'gen_ai.execute_tool',name:'execute_tool lookup',attributes:{'gen_ai.operation.name':'execute_tool','gen_ai.tool.name':'lookup','cache.hit':hit}},()=>{
 if(hit)return seen.get(tier);
 calls++;seen.set(tier,prices[tier]);return prices[tier]});
 messages.push({role:'tool',tool_call_id:c.id,content:String(value)});
 }}
 throw Error('Turn limit');
}
function fixture(){let n=0;return {chat:{completions:{create:async({messages})=>({choices:[{message:n++?{role:'assistant',content:String(messages.filter(m=>m.role==='tool').reduce((sum,m)=>sum+Number(m.content),0))}:{role:'assistant',tool_calls:['a','b'].map(id=>({id,type:'function',function:{name:'lookup',arguments:'{"tier":"standard"}'}}))}}]})}}}}
async function main(){
 for(const cache of [false,true]){
  const r=await quote(fixture(),cache);
  require('node:assert/strict').deepEqual(r,{answer:'24',calls:cache?1:2});
  console.log('OFFLINE FIXTURE',{cache,...r});
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
