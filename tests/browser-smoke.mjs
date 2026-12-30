// Run after npm --prefix client run build. Uses an isolated Chrome profile and fixture server.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import boardYears from '../server/board-years.js';

const { churchDate, nextMonth } = boardYears;
const date = churchDate(), month = date.slice(0,7), year = Number(date.slice(0,4));
const oldMonth = (year-1)+'-12', earlierMonth = (year-2)+'-12';
const coord = { id:'fixture',name:'Fixture Coordinator',stars:3,available:true };
const makeBoard = (month,name) => ({month,assignments:[{date:month+'-01',type:'Sunday',coordinatorId:name?'fixture':'',coordinatorName:name||''}]});
const boards = [makeBoard(earlierMonth,'Earlier Fixture'),makeBoard(oldMonth,'Archive Fixture'),makeBoard(month,''),makeBoard(nextMonth(month),'')];
const dist = resolve('client/dist');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
let writes = 0;
let failHistory = false;
const server = createServer(async(req,res)=>{
    const path = new URL(req.url,'http://localhost').pathname;
    if(path.startsWith('/api/')) {
        if(path==='/api/boards/history' && failHistory) {
            res.writeHead(503,{'Content-Type':'application/json'});
            res.end(JSON.stringify({error:'fixture history unavailable'}));return;
        }
        const result = path==='/api/health' ? {db_configured:true,env:'fixture'} :
            path==='/api/coordinators' ? [coord] : path==='/api/boards/history' ? boards : path==='/api/boards/active' ? boards.filter(b=>b.month.slice(0,4)>=String(year)) :
            path==='/api/boards' && req.method==='GET' ? boards : null;
        if(result===null) {writes++;res.writeHead(500);res.end();return;}
        res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));return;
    }
    const file = path.startsWith('/assets/') || path==='/logo.png' ? join(dist,path) : join(dist,'index.html');
    try {res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(await readFile(file));}
    catch {res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1'); await once(server,'listening');
const url = 'http://127.0.0.1:'+server.address().port;
const profile = await mkdtemp(join(tmpdir(),'ifa-archive-smoke-'));
const chrome = process.env.CHROME_BIN || ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(chrome,'Set CHROME_BIN to Chromium executable');
const child = spawn(chrome,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket;
const sleep = ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label) {
    for(let i=0;i<100;i++){const result=await fn();if(result)return result;await sleep(100);}
    throw Error('Timeout: '+label);
}
try {
    const port = await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null}},'Chrome port');
    const tabs = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket = new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await once(socket,'open');
    let id=0;
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{
        const n=++id;
        const listener=e=>{const m=JSON.parse(e.data);if(m.id!==n)return;socket.removeEventListener('message',listener);m.error?reject(Error(m.error.message)):resolve(m.result)};
        socket.addEventListener('message',listener);socket.send(JSON.stringify({id:n,method,params}));
    });
    const evaluate=async expression=>(await cdp('Runtime.evaluate',{expression,returnByValue:true})).result.value;
    const content=()=>evaluate('document.body?.innerText||""');
    await cdp('Page.navigate',{url});
    await until(async()=>(await content()).includes('Fixture')||(await content()).includes('IFA Coordination'),'Public Board');
    assert.ok(!(await content()).includes('Archive Fixture'));
    await evaluate('localStorage.setItem("isAdmin","true")');
    await cdp('Page.navigate',{url:url+'/admin'});
    await until(async()=>(await content()).includes(year+' Coordination Analytics'),'Current annual analytics');
    assert.ok((await content()).includes('0 completed coordination meetings'));
    await evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Archives").click()');
    await until(async()=>(await content()).includes('Archive Fixture'),'Latest archive');
    assert.ok((await content()).includes((year-1)+' Coordination Analytics'));
    assert.ok((await content()).includes('1 completed coordination meetings'));
    assert.ok(!(await content()).includes('REGENERATE BOARD'));
    await evaluate('(()=>{let s=document.querySelector("select");s.value="'+(year-2)+'";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await until(async()=>(await content()).includes('Earlier Fixture'),'Earlier archive');
    failHistory = true;
    await cdp('Page.navigate',{url:url+'/admin'});
    await until(async()=>(await content()).includes(year+' Coordination Analytics'),'Active boards with unavailable archive');
    assert.ok((await content()).includes('0 completed coordination meetings'));
    await evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Archives").click()');
    await until(async()=>(await content()).includes('Annual archives are temporarily unavailable'),'Archive failure notice');
    assert.ok(!(await content()).includes('No previous-year boards have been recorded'));
    assert.equal(writes,0);
    console.log('PASS: built app public route, admin current-year zero, archive selector and read-only annual breakdown (no writes).');
} finally {
    socket?.close();child.kill();await new Promise(r=>{if(child.exitCode!==null)r();else child.once('exit',r)});
    server.closeAllConnections();await new Promise(r=>server.close(r));
    if(resolve(profile).startsWith(resolve(tmpdir(),'ifa-archive-smoke-'))) await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
