import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const rows=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith('{"cache":')).map(l=>JSON.parse(l));
assert.equal(rows.length,2);
const cards=rows.map(({cache,total,steps,reads},i)=>{
 assert.equal(cache,!!i);
 assert.equal(total,24);
 assert.equal(steps.length,2);
 assert.equal(reads,steps.filter(s=>!s.hit).length);
 assert.equal(reads,2-i);
 let input=0,output=0;
 const details=steps.map((s,j)=>{
  assert.equal(s.tool,'lookup');assert.equal(s.tier,'standard');
  assert.equal(s.hit,!!(i&&j));
  assert(Number.isSafeInteger(s.input)&&Number.isSafeInteger(s.output)&&s.input>0&&s.output>0);
  input+=s.input;output+=s.output;
  return '<section><b>Order '+(j?'B':'A')+' &middot; Standard</b><p>Qwen3 &nbsp; '+s.input+' in / '+s.output+' out</p><p>lookup &rarr; <strong>'+(s.hit?'cached price':'tariff read')+'</strong> &rarr; $12</p></section>';
 }).join('');
 return '<article><h2>Cache '+(cache?'on':'off')+'</h2><div>'+reads+' tariff '+(reads===1?'read':'reads')+'</div>'+details+'<footer>'+input+' in + '+output+' out &middot; $'+total+' quoted</footer></article>';
});
writeFileSync('report.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TraceBudget | Run comparison</title>
<style>*{box-sizing:border-box}body{margin:auto;max-width:980px;padding:4%;background:#0b1828;color:#edf6fa;font:17px/1.45 system-ui}h1{font-size:clamp(32px,5vw,56px);line-height:1.06;margin:16px 0}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:18px;margin:28px 0}article{background:#152d42;padding:24px;border-radius:17px}h2,small{font:700 14px monospace;letter-spacing:2px;text-transform:uppercase;color:#73e5ce}div{font-size:32px;font-weight:650}section,footer{margin-top:18px;padding-top:16px;border-top:1px solid #34506a}p{color:#bbcedf;margin:5px 0}article:last-child section:last-of-type strong{color:#ffcf83}footer{font-weight:bold}</style>
<small>TraceBudget / CPU run summary</small><h1>Two orders. One less tariff read.</h1><p>Recorded local inference on synthetic orders with Qwen3-0.6B Q8_0. This summary comes from the runner log. It is independent of the Sentry dashboard.</p>
<main>${cards.join('')}</main><p>Each parcel still needs a decision. The cache only reuses the price inside the lookup tool. The two model calls per batch remain.</p></html>`);
