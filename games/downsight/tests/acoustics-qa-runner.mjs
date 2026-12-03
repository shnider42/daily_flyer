/** Browser release checks for DownSight. Run with an installed Playwright and
 * Chromium; no package is downloaded by this harness. Serves only public/.
 * --public DIR chooses a preserved baseline; --output FILE writes a JSON report.
 * --performance runs the 30-second desktop cases. This is software-rendered
 * browser evidence, not a measurement of a player's physical GPU or speakers. */
import {createServer} from 'node:http';
import {createReadStream, existsSync} from 'node:fs';
import {stat, writeFile} from 'node:fs/promises';
import {resolve, extname, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const here=dirname(fileURLToPath(import.meta.url));
const argv=process.argv.slice(2), option=name=>{const n=argv.indexOf(name);return n<0?null:argv[n+1];};
const publicRoot=resolve(option('--public')||resolve(here,'../public'));
const require=createRequire(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? `${process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES}/` : import.meta.url);
const {chromium}=require('playwright');
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.wav':'audio/wav','.mp3':'audio/mpeg','.json':'application/json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/__qa'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>DownSight audio QA</title><button id="start">Audio QA</button>');return;}
  if(['/acoustics-qa.html','/acoustics-qa.mjs'].includes(path)){res.writeHead(200,{'Content-Type':mime[extname(path)]});createReadStream(resolve(here,path.slice(1))).pipe(res);return;}
  const file=resolve(publicRoot,`.${decodeURIComponent(path==='/'?'/index.html':path)}`);
  if(!file.startsWith(publicRoot+'/')){res.writeHead(403);res.end();return;}
  try{if(!(await stat(file)).isFile())throw Error();res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});createReadStream(file).pipe(res);}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=option('--url')||`http://127.0.0.1:${server.address().port}`;
const executablePath=option('--chromium')||['/usr/lib/chromium/chromium',chromium.executablePath()].find(existsSync);
if(!executablePath){await new Promise(r=>server.close(r));throw Error('No Chromium binary is installed. Provide --chromium /path/to/browser. This harness does not download dependencies or claim an unrun browser result.');}
const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results={url:base,publicRoot,conditions:'Headless Chromium; ANGLE/SwiftShader software rendering; DPR 1. Not physical hardware listening or Safari validation.',browser:browser.version(),checks:[],performance:[]};
const failures=[];
const check=async(name,work)=>{try{const evidence=await work();results.checks.push({name,pass:true,evidence});console.log(`PASS ${name}`);}catch(e){results.checks.push({name,pass:false,error:e.stack||String(e)});failures.push(name);console.error(`FAIL ${name}: ${e.message}`);}};
try{
  if(argv.includes('--performance')){
    for(const [width,height] of [[1280,720],[2560,1440]]){
      await check(`${width}×${height} foreground run`,async()=>{
        const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await page.goto(base,{waitUntil:'networkidle'});
        await page.waitForFunction(()=>window.downsight?.state?.audio);
        await page.evaluate(()=>{document.querySelector('[data-tab="settings"]').click();const field=(id,value)=>{const e=document.getElementById(id);if(e.type==='checkbox')e.checked=value;else e.value=String(value);e.dispatchEvent(new Event(e.type==='range'?'input':'change',{bubbles:true}));};field('touchMode',true);field('jams',false);field('volume',.5);document.querySelector('[data-tab="range"]').click();document.getElementById('start-button').click();});
        await page.waitForTimeout(6500);
        await page.evaluate(()=>{document.getElementById('pause-button').click();document.querySelector('[data-tab="settings"]').click();document.getElementById('measure-graphics').click();});
        await page.waitForFunction(()=>window.downsight.state.graphics.measurement,undefined,{timeout:45000});
        const state=await page.evaluate(()=>({version:window.downsight.version,graphics:window.downsight.state.graphics,audio:window.downsight.state.audio}));
        if(errors.length)throw Error(errors.join('\n'));
        results.performance.push(state);await page.close();return state;
      });
    }
  }
  if(!argv.includes('--performance-only')){
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    await page.goto(`${base}/__qa`);
    await check('public audio modules load without exceptions',()=>page.evaluate(async()=>{const audio=await import('/audio.mjs');const profiles=await import('/audio-profiles.mjs');return {audioExports:Object.keys(audio),profileExports:Object.keys(profiles)};}));
    await page.goto(`${base}/acoustics-qa.html`,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>window.acousticsQA);
    await page.locator('#run').click();
    await page.waitForFunction(()=>window.acousticsQA&&!window.acousticsQA.busy&&window.acousticsQA.checks.length>0,undefined,{timeout:120000});
    const pcm=await page.evaluate(()=>window.acousticsQA);
    for(const row of pcm.checks){results.checks.push(row);console.log(`${row.pass?'PASS':'FAIL'} ${row.name}`);if(!row.pass)failures.push(row.name);}
    await page.close();
  }
}finally{
  await browser.close();await new Promise(r=>server.close(r));
  results.failures=failures;const output=option('--output');if(output)await writeFile(resolve(output),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify({checks:results.checks.length,failures,performance:results.performance.map(p=>p.graphics.measurement)},null,2));
}
if(failures.length)process.exitCode=1;
