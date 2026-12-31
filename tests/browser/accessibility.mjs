// Run with `npm run test:browser`. Uses its own database, never the real one.
import {B,b,mk,login,ok,tally,errors} from './lib.mjs'; import {readFileSync} from 'node:fs';
const axe=readFileSync('node_modules/axe-core/axe.min.js','utf8');
const p=await mk('owner');
const scan=async n=>{await p.waitForTimeout(700);await p.evaluate(axe);const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].html.slice(0,160)]));ok('axe '+n,!v.length,v)};
await p.goto(B+'/admin/login'); await scan('login'); await login(p,'owner@example.test');
for(const n of ['','/live','/orders','/kitchen','/menu','/menu?show=no-photo','/categories','/deals','/customers','/content','/delivery','/settings','/staff','/reports']){await p.goto(B+'/admin'+n);await scan(n||'/')}
await p.goto(B+'/admin/live'); await p.waitForTimeout(800); const card=p.locator('article button').first(); if(await card.count()){await card.click();await scan('order panel');await p.keyboard.press('Escape')} else console.log('no live order');
await p.goto(B+'/admin/menu'); await p.getByRole('button',{name:/^Edit /}).first().click(); await scan('editor');
await p.goto(B+'/admin/live'); await p.waitForTimeout(500); await p.getByRole('button',{name:/^Notifications/}).click(); await scan('alerts menu');
await p.keyboard.press('Tab'); ok('keyboard focus visible',await p.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle!=='none'||getComputedStyle(document.activeElement).boxShadow!=='none'));
tally(); await b.close();
