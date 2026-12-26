import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {createLocalJWKSet, exportJWK, generateKeyPair, SignJWT} from 'jose';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';
import {createHandler} from '../src/worker.mjs';
import {verifyAccess} from '../src/access.mjs';

const runtime=new Miniflare(convertV4MiniflareOptions({enableDevRegistry:false,workers:[{name:'ledger',modules:true,script:'export default {fetch(){return new Response()}}',
  d1Databases:{DB:'ledger-test'}}]}));
const DB=await runtime.getD1Database('DB');
const migration=name=>readFile(new URL('../migrations/'+name,import.meta.url),'utf8');
const [tables,trigger]=(await migration('0001_ledger.sql')).split('CREATE TRIGGER');
await DB.batch([...tables.split(';').filter(x=>x.trim()).map(x=>DB.prepare(x)),DB.prepare('CREATE TRIGGER'+trigger),
  DB.prepare(await migration('0002_subscriptions.sql')),DB.prepare(await migration('0003_subscription_method.sql'))]);
const env={DB, ACCESS_ISSUER:'https://gtk-test.cloudflareaccess.com', ACCESS_AUD:'isolated', OWNER_EMAIL:'test@example.test'};
const {publicKey,privateKey}=await generateKeyPair('RS256',{extractable:true});
const keys=createLocalJWKSet({keys:[{...await exportJWK(publicKey),kid:'test'}]});
const token=await new SignJWT({email:env.OWNER_EMAIL})
  .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(env.ACCESS_ISSUER).setAudience(env.ACCESS_AUD)
  .setSubject('fixture-token').setIssuedAt().setExpirationTime('15m').sign(privateKey);

const files={
  '/':['index.html','text/html; charset=utf-8'],
  '/gtk-mark.svg':['gtk-mark.svg','image/svg+xml'],
  '/style.css':['style.css','text/css'],
  '/subscriptions.js':['subscriptions.js','text/javascript'],
  '/app.js':['app.js','text/javascript']
};
env.ASSETS={async fetch(request){
  const file=files[new URL(request.url).pathname];
  if(!file)return new Response('Not found',{status:404});
  return new Response(await readFile(new URL('../public/'+file[0],import.meta.url)),{headers:{'Content-Type':file[1]}});
}};
const worker=createHandler(req=>verifyAccess(req,env,()=>keys));
const base='http://127.0.0.1:45973';

createServer(async(req,res)=>{
  try{
    if(req.url==='/ping'){res.end('ready');return;}
    const headers=new Headers(req.headers);
    if(headers.get('x-fixture-owner')==='yes')headers.set('Cf-Access-Jwt-Assertion',token);
    const body=['GET','HEAD'].includes(req.method) ? {} : {body:Readable.toWeb(req),duplex:'half'};
    const response=await worker(new Request(base+req.url,{method:req.method,headers,...body}),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error(e);res.writeHead(500);res.end('Fixture error');}
}).listen(45973,'127.0.0.1');
