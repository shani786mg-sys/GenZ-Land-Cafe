import {B,D,b,mk,login,wide,ok,tally,errors,sql,call,PW} from './lib.mjs';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
const T=20000, seen=(l,t=T)=>l.first().waitFor({timeout:t}).then(()=>true,()=>false), gone=(l,t=T)=>l.first().waitFor({state:'detached',timeout:t}).then(()=>true,()=>false);
const settle=(p,t=700)=>p.waitForTimeout(t);
const owner=await mk('owner'); owner.on('dialog',d=>d.accept());
await login(owner,'owner@example.test');

// ---- 1. nothing configured: ordering can't open
const open=owner.getByRole('switch',{name:'Online ordering',exact:true});
await open.first().waitFor(); ok('open button is off while setup is missing',await open.first().isDisabled());
let r=await call(owner,'/ordering','PATCH',{enabled:true}); ok('server refuses too',r.status>=400&&sql('select ordering_enabled from restaurant_settings')==='f',r);

// ---- 2. configure through the screens
await owner.goto(B+'/admin/settings');
await owner.getByRole('button',{name:'Add hours on Monday'}).click(); await owner.getByLabel('Monday opens').fill('00:00'); await owner.getByLabel('Monday closes').fill('00:00');
await owner.getByRole('button',{name:"Use Monday's hours every day"}).click(); await owner.getByRole('button',{name:'Save hours'}).click(); ok('hours saved',await seen(owner.getByText('Opening hours saved.')));
await owner.getByLabel('Preparation time in minutes').fill('25'); await owner.locator('#preparation').getByRole('button',{name:'Save'}).click(); ok('preparation time saved',await seen(owner.getByText('Preparation time saved.')));
await owner.fill('#cancellation','TEST cancellation wording'); await owner.fill('#refund','TEST refund wording'); await owner.getByRole('button',{name:'Publish'}).click(); ok('policies saved',await seen(owner.getByText('Policies published.')));
await owner.getByLabel('Days to keep customer details').fill('90'); await owner.locator('#privacy').getByRole('button',{name:'Save'}).click(); ok('retention saved',await seen(owner.getByText('Privacy setting saved.')));
await owner.goto(B+'/admin/delivery');
await owner.getByRole('switch',{name:'Offer pickup'}).click(); await seen(owner.getByText('Pickup is offered.'));
await owner.getByRole('switch',{name:'Offer delivery'}).click(); await settle(owner,1200);
ok('delivery without an area is reported missing',/delivery area/i.test(JSON.stringify((await call(owner,'/ordering')).body)),(await call(owner,'/ordering')).body);
r=await call(owner,'/ordering','PATCH',{enabled:true}); ok('missing delivery setup keeps ordering shut',r.status>=400,r);
await owner.getByRole('button',{name:'Add an area'}).click(); await owner.getByLabel('Area name').fill('Test Zone'); await owner.getByRole('button',{name:'Save areas'}).click(); ok('blank charge is not guessed',await seen(owner.getByText(/enter the minimum order/)));
await owner.getByLabel('Minimum order, Rs').fill('500'); await owner.getByLabel('Travel time, minutes').fill('20'); await owner.getByLabel(/charge 1, delivery charge/).fill('100');
await owner.getByRole('button',{name:'Add a different charge'}).click(); await owner.getByLabel(/charge 2, orders from/).fill('2000'); await owner.getByLabel(/charge 2, delivery charge/).fill('0');
await owner.getByRole('button',{name:'Save areas'}).click(); ok('area saved',await seen(owner.getByText('Delivery areas saved.'))); await owner.screenshot({path:D+'delivery-settings.png'});

// ---- 3. staff: setup links
await owner.goto(B+'/admin/staff');
const links={};
for(const [n,e,role] of [['Omar Orders','om@example.test','ORDER_MANAGER'],['Second Manager','om2@example.test','ORDER_MANAGER'],['Kitchen Tablet','kitchen@example.test','KITCHEN_STAFF'],['Dina Delivery','rider@example.test','DELIVERY_MANAGER'],['Rana Manager','manager@example.test','RESTAURANT_MANAGER']]){
 await owner.getByRole('button',{name:'Add someone'}).click(); await owner.fill('#staff-name',n); await owner.fill('#staff-email',e); await owner.selectOption('#staff-role',role); await owner.getByRole('button',{name:/Add and get/}).click();
 links[e]=await owner.locator('[data-setup-link]').innerText(); await owner.keyboard.press('Escape'); await settle(owner,500);
}
ok('five people added',+sql('select count(*) from admin_users')===6); await settle(owner,3500); await owner.screenshot({path:D+'staff.png'});
ok('token is not stored as is',+sql(`select count(*) from admin_verifications where value like '%${links['om@example.test'].split('#')[1]}%' or identifier like '%${links['om@example.test'].split('#')[1]}%'`)===0);
const P={};
for(const [k,e,o] of [['om','om@example.test'],['om2','om2@example.test'],['kitchen','kitchen@example.test',{viewport:{width:1280,height:800},hasTouch:true}],['rider','rider@example.test',{viewport:{width:390,height:844}}],['manager','manager@example.test']]){
 const p=P[k]=await mk(k,o); p.on('dialog',d=>d.accept());
 await p.goto(links[e]); await p.fill('#password',PW); await p.fill('#again',PW); await p.getByRole('button',{name:'Save password'}).click(); await p.getByText('Your password is set').waitFor({timeout:T}); await p.getByRole('link',{name:'Go to sign in'}).click();
 await p.waitForURL(/login/); await p.fill('#email',e); await p.fill('#password',PW); await p.getByRole('button',{name:'Sign in'}).click(); await p.waitForURL(u=>!u.pathname.includes('login')&&!u.pathname.includes('set-password'),{timeout:T}); await p.locator('h1').waitFor();
}
const x=await mk('stranger'); await x.goto(links['om@example.test']); await x.fill('#password',PW+'2'); await x.fill('#again',PW+'2'); await x.getByRole('button',{name:'Save password'}).click(); ok('setup link works once',await seen(x.locator('[role=alert]:not(:empty)')));
ok('each role lands where it works',P.kitchen.url().endsWith('/admin/kitchen')&&P.rider.url().endsWith('/admin/live')&&P.om.url().endsWith('/admin'),[P.kitchen.url(),P.rider.url(),P.om.url()]);

// ---- 4. who may go where
for(const [k,path,allowed] of [['kitchen','/admin',0],['kitchen','/admin/live',0],['kitchen','/admin/orders',0],['kitchen','/admin/staff',0],['kitchen','/admin/reports',0],['kitchen','/admin/menu',1],['kitchen','/admin/customers',0],['rider','/admin/content',0],['om','/admin/deals',0],['om','/admin/content',0],['om','/admin/customers',1],['manager','/admin/deals',1],['manager','/admin/content',1],['rider','/admin/staff',0],['rider','/admin/kitchen',0],['om','/admin/settings',0],['om','/admin/staff',0],['om','/admin/reports',0],['manager','/admin/staff',0],['manager','/admin/reports',1],['manager','/admin/settings',1]]){
 await P[k].goto(B+path); await settle(P[k],300); ok(`${k} ${allowed?'opens':'is kept out of'} ${path}`,(new URL(P[k].url()).pathname===path)===!!allowed,P[k].url()); }
await P.om.goto(B+'/admin'); const nav=await P.om.locator('aside nav').innerText(); ok('menu lists only allowed pages',!/Settings|Deals|Content/.test(nav)&&/Overview\s+Online Orders\s+Products & Categories\s+Customers/.test(nav),nav);
const me=sql("select id from admin_users where email='manager@example.test'");
ok('manager cannot promote themselves',(await call(P.manager,'/staff/'+me,'PATCH',{role:'SUPER_ADMIN'})).status===403);
ok('owner cannot change own role',(await call(owner,'/staff/'+sql("select id from admin_users where email='owner@example.test'"),'PATCH',{role:'KITCHEN_STAFF'})).status>=400&&sql("select role_key from admin_users where email='owner@example.test'")==='SUPER_ADMIN');

// ---- 5. open ordering
await owner.goto(B+'/admin'); await open.first().click({timeout:T}); ok('ordering opened from the dashboard',await seen(owner.getByText('Online ordering enabled.'))); ok('and saved',sql('select ordering_enabled from restaurant_settings')==='t');

// ---- 6. a real customer orders
await P.om.goto(B+'/admin/live'); await P.om.mouse.click(700,600); await P.kitchen.goto(B+'/admin/kitchen'); await P.kitchen.mouse.click(600,600); await P.om2.goto(B+'/admin/live'); await P.rider.goto(B+'/admin/live'); await P.rider.mouse.click(200,700);
const c=await mk('customer',{viewport:{width:390,height:844}});
const cart=async(items)=>{await c.goto(B+'/menu');await c.evaluate(i=>localStorage.setItem('genz-cart-v1',JSON.stringify(i.map(x=>({variantId:null,addOnIds:[],quantity:1,instructions:'',...x})))),items);await c.goto(B+'/checkout')};
const checkout=async({mode,items,note})=>{ if(items)await cart(items); else await c.goto(B+'/checkout');
 await c.locator('main').getByText(mode==='pickup'?'Pickup':'Delivery',{exact:true}).first().click(); if(mode==='delivery'){await c.selectOption('#area','test-zone');await c.fill('#address','House 1, Secret Street')}
 await c.fill('#name','Browser Customer'); await c.fill('#phone','0300 1234567'); if(note)await c.fill('#instructions',note); await settle(c,1000);
 const n=c.locator('#cart-notice button'); if(await n.isVisible()){await n.click();await settle(c)}
 await c.getByRole('button',{name:/^Place order$/}).click(); await c.waitForURL(/\/order\/GZ-/,{timeout:T}); return c.url().split('/').pop() };
await c.goto(B+'/menu/starters',{waitUntil:'networkidle'}); await c.getByRole('button',{name:'Add Plain Fries to cart'}).click(); await settle(c,900);
const variantProduct=sql("select p.slug||'|'||v.code||'|'||v.name from product_variants v join products p on p.id=v.product_id order by p.slug, v.display_order limit 1").split('|');
await c.evaluate(([s,v])=>{const k=JSON.parse(localStorage['genz-cart-v1']);k[0].quantity=3;k.push({productId:s,variantId:v,addOnIds:[],quantity:1,instructions:'No onions please'});localStorage['genz-cart-v1']=JSON.stringify(k)},variantProduct);
// Three ways to be alerted: with sound (om), sound off (om2), desktop notification (manager)
await P.om2.getByRole('button',{name:'Turn on sound'}).click(); await P.om2.getByRole('button',{name:'Order sound'}).click(); await settle(P.om2,300); await P.om2.evaluate(()=>{window.__notes=0});
await P.manager.context().grantPermissions(['notifications'],{origin:B}); await P.manager.addInitScript(()=>{window.__shown=[];window.Notification=class{static permission='granted';static requestPermission=async()=>'granted';constructor(t,o){window.__shown.push(t+' '+o.body)}close(){}}});
await P.manager.goto(B+'/admin/live'); await P.manager.getByRole('button',{name:/^Notifications/}).click(); await P.manager.getByRole('switch',{name:'Desktop notifications'}).click(); await P.manager.keyboard.press('Escape');
const notes0=await P.om.evaluate(()=>window.__notes);
const A=await checkout({mode:'delivery',note:'Ring 03001234567 at the gate'}); console.log('order',A);
const card=(p,ref)=>p.locator(`article[aria-label="Order ${ref}"]`);
const t0=Date.now(); ok('order appears by itself',await seen(card(P.om,A),8000)); console.log('  after',Date.now()-t0,'ms');
await settle(P.om,400); const notes1=await P.om.evaluate(()=>window.__notes); ok('chime rang once',notes1-notes0===2,[notes0,notes1]);
ok('badge, title and highlight',(await P.om.locator('[data-alert-count]').innerText())==='1'&&(await P.om.title()).startsWith('(1)')&&await card(P.om,A).getAttribute('data-fresh')==='true',await P.om.title());
await settle(P.om,11000); ok('no repeated chime',(await P.om.evaluate(()=>window.__notes))===notes1); await P.om.reload(); await seen(card(P.om,A)); await P.om.mouse.click(700,850); await settle(P.om,6000); ok('no chime after a refresh',(await P.om.evaluate(()=>window.__notes))===0,await P.om.evaluate(()=>window.__notes));
const txt=await card(P.om,A).innerText(); ok('card shows what staff need',/Plain Fries/.test(txt)&&/3×/.test(txt)&&/No onions/.test(txt)&&/Test Zone/.test(txt)&&/Cash/i.test(txt)&&/Rs /.test(txt),txt); await P.om.screenshot({path:D+'live-new.png'});
ok('second manager sees it as well',await seen(card(P.om2,A)));
ok('sound off: silent, still badged and highlighted',(await P.om2.evaluate(()=>window.__notes))===0&&(await P.om2.locator('[data-alert-count]').innerText())==='1'&&await card(P.om2,A).getAttribute('data-fresh')==='true');
await seen(card(P.manager,A)); await settle(P.manager,500); const shown=await P.manager.evaluate(()=>window.__shown); ok('one desktop notification, no customer details',shown.length===1&&shown[0].includes(A)&&!/Browser Customer|Secret|1234567/.test(shown[0]),shown);
ok('kitchen sees nothing before acceptance',await card(P.kitchen,A).count()===0);
await card(P.om,A).getByRole('button').first().click(); await seen(P.om.getByRole('dialog').getByText('Browser Customer')); await settle(P.om); await P.om.screenshot({path:D+'panel.png'});
await P.om.waitForFunction(()=>!document.querySelector('[data-alert-count]')); ok('opening it clears the alert here',true); ok('and for the colleague',await P.om2.waitForFunction(()=>!document.querySelector('[data-alert-count]'),null,{timeout:12000}).then(()=>true,()=>false));
await P.om.keyboard.press('Escape'); await settle(P.om,500);

// ---- 7. two people press Accept at the same moment
await Promise.all([P.om,P.om2].map(p=>p.route('**/orders/live',r=>r.abort())));
const acc=p=>card(p,A).getByRole('button',{name:/^Accept/}); await Promise.all([acc(P.om).click(),acc(P.om2).click()]); await settle(P.om,1500);
ok('one acceptance recorded',+sql(`select count(*) from order_status_history h join orders o on o.id=h.order_id where o.reference='${A}' and to_status='ACCEPTED'`)===1);
await Promise.all([P.om,P.om2].map(p=>p.unroute('**/orders/live'))); await P.om2.waitForTimeout(6000);
ok('both screens agree',await card(P.om,A).getByRole('button',{name:/^Accept/}).count()===0&&await card(P.om2,A).getByRole('button',{name:/^Accept/}).count()===0);
ok('customer sees accepted',await seen(c.getByRole('heading',{level:1,name:/accepted/i}),30000));

// ---- 8. kitchen
ok('kitchen gets the order',await seen(card(P.kitchen,A))); await settle(P.kitchen,300); ok('kitchen chime',(await P.kitchen.evaluate(()=>window.__notes))===2,await P.kitchen.evaluate(()=>window.__notes));
const kt=await P.kitchen.locator('body').innerText(); ok('kitchen screen has no money or customer',!/Rs |Browser Customer|Secret Street|1234567|Cash/.test(kt)&&/No onions/.test(kt)&&/left a note/.test(kt),kt);
const feed=JSON.stringify((await call(P.kitchen,'/orders/live')).body); ok('nor does the data it receives',!/Browser Customer|Secret Street|1234567|CASH/.test(feed)&&/"totals":null/.test(feed),feed);
await P.kitchen.screenshot({path:D+'kitchen.png'});
await P.kitchen.getByRole('button',{name:`Start preparing, ${A}`}).click(); ok('preparing',await seen(P.kitchen.getByRole('button',{name:`Mark ready, ${A}`}))); const timer=()=>P.kitchen.getByRole('timer').first().innerText(); const a1=await timer(); await settle(P.kitchen,2200); ok('timer runs',a1!==await timer(),a1); await P.kitchen.screenshot({path:D+'kitchen-preparing.png'});
const dispatchPath='/orders/'+sql(`select id from orders where reference='${A}'`)+'/status';
ok('no early dispatch',(await call(P.rider,dispatchPath,'PATCH',{status:'OUT_FOR_DELIVERY',expectedStatus:'PREPARING'})).status===409);
ok('customer sees preparing',await seen(c.getByRole('heading',{level:1,name:/preparing/i}),15000));
await card(P.om,A).getByRole('button').first().click();
const drawer=P.om.getByRole('dialog'), timeline=drawer.getByRole('list',{name:'Status timeline'});
await drawer.getByRole('button',{name:'Timeline'}).click();
await P.kitchen.getByRole('button',{name:`Mark ready, ${A}`}).click(); ok('leaves the kitchen screen',await gone(card(P.kitchen,A)));
ok('kitchen cannot dispatch',(await call(P.kitchen,dispatchPath,'PATCH',{status:'OUT_FOR_DELIVERY',expectedStatus:'READY'})).status===403);
ok('drawer receives ready',await seen(timeline.locator('[aria-current=step]').getByText('Ready',{exact:true})));
ok('delivery ready is not pickup or dispatched',await seen(c.getByRole('heading',{level:1,name:/^ready$/i}),15000)&&await seen(c.getByText(/waiting to go out for delivery/)));
await c.route(`**/api/v1/orders/${A}`,r=>r.abort());
ok('failed poll keeps the verified status with warning',await seen(c.getByText(/last confirmed status/),15000)&&await c.getByRole('heading',{level:1,name:/^ready$/i}).isVisible());
await c.unroute(`**/api/v1/orders/${A}`);

// ---- 9. dispatch, complete, tracking
ok('rider is told',await seen(card(P.rider,A))&&await P.rider.waitForFunction(()=>document.querySelector('[data-alert-count]')?.textContent==='1',null,{timeout:12000}).then(()=>true,()=>false)); ok('rider sees it without scrolling',(await card(P.rider,A).boundingBox()).x<200); await P.rider.screenshot({path:D+'rider-live.png'});
await card(P.rider,A).getByRole('button',{name:/^Dispatch/}).click(); ok('customer sees on the way',await seen(c.getByRole('heading',{level:1,name:/way|out for delivery/i}),30000));
await card(P.rider,A).getByRole('button',{name:/^Complete/}).click(); ok('leaves the live list',await gone(card(P.rider,A)));
ok('customer sees completed',await seen(c.getByRole('heading',{level:1,name:/completed|delivered/i}),30000),await c.locator('h1').innerText()); await c.screenshot({path:D+'customer-completed.png'});
ok('database agrees',sql(`select status from orders where reference='${A}'`)==='COMPLETED');
ok('open drawer shows remote completion',await seen(timeline.locator('[aria-current=step]').getByText('Completed',{exact:true}),15000));
const times=l=>l.locator('time').evaluateAll(nodes=>nodes.map(n=>n.dateTime));
const staffTimes=await times(timeline), customerTimes=await times(c.locator('main ol'));
ok('six identical verified timestamps',staffTimes.length===6&&JSON.stringify(staffTimes)===JSON.stringify(customerTimes),[staffTimes,customerTimes]);
await drawer.getByRole('button',{name:'Timeline'}).click();
await P.om.screenshot({path:D+'delivery-timeline.png'});
await P.om.keyboard.press('Escape');

// ---- 10. pickup
const P1=await checkout({mode:'pickup',items:[{productId:'plain-fries',quantity:2}],note:'Extra napkins'}); await seen(card(P.om,P1)); await P.om.getByRole('button',{name:`Accept, ${P1}`}).click(); await P.kitchen.getByRole('button',{name:`Start preparing, ${P1}`}).click({timeout:T}); await P.kitchen.getByRole('button',{name:`Mark ready, ${P1}`}).click({timeout:T});
ok('customer told to collect',await seen(c.getByRole('heading',{level:1,name:/ready/i}),30000)); ok('pickup is not sent to the rider as ready delivery',await P.rider.locator('[data-alert-count]').count()===0);
await card(P.om,P1).getByRole('button').first().click({timeout:T}); const dlg=P.om.getByRole('dialog'); await dlg.getByRole('button',{name:/Record .* received/}).click(); ok('cash recorded',await seen(P.om.getByText('Cash recorded.'))); await dlg.getByRole('button',{name:/Complete/}).click(); await settle(P.om,900); await P.om.screenshot({path:D+'panel-completed.png'}); ok('collected',sql(`select status from orders where reference='${P1}'`)==='COMPLETED'); await P.om.keyboard.press('Escape');

// ---- 11. reject and cancel need reasons
const R=await checkout({mode:'pickup',items:[{productId:'plain-fries'}]}); await P.om.getByRole('button',{name:`Reject, ${R}`}).click({timeout:T}); const rd=P.om.getByRole('dialog'); await rd.getByRole('button',{name:'Reject order'}).click(); ok('reason is required',await seen(rd.getByText('Choose or type a reason.'))); await settle(P.om,400); await P.om.screenshot({path:D+'reject.png'}); await rd.getByRole('button',{name:'An item has run out'}).click(); await rd.getByRole('button',{name:'Reject order'}).click(); ok('rejected with reason',await gone(card(P.om,R))&&sql(`select note from order_status_history h join orders o on o.id=h.order_id where reference='${R}' and to_status='REJECTED'`)==='An item has run out');
ok('customer sees it was not accepted',await seen(c.getByRole('heading',{level:1,name:/not accepted|rejected|couldn.t|declined/i}),30000),await c.locator('h1').innerText()); ok('staff reason is not shown to them',!/run out/.test(await c.locator('main').innerText()));
const C=await checkout({mode:'pickup',items:[{productId:'plain-fries'}]}); await P.om.getByRole('button',{name:`Accept, ${C}`}).click({timeout:T}); await settle(P.om,800); await card(P.om,C).getByRole('button').first().click(); await P.om.getByRole('dialog').getByRole('button',{name:'Cancel order'}).click(); const cd=P.om.getByRole('dialog').last(); await cd.getByRole('button',{name:'The customer asked to cancel'}).click(); await cd.getByRole('button',{name:'Cancel order'}).click(); await settle(P.om,1200); ok('cancelled',sql(`select status from orders where reference='${C}'`)==='CANCELLED'); await P.om.keyboard.press('Escape'); await P.om.keyboard.press('Escape');

// ---- 12. menu edits show at once, history keeps its price
await P.manager.goto(B+'/admin/menu'); await P.manager.getByLabel('Search the menu').fill('plain fries'); await P.manager.getByRole('button',{name:'Edit Plain Fries'}).click(); await P.manager.getByRole('dialog').locator('input[inputmode=numeric]').fill('250'); await settle(P.manager,400); await P.manager.screenshot({path:D+'editor.png'}); await P.manager.getByRole('button',{name:'Save',exact:true}).click(); await settle(P.manager,500); await P.manager.screenshot({path:D+'price-check.png'}); await P.manager.getByRole('button',{name:'Change price'}).click(); await seen(P.manager.getByText('Plain Fries saved.'));
const priceOn=async()=>{const h=await(await fetch(B+'/menu/starters')).text();return /Rs(?:\s|<!-- -->|&nbsp;)*250/.test(h)}; ok('new price on the very next page load',await priceOn());
const old=(await call(P.om,'/orders/'+sql(`select id from orders where reference='${P1}'`))).body; ok('old order keeps Rs 199',JSON.stringify(old).includes('39800'),old);
await P.manager.getByRole('switch',{name:'Plain Fries available',exact:true}).click(); await seen(P.manager.getByText('Plain Fries is sold out.')); const h2=await(await fetch(B+'/menu/starters')).text(); ok('sold out on the next page load',/Sold out/i.test(h2));
await cart([{productId:'plain-fries'}]); ok('sold-out item is stopped at checkout',await seen(c.getByText(/Plain Fries can.t be ordered/)));
await P.manager.getByRole('switch',{name:'Plain Fries available',exact:true}).click(); await seen(P.manager.getByText('Plain Fries is available.'));
await sharp({create:{width:1000,height:800,channels:3,background:'#3355aa'}}).png().toFile('test-results/plain-fries.png'); writeFileSync('test-results/not-a-photo.png','hello');
await P.manager.goto(B+'/admin/menu?show=no-photo'); const pf=P.manager.getByLabel('Photo file for Plain Fries'); await pf.waitFor({state:'attached'}); await pf.setInputFiles('test-results/not-a-photo.png'); ok('bad file explained',await seen(P.manager.getByText(/can't be read as a photo/)));
await pf.setInputFiles('test-results/plain-fries.png'); await seen(P.manager.getByAltText('New photo for Plain Fries')); await settle(P.manager,400); await P.manager.screenshot({path:D+'photo-preview.png'}); await P.manager.getByRole('button',{name:'Save photo'}).click(); ok('photo saved',await seen(P.manager.getByText('Photo saved for Plain Fries.')));
const h3=await(await fetch(B+'/menu/starters')).text(); const m=h3.match(/\/media\/[a-f0-9]+\.webp|%2Fmedia%2F[a-f0-9]+\.webp/); ok('photo on the customer page at once',!!m); await c.goto(B+'/menu/starters',{waitUntil:'networkidle'}); ok('and it loads',await c.evaluate(()=>[...document.images].filter(i=>/media/.test(i.currentSrc)).every(i=>i.naturalWidth>0)&&[...document.images].some(i=>/media/.test(i.currentSrc)))); await c.screenshot({path:D+'customer-photo.png'});


// ---- 12b. add, archive, restore and reorder through the screens
{
 const m=P.manager, dlg=()=>m.locator('dialog[open]').first(), page=async u=>{const res=await fetch(B+u);return {status:res.status,html:await res.text()}};
 await sharp({create:{width:900,height:900,channels:4,background:{r:190,g:90,b:40,alpha:1}}}).png().toFile('test-results/new-item.png');
 await m.goto(B+'/admin/categories'); await m.getByRole('button',{name:'Add category'}).click(); await m.fill('#category-name','Rice Bowls'); await m.fill('#category-label','Rice bowl'); await dlg().locator('input[type=file]').setInputFiles('test-results/new-item.png'); await seen(dlg().getByAltText(/New photo/)); await settle(m,400); await m.screenshot({path:D+'category-new.png'}); await dlg().getByRole('button',{name:'Add category'}).click(); ok('category added',await seen(m.getByText(/Rice Bowls added/)));
 ok('empty category stays off the website',(await page('/menu/rice-bowls')).status===404&&!(await page('/menu')).html.includes('Rice Bowls'));
 await m.goto(B+'/admin/menu'); await m.getByRole('button',{name:'Add product'}).click(); await m.fill('#product-name','Peri Bowl'); await m.selectOption('#product-category','rice-bowls'); await m.fill('#product-description','Rice with peri chicken'); await dlg().locator('input[type=file]').setInputFiles('test-results/new-item.png'); await dlg().getByRole('button',{name:'Sizes'}).click(); await dlg().getByRole('button',{name:'Add a size'}).click();
 for(const [i,[n,d,pr]] of [['Mini','6"','300'],['Small','8"','450'],['Large','10"','700'],['Family','14"','1200']].entries()){const row=dlg().locator('ol > li').nth(i); await row.locator('input').nth(0).fill(n); await row.locator('input').nth(1).fill(d); await row.locator('input').nth(2).fill(pr)}
 await settle(m,300); await dlg().locator('ol').scrollIntoViewIfNeeded(); await m.screenshot({path:D+'product-new.png'}); await dlg().getByRole('button',{name:'Add product'}).click(); ok('product added and shown',await seen(m.getByText('Peri Bowl is on the website.')));
 const fresh=await page('/menu/rice-bowls'); ok('new page works on the next load',fresh.status===200&&fresh.html.includes('Peri Bowl'),fresh.status);
 const v=await mk('four-sizes',{viewport:{width:390,height:844}}); await v.goto(B+'/menu/rice-bowls',{waitUntil:'networkidle'}); await v.getByRole('button',{name:/choose size/i}).first().click(); await settle(v,500);
 for(const i of [0,3]){await v.locator('dialog input[type=radio]').nth(i).check({force:true}); await settle(v,600); const off=await v.evaluate(n=>{const h=document.querySelector('.option-highlight').getBoundingClientRect(),l=document.querySelectorAll('dialog label:has(input[type=radio])')[n].getBoundingClientRect();return Math.max(Math.abs(h.left-l.left),Math.abs(h.top-l.top),Math.abs(h.width-l.width),Math.abs(h.height-l.height))},i); ok('highlight covers option '+(i+1)+' of 4',off<1.5,off)}
 await v.screenshot({path:D+'four-sizes.png'}); await v.goto(B+'/',{waitUntil:'networkidle'}); await v.screenshot({path:D+'home-11-categories.png'}); ok('no sideways scroll with 11 categories',await wide(v)<=0); await v.setViewportSize({width:1280,height:850}); await settle(v,500); ok('nor on a laptop',await wide(v)<=0); await v.locator('.rail').scrollIntoViewIfNeeded(); await v.screenshot({path:D+'home-11-categories-wide.png'}); await v.context().close();
 // reorder
 await m.goto(B+'/admin/menu'); await m.getByLabel('Category',{exact:true}).selectOption('burgers'); await settle(m,300); const second=(await m.getByRole('button',{name:/^Move .* up$/}).nth(1).getAttribute('aria-label')).slice(5,-3); await m.getByRole('button',{name:`Move ${second} up`}).click(); ok('item moved',await seen(m.getByText(`${second} moved.`))); await m.screenshot({path:D+'products-order.png'});
 const html=(await page('/menu/burgers')).html, main=html.slice(html.indexOf('<main')); const names=sql("select p.name from products p join categories c on c.id=p.category_id where c.slug='burgers' and p.active order by p.display_order").split('\n'); ok('customers see the new order',names[0]===second&&main.indexOf(names[0])<main.indexOf(names[1]),names.slice(0,2));
 // featured star
 await m.getByRole('button',{name:`Feature ${second}`}).click(); ok('featured from the list',await seen(m.getByText(new RegExp(`${second} is (no longer )?featured`))));
 // archive and restore
 const before=sql("select id from products where slug='peri-bowl'"); await m.goto(B+'/admin/menu'); await m.getByLabel('Search the menu').fill('peri bowl'); await m.getByRole('button',{name:'Edit Peri Bowl'}).click(); await dlg().getByRole('button',{name:'Archive this product'}).click(); ok('archived',await seen(m.getByText('Peri Bowl is archived.'))); ok('gone on the next load',(await page('/menu/rice-bowls')).status===404);
 await m.getByRole('button',{name:/^Archived \(/}).click(); await settle(m,300); await m.screenshot({path:D+'archived.png'}); await m.getByRole('button',{name:'Restore Peri Bowl'}).click(); ok('restored hidden',await seen(m.getByText(/Peri Bowl is restored/))&&sql("select id::text||active::text||(archived_at is null)::text from products where slug='peri-bowl'")===before+'falsetrue');
 // archiving a category the homepage advertises
 await m.goto(B+'/admin/categories'); await m.getByRole('button',{name:'Edit Broast'}).click(); await dlg().getByRole('button',{name:'Archive this category'}).click(); await seen(m.getByText('Broast is archived.')); const home=(await page('/')).html; ok('homepage drops links to an archived category',!home.includes('href="/menu/broast"'));
 await m.getByRole('button',{name:/^Archived \(/}).click(); await m.getByRole('button',{name:'Restore Broast'}).click(); await seen(m.getByText(/Broast is restored/)); await m.getByRole('button',{name:/^All \(/}).click(); await m.getByRole('switch',{name:'Show Broast'}).click(); await seen(m.getByText('Broast is shown.')); ok('and gets them back',(await page('/')).html.includes('href="/menu/broast"'));
 for(const w of [320,390,768,1440]){await m.setViewportSize({width:w,height:850}); for(const u of ['/admin/menu','/admin/categories']){await m.goto(B+u); await m.locator('main li').first().waitFor(); ok(`${u} fits ${w}px`,await wide(m)<=0); if(w===390)await m.screenshot({path:D+u.split('/').pop()+'-390.png'})}} await m.setViewportSize({width:1440,height:900});
}

// ---- 13. emergency controls
const status=async()=>(await fetch(B+'/api/v1/ordering/status')).json();
await owner.goto(B+'/admin'); await settle(owner,1200); await owner.screenshot({path:D+'overview.png'}); await owner.screenshot({path:D+'overview-full.png',fullPage:true});
const sw=owner.getByRole('switch',{name:/delivery/i}).first(); console.log('  switch:',await sw.getAttribute('aria-label')); await sw.click(); await settle(owner,1200); ok('delivery paused is saved',sql('select delivery_paused from branches')==='t');
await cart([{productId:'plain-fries',quantity:3}]); await settle(c,800); await c.screenshot({path:D+'customer-delivery-paused.png'}); ok('customer cannot pick delivery',/delivery/i.test(await c.locator('main').innerText())&&JSON.stringify(await status()).includes('"pickup":true'),await status()); await sw.click(); await settle(owner,1000);
await open.first().click(); await settle(owner,1500); ok('everything stopped',sql('select ordering_enabled from restaurant_settings')==='f'); await cart([{productId:'plain-fries',quantity:3}]); await settle(c,800); ok('customer told',/paused/i.test(await c.locator('main').innerText()),(await c.locator('main').innerText()).slice(0,500)); await c.goto(B+'/menu'); ok('can still browse',await c.getByRole('button',{name:/^Add .* to cart/}).count()>5);
await open.first().click(); await settle(owner,1000); ok('opened again',sql('select ordering_enabled from restaurant_settings')==='t');

// ---- 14. printing
const pr=await owner.context().newPage(); const id=sql(`select id from orders where reference='${A}'`);
for(const k of ['receipt','kitchen']){ await pr.goto(B+`/admin/print/${k}/${id}`); await settle(pr,600); await pr.locator('.paper').screenshot({path:D+`print-${k}.png`}); const pdf=await pr.pdf({preferCSSPageSize:true,path:D+`print-${k}.pdf`}); const box=/MediaBox \[([^\]]+)\]/.exec(pdf.toString('latin1'))?.[1]; const w=+box.split(' ')[2]/72*25.4; const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length; ok(`${k} prints 80 mm wide on one page`,Math.abs(w-80)<.6&&pages===1,[w,pages,box]); const t=await pr.locator('.paper').innerText(); ok(k==='receipt'?'receipt is complete':'ticket has no money or customer',k==='receipt'?/Subtotal/.test(t)&&/Delivery charge/.test(t)&&/Total/.test(t)&&/Cash/.test(t)&&t.includes(A):!/Rs |Browser|Secret|1234567/.test(t)&&/No onions/.test(t),t); }
await P.kitchen.goto(B+`/admin/print/receipt/${id}`); ok('kitchen cannot open a receipt',!/Subtotal|Browser Customer/.test(await P.kitchen.locator('body').innerText()));

// ---- 15. figures
const totalA=+sql(`select total_minor from orders where reference='${A}'`), totalP=+sql(`select total_minor from orders where reference='${P1}'`);
const ov=(await call(owner,'/overview')).body; ok('sales equal the completed orders only',JSON.stringify(ov).includes(String(totalA+totalP)),ov);
await owner.goto(B+'/admin/reports'); await settle(owner,1200); await owner.screenshot({path:D+'reports.png',fullPage:true}); await owner.goto(B+'/admin/orders'); await settle(owner,1000); await owner.screenshot({path:D+'orders.png'});
await owner.getByLabel(/Search by reference/).fill('0300 1234567'); await owner.keyboard.press('Enter'); await settle(owner,1000); ok('search by number, not in the address bar',await owner.getByRole('button',{name:A}).count()>0&&!owner.url().includes('1234567'));

// ---- 16. lost connection, removed access
await P.om.route('**/orders/live',r=>r.abort()); ok('lost connection is announced',await seen(P.om.getByText('Not connected.'),25000)); await P.om.unroute('**/orders/live'); ok('and clears',await gone(P.om.getByText('Not connected.'),15000));
await owner.goto(B+'/admin/staff'); const row=owner.locator('li',{hasText:'om2@example.test'}); await row.getByRole('button',{name:'Deactivate'}).click(); await settle(owner,1500); ok('deactivated person is out at once',await P.om2.waitForURL(/login/,{timeout:15000}).then(()=>true,()=>false),P.om2.url());
for(const [k,path] of [['om','/admin/live'],['kitchen','/admin/kitchen'],['owner','/admin/reports'],['owner','/admin/orders'],['owner','/admin'],['owner','/admin/staff']]) for(const w of [390,768,1024,1440]){const p=k==='owner'?owner:P[k];await p.setViewportSize({width:w,height:900});await p.goto(B+path);await settle(p,700);const o=await wide(p);if(o>0)ok(`overflow ${path} ${w}`,false,o)}
await owner.setViewportSize({width:390,height:844}); await owner.goto(B+'/admin/reports'); await settle(owner,900); await owner.screenshot({path:D+'reports-m.png',fullPage:true});
ok('no script errors',!errors.length,errors); tally(); await b.close();
