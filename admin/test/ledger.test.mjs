import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {createLocalJWKSet, exportJWK, generateKeyPair, SignJWT} from 'jose';
import {createHandler} from '../src/worker.mjs';
import {verifyAccess} from '../src/access.mjs';

const base='https://admin.example.test';
const valid={kind:'expense',day:'2026-12-11',title:'Token thử nghiệm',category:'AI',amount:124000,note:'Dữ liệu giả'};
const migration=readFileSync(new URL('../migrations/0001_ledger.sql',import.meta.url),'utf8');

function fixture(access = async()=>({status:200})) {
  const sql=new DatabaseSync(':memory:');
  sql.exec(migration);
  const db={
    prepare(query) {
      let args=[];
      const statement={
        bind(...values){args=values;return statement;},
        run:()=>({meta:{changes:sql.prepare(query).run(...args).changes}}),
        all:()=>({results:sql.prepare(query).all(...args)})
      };
      statement.result=query.startsWith('SELECT') ? statement.all : statement.run;
      return statement;
    },
    async batch(list) {
      sql.exec('BEGIN');
      try {
        const results=list.map(s=>s.result());
        sql.exec('COMMIT');
        return results;
      } catch(e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    }
  };
  const handler=createHandler(access);
  const env={DB:db,ASSETS:{fetch:async()=>new Response('UI riêng')}};
  const request=(path,method='GET',payload,extra={})=>handler(new Request(base+path,{
    method,
    headers:{Origin:base,'X-GTK-Request':'ledger','Content-Type':'application/json',...extra},
    ...(payload!==undefined ? {body:JSON.stringify(payload)} : {})
  }),env);
  return {sql,request};
}

test('signatures, audience and owner are required before serving UI or data',async()=>{
  const {publicKey,privateKey}=await generateKeyPair('RS256',{extractable:true});
  const jwk={...await exportJWK(publicKey),kid:'test'};
  const keys=createLocalJWKSet({keys:[jwk]});
  const env={ACCESS_ISSUER:'https://gtk-test.cloudflareaccess.com',ACCESS_AUD:'ledger-test',OWNER_EMAIL:'owner@example.test'};
  const token=async(email,aud=env.ACCESS_AUD,exp='5m')=>new SignJWT({email})
    .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(env.ACCESS_ISSUER).setAudience(aud)
    .setSubject('sample').setIssuedAt().setExpirationTime(exp).sign(privateKey);
  const {request}=fixture(req=>verifyAccess(req,env,()=>keys));
  const header=async(...args)=>({'Cf-Access-Jwt-Assertion':await token(...args)});
  assert.equal((await request('/')).status,401);
  assert.equal((await request('/style.css')).status,401);
  assert.equal((await request('/api/ledger?month=2026-12')).status,401);
  assert.equal((await request('/','GET',undefined,await header('wrong@example.test'))).status,403);
  assert.equal((await request('/','GET',undefined,await header(env.OWNER_EMAIL,'wrong audience'))).status,401);
  assert.equal((await request('/','GET',undefined,await header(env.OWNER_EMAIL,env.ACCESS_AUD,'-5m'))).status,401);
  const spoof=await header(env.OWNER_EMAIL);
  const parts=spoof['Cf-Access-Jwt-Assertion'].split('.');
  parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
  assert.equal((await request('/','GET',undefined,{'Cf-Access-Jwt-Assertion':parts.join('.'),'Cf-Access-Authenticated-User-Email':env.OWNER_EMAIL})).status,401);
  const result=await request('/','GET',undefined,await header('OWNER@EXAMPLE.TEST'));
  assert.equal(result.status,200);assert.equal(await result.text(),'UI riêng');
  assert.equal(result.headers.get('Cache-Control'),'private, no-store');
  assert.equal((await fixture(verifyAccess).request('/')).status,503);
  const pair={...env,OWNER_EMAIL:' owner@example.test, , Second@Example.test '};
  const shared=fixture(req=>verifyAccess(req,pair,()=>keys)).request;
  assert.equal((await shared('/','GET',undefined,await header('second@example.test'))).status,200);
  assert.equal((await shared('/','GET',undefined,await header('owner@example.test'))).status,200);
  assert.equal((await shared('/','GET',undefined,await header('third@example.test'))).status,403);
  assert.equal((await shared('/','GET',undefined,await header(''))).status,403);
  assert.equal((await fixture(req=>verifyAccess(req,{...env,OWNER_EMAIL:' , '},()=>keys)).request('/','GET',undefined,await header(''))).status,503);
});

test('income and expense persist across requests, month isolation and stale edits are enforced',async()=>{
  const {request}=fixture();
  assert.equal((await request('/api/ledger','POST',valid,{Origin:'https://other.example.test'})).status,403);
  assert.equal((await request('/api/ledger','POST',valid,{'X-GTK-Request':''})).status,403);
  assert.equal((await request('/api/ledger','POST',{...valid,day:'2026-02-30'})).status,400);
  assert.equal((await request('/api/ledger','POST',{...valid,amount:2.5})).status,400);
  const create=await request('/api/ledger','POST',valid);
  assert.equal(create.status,201);
  const row=await create.json();
  await request('/api/ledger','POST',{...valid,kind:'income',day:'2026-11-01'});
  const read=async month=>(await request('/api/ledger?month='+month)).json();
  assert.equal((await read('2026-12')).entries.length,1);
  assert.equal((await read('2026-11')).entries[0].kind,'income');
  const path='/api/ledger/'+row.id;
  assert.equal((await request(path,'PUT',{...valid,rev:1,amount:130000})).status,200);
  assert.equal((await request(path,'DELETE',{rev:1})).status,409);
  assert.equal((await read('2026-12')).entries[0].amount,130000);
  assert.equal((await request(path,'DELETE',{rev:2})).status,200);
  assert.equal((await read('2026-12')).entries.length,0);
});

test('legacy AI backup maps VND expenses and budgets, reimport never overwrites, general JSON restores',async()=>{
  const {request}=fixture();
  const old={version:1,expenses:[{id:'abcde',name:'Thuê bao giả',date:'2026-12-12',value:120000,category:'Thuê bao',note:'mẫu'}],budgets:{'2026-12':500000}};
  const importFile=async data=>request('/api/backup','POST',data);
  assert.equal((await importFile({...old,expenses:[...old.expenses,{...old.expenses[0],id:'abcdf',date:'2026-02-30'}]})).status,400);
  assert.deepEqual(await (await importFile(old)).json(),{added:1,budgetsAdded:1,total:1});
  const get=async()=> (await request('/api/ledger?month=2026-12')).json();
  assert.equal((await get()).entries[0].category,'AI');
  assert.equal((await get()).entries[0].note,'Thuê bao · mẫu');
  await request('/api/ledger/ai-abcde','PUT',{...valid,amount:999,rev:1});
  await request('/api/ai-budget?month=2026-12','PUT',{amount:200000});
  assert.deepEqual(await (await importFile(old)).json(),{added:0,budgetsAdded:0,total:1});
  assert.equal((await get()).entries[0].amount,999);
  assert.equal((await get()).aiBudget,200000);
  const exported=await (await request('/api/backup')).json();
  const clean=fixture();
  assert.equal((await clean.request('/api/backup','POST',exported)).status,200);
  const restored=await (await clean.request('/api/ledger?month=2026-12')).json();
  assert.equal(restored.entries[0].amount,999);assert.equal(restored.aiBudget,200000);
});

test('import exceeding capacity rolls back the whole batch, including budget',async()=>{
  const {request,sql}=fixture();
  const insert=sql.prepare('INSERT INTO ledger(id,kind,day,title,category,amount,note) VALUES (?, ?, ?, ?, ?, ?, ?)');
  sql.exec('BEGIN');
  for(let i=0;i<4999;i++)insert.run('test-'+i,valid.kind,valid.day,valid.title,valid.category,valid.amount,valid.note);
  sql.exec('COMMIT');
  const result=await request('/api/backup','POST',{format:'gtk-ledger',version:1,
    entries:[{id:'new-1',...valid},{id:'new-2',...valid}],aiBudgets:{'2026-12':100000}});
  assert.equal(result.status,409);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ledger').get().n,4999);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ai_budgets').get().n,0);
});
