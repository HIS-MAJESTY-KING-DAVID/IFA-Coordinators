import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { churchDate as calendarDate, annualStats, archiveYears, editableBoards, selectPublicBoards } from '../client/src/utils/calendar.ts';
import boardYears from '../server/board-years.js';

const { churchDate, nextMonth, readBoards, validateWritableBoards, assembleBoards } = boardYears;
const before = new Date('2026-12-31T22:59:59Z');
const after = new Date('2026-12-31T23:00:00Z');
const coords = [{ id: 'a', name: 'Current Name', stars: 3, available: true }];
const rows = [
    {id:'dec', month_start:'2026-12-01'},
    {id:'jan', month_start:'2027-01-01'},
    {id:'feb', month_start:'2027-02-01'}
];
const assignments = [
    {id:'1', board_id:'dec', date:'2026-12-25', type:'Friday', coordinator_id:'a'},
    {id:'2', board_id:'jan', date:'2026-12-25', type:'Friday', coordinator_id:'a'},
    {id:'3', board_id:'dec', date:'2026-12-27', type:'Sunday', coordinator_id:'a', is_joined:true},
    {id:'4', board_id:'jan', date:'2027-01-01', type:'Friday', coordinator_id:'a'},
    {id:'5', board_id:'jan', date:'2027-01-03', type:'Sunday', coordinator_id:'a', is_youth_sunday:true}
];
const logs = [{date:'2026-12-25',type:'Friday',coordinator_id:'a',coordinator_name:'Archived Name'}];
const history = assembleBoards(rows,assignments,coords,logs,'2027-01-01',false);

test('Douala new year begins at 23:00 UTC; next month crosses year', () => {
    assert.equal(churchDate(before),'2026-12-31');
    assert.equal(churchDate(after),'2027-01-01');
    assert.equal(calendarDate(before),churchDate(before));
    assert.equal(calendarDate(after),churchDate(after));
    assert.equal(nextMonth('2026-12'),'2027-01');
});

test('annual counters reset to zero, then count new completed meetings only', () => {
    assert.equal(annualStats(history,coords,'2026',churchDate(before))[0].count,1);
    assert.equal(annualStats(history,coords,'2027',churchDate(after))[0].count,0);
    assert.equal(annualStats(history,coords,'2027','2027-01-04')[0].count,1);
    assert.equal(annualStats(history,coords,'2026','2027-01-04')[0].count,1);
    assert.equal(coords[0].stars,3);
});

test('archive is read-only by year, includes historical names and deduplicates mislinked rows', () => {
    assert.deepEqual(archiveYears(history,'2027'),['2026']);
    assert.equal(history[0].assignments.length,2);
    assert.equal(history[0].assignments[0].coordinatorName,'Archived Name');
    assert.equal(annualStats(history,[],'2026','2027-01-01')[0].count,1);
    assert.deepEqual(editableBoards(history,'2027-01-01').map(b=>b.month),['2027-01','2027-02']);
    assert.equal(validateWritableBoards([history[0],history[1]], after).status,409);
    assert.equal(validateWritableBoards([history[1]], before),null);
    assert.equal(validateWritableBoards([history[1]], after),null);
});

test('invalid dates and month mismatches cannot be used to overwrite archived meetings', () => {
    assert.equal(validateWritableBoards([{month:'2027-01',assignments:[{date:'2026-12-25',type:'Friday'}]}],after).status,400);
    assert.equal(validateWritableBoards([{month:'2027-02',assignments:[{date:'2027-02-30',type:'Friday'}]}],after).status,400);
});

test('public board shows current and next months only; no old-year fallback', () => {
    assert.deepEqual(selectPublicBoards(history,'2026-12-31').map(b=>b.month),['2026-12','2027-01']);
    assert.deepEqual(selectPublicBoards(history,'2027-01-01').map(b=>b.month),['2027-01','2027-02']);
    assert.deepEqual(selectPublicBoards([history[0]],'2027-01-01'),[]);
    assert.deepEqual(assembleBoards(rows,assignments,coords,logs,'2027-01-01',true).map(b=>b.month),['2027-01','2027-02']);
});

test('archive read paginates 1000-row database pages, never writes, and is repeatable', async () => {
    const data = {boards:rows,assignments:[],coordinators:coords,lead_logs:logs};
    data.assignments = Array.from({length:1001},(_,i)=>({...assignments[0],id:String(i)}));
    const queries = [];
    const sb = {from(table) {
        return {select(){return this}, order(){return this}, range(a,b){
            queries.push([table,a,b]);
            return Promise.resolve({data:data[table].slice(a,b+1)});
        }};
    }};
    const result = await readBoards(sb,{now:after});
    assert.ok(queries.some(q=>q[0]==='assignments'&&q[1]===1000));
    assert.equal(result[0].assignments.length,1);
    assert.deepEqual(await readBoards(sb,{now:after}),result);
});

test('deployed Express API serves a protected archive and rejects archived writes', async () => {
    const current = churchDate().slice(0,7);
    const past = String(Number(current.slice(0,4))-1)+'-12';
    const db = { boards: [
        {id:'past',month_start:past+'-01'},
        {id:'current',month_start:current+'-01'},
        {id:'next',month_start:nextMonth(current)+'-01'}
    ], assignments: [], coordinators: coords, lead_logs: [] };
    let writeAttempts = 0;
    let leadLogsError = null;
    const storage = createServer((req,res)=>{
        if (req.method !== 'GET') { writeAttempts++; res.writeHead(500); res.end(); return; }
        const table = new URL(req.url,'http://localhost').pathname.split('/').pop();
        if (table === 'lead_logs' && leadLogsError) {
            res.writeHead(leadLogsError.status,{'Content-Type':'application/json'});
            res.end(JSON.stringify({code:leadLogsError.code,message:'fixture snapshot error'}));
            return;
        }
        const data = db[table];
        if (!data) { res.writeHead(404); res.end(); return; }
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify(data));
    });
    storage.listen(0,'127.0.0.1');
    await once(storage,'listening');
    const saved = {...process.env};
    let appServer;
    try {
        process.env.SUPABASE_URL = 'http://127.0.0.1:'+storage.address().port;
        process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key-never-used-in-production';
        process.env.DEFAULT_ADMIN_PASSWORD = 'fixture-password';
        delete process.env.ADMIN_PASSWORD_HASH;
        const require = createRequire(import.meta.url);
        const app = require('../api/index.js');
        appServer = app.listen(0,'127.0.0.1');
        await once(appServer,'listening');
        const base = 'http://127.0.0.1:'+appServer.address().port;
        const post = (path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        const publicResp = await fetch(base+'/api/boards');
        assert.equal(publicResp.status,200);
        assert.deepEqual((await publicResp.json()).map(b=>b.month),[current,nextMonth(current)]);
        assert.equal((await post('/api/boards/history',{password:'wrong'})).status,401);
        const hist = await post('/api/boards/history',{password:'fixture-password'});
        assert.equal(hist.status,200);
        assert.deepEqual((await hist.json()).map(b=>b.month),[past,current,nextMonth(current)]);
        assert.equal((await post('/api/boards',{password:'fixture-password',boards:[{month:past,assignments:[]}]})).status,409);
        // Production legacy schema lacks lead_logs; this optional table cannot break history.
        leadLogsError = { status:404, code:'PGRST205' };
        const legacy = await post('/api/boards/history',{password:'fixture-password'});
        assert.equal(legacy.status,200);
        assert.deepEqual((await legacy.json()).map(b=>b.month),[past,current,nextMonth(current)]);
        // Other archive failures are reported; the independent active route stays available.
        leadLogsError = { status:500, code:'XX000' };
        assert.equal((await post('/api/boards/history',{password:'fixture-password'})).status,503);
        const active = await post('/api/boards/active',{password:'fixture-password'});
        assert.equal(active.status,200);
        assert.deepEqual((await active.json()).map(b=>b.month),[current,nextMonth(current)]);
        assert.equal((await post('/api/boards/active',{password:'wrong'})).status,401);
        assert.equal(writeAttempts,0);
    } finally {
        if(appServer) { appServer.closeAllConnections(); await new Promise(r=>appServer.close(r)); }
        storage.closeAllConnections(); await new Promise(r=>storage.close(r));
        for(const k of Object.keys(process.env)) if(!(k in saved)) delete process.env[k];
        Object.assign(process.env,saved);
    }
});
