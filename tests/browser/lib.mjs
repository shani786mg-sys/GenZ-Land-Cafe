// Run with `npm run test:browser`. Uses its own database, never the real one.
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
export const B='http://localhost:3199', D='test-results/'; execSync('mkdir -p '+D);
export const sql=q=>execSync(`docker exec -i genz-land-db-1 sh -c 'psql -U $POSTGRES_USER -d genz_e2e -qtA'`,{input:q}).toString().trim();
let pass=0,fail=0; export const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x)?.slice(0,600)))};
export const tally=()=>{console.log(`${pass} passed, ${fail} failed`);if(fail)process.exitCode=1};
export const errors=[];
export const b=await chromium.launch({channel:'chrome'});
export const PW='browser test password';
export const mk=async(who,o={})=>{const c=await b.newContext({viewport:{width:1440,height:900},...o});
 await c.addInitScript(()=>{window.__notes=0;const s=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){window.__notes++;return s.apply(this,a)}});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(who+': '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of (4|5)\d\d|ERR_/.test(m.text()))errors.push(who+': '+m.text().slice(0,300))});return p};
export const login=async(p,email,path='/admin',pw=PW)=>{await p.goto(B+path);await p.fill('#email',email);await p.fill('#password',pw);await p.getByRole('button',{name:'Sign in'}).click();await p.waitForURL(u=>!u.pathname.includes('login'),{timeout:15000})};
export const wide=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
export const call=(p,path,method='GET',body)=>p.evaluate(async([path,method,body])=>{const r=await fetch('/api/v1/admin'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json().catch(()=>null)}},[path,method,body]);
