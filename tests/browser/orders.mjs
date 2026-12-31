// Run with `npm run test:browser -- orders`. Uses its own database, never the real one.
import {B,D,b,mk,login,call,sql,wide,ok,tally,errors} from './lib.mjs'; import {readFileSync} from 'node:fs'; import {randomUUID} from 'node:crypto';
const axe=readFileSync('node_modules/axe-core/axe.min.js','utf8');
const scan=async(p,n)=>{await p.waitForTimeout(600);await p.evaluate(axe);const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].html.slice(0,200)]));ok('axe '+n,!v.length,v)};
const seen=(l,t=12000)=>l.first().waitFor({timeout:t}).then(()=>true,()=>false);
const gone=(l,t=12000)=>l.first().waitFor({state:'hidden',timeout:t}).then(()=>true,()=>false);
// Placed through the same public API the checkout uses.
const place=async(name,phone,mode='delivery',quantity=3)=>{const pickup=mode==='pickup';const r=await fetch(B+'/api/v1/orders',{method:'POST',headers:{'Content-Type':'application/json',Origin:B,'Idempotency-Key':randomUUID()},body:JSON.stringify({customer:{name,phone},mode,zoneId:pickup?null:'test-zone',address:pickup?'':'House 7, Test Street',addressDetails:'',instructions:'',paymentMethod:pickup?'CASH_AT_PICKUP':'CASH_ON_DELIVERY',items:[{productId:'plain-fries',variantId:null,addOnIds:[],quantity,instructions:''},{productId:'broast',variantId:'half',addOnIds:[],quantity:1,instructions:''}],expectedTotal:19900*quantity+119900+(pickup?0:10000)})});const j=await r.json();if(!j.data)throw new Error(JSON.stringify(j));return j.data.reference};
const m=await mk('owner'); await login(m,'owner@example.test'); const main=m.locator('main');
const row=r=>main.locator('tbody tr',{hasText:r}), card=r=>main.locator(`article[aria-label="Order ${r}"]`);
const idOf=r=>sql(`select id from orders where reference='${r}'`);

// 1. a new order while someone is on another page
await m.goto(B+'/admin/orders'); ok('empty state',await seen(main.getByText('No orders yet.')));
await m.goto(B+'/admin/menu'); await m.waitForTimeout(6500);
const one=await place('Ayesha Test','0300 1234567');
ok('alert on another page',await seen(m.getByText('New delivery order '+one))); ok('bell counts it',await seen(m.getByRole('button',{name:'Notifications, 1 waiting'}))); ok('tab title counts it',(await m.title()).startsWith('(1) '),await m.title());
ok('order number stays on one line',await m.getByText(one,{exact:true}).last().evaluate(e=>e.getClientRects().length)===1); await m.screenshot({path:D+'orders-alert.png'}); await scan(m,'new order alert');
await m.getByRole('button',{name:'Open order',exact:true}).click(); const panel=m.getByRole('dialog'); await seen(panel.getByText('Ayesha Test')); const t=await panel.innerText();
ok('panel has everything',[one,'Ayesha Test','0300 1234567','House 7, Test Street','Plain Fries','Broast','Half','Cash on delivery','Rs 1,896','Not paid yet','Delivery'].every(x=>t.toLowerCase().includes(x.toLowerCase())),t);
ok('drawer shows original pricing and address',['Delivery address','Rs 199 each','Rs 597','Rs 1,199','Subtotal','Rs 1,796','Delivery fee','Rs 100'].every(x=>t.includes(x)),t);
ok('one verified timeline event',await panel.locator('ol li').count()===1&&await seen(panel.locator('ol [aria-current=step]').getByText('Received')));
await scan(m,'order drawer');
await m.screenshot({path:D+'orders-panel.png'});
await m.setViewportSize({width:320,height:740});
await panel.evaluate(d=>Promise.all(d.getAnimations().map(a=>a.finished)));
ok('phone drawer content fits',await panel.evaluate(d=>[d,...d.children].every(el=>el.scrollWidth<=el.clientWidth)));
await m.keyboard.press('Escape');
await m.setViewportSize({width:1440,height:900});
ok('opening it stops the alert',await seen(m.getByRole('button',{name:'Notifications, 0 waiting'})));

// 2. All Orders keeps itself up to date
await m.goto(B+'/admin/orders'); await seen(row(one)); let r=await row(one).innerText();
ok('row has customer, products, payment, type, status, total',['Ayesha Test','0300 1234567','3×','Plain Fries','1×','Broast','Cash on delivery','Delivery','Received','Rs 1,896'].every(x=>r.toLowerCase().includes(x.toLowerCase())),r);
const two=await place('Bilal Test','0321 7654321','pickup',1); ok('a new order appears by itself',await seen(row(two)));
await call(m,`/orders/${idOf(one)}/status`,'PATCH',{status:'ACCEPTED',expectedStatus:'RECEIVED'}); ok('a status change appears by itself',await seen(row(one).getByText('Accepted')));
await call(m,`/orders/${idOf(one)}/status`,'PATCH',{status:'CANCELLED',expectedStatus:'ACCEPTED',note:'Browser test'}); ok('a cancelled one too',await seen(row(one).getByText('Cancelled')));
await m.screenshot({path:D+'orders-all.png'}); await scan(m,'all orders');
await row(one).getByRole('button',{name:one}).click();
await panel.getByRole('button',{name:'Timeline'}).click();
ok('cancellation stops timeline with staff reason',await panel.locator('ol li').count()===3&&await seen(panel.locator('ol [aria-current=step]').getByText('Browser test')));
await m.keyboard.press('Escape');

// 3. filters and search
const only=async(n,a,c)=>ok(n,await seen(row(a))&&await gone(row(c)));
await m.getByLabel('Order type').selectOption('pickup'); await only('pickup only',two,one); await m.getByLabel('Order type').selectOption('delivery'); await only('delivery only',one,two); await m.getByRole('button',{name:'Clear'}).click();
sql(`update orders set placed_at=now()-interval '1 day' where reference='${one}'`);
await m.getByLabel('Dates').selectOption('today'); await only('today',two,one); await m.getByLabel('Dates').selectOption('yesterday'); await only('yesterday',one,two); await m.getByLabel('Dates').selectOption('week'); ok('last 7 days',await seen(row(one))&&await seen(row(two)));
await m.getByLabel('Dates').selectOption('custom'); const day=sql("select to_char((now()-interval '1 day') at time zone 'Asia/Karachi','YYYY-MM-DD')"); await m.getByLabel('From').fill(day); await m.getByLabel('To',{exact:true}).fill(day); await only('chosen dates',one,two); await m.getByRole('button',{name:'Clear'}).click();
const search=m.getByLabel(/^Search by reference/); await search.fill('bilal'); await search.press('Enter'); await only('search by name',two,one); await search.fill('0300 1234567'); await search.press('Enter'); await only('search by number',one,two); await search.fill('nobody here'); await search.press('Enter'); ok('no match says so',await seen(main.getByText('No orders match.')));
ok('nothing private in the address',!/bilal|1234567|nobody/i.test(m.url())); await m.getByRole('button',{name:'Clear'}).click();

// 4. older pages survive a refresh
const many=[]; for(let i=0;i<4;i++)many.push(await place('Queue '+i,'0333 000000'+i,'pickup',1));
sql(`insert into orders select (jsonb_populate_record(o,jsonb_build_object('id',lpad(to_hex(n),8,'0')||'-0000-7000-8000-000000000000','reference','GZ-OLD'||lpad(n::text,5,'0'),'idempotency_key',gen_random_uuid(),'status','CANCELLED'))).* from orders o, generate_series(1,40) n where reference='${two}'`);
await m.reload(); await seen(row(many[3])); ok('25 at a time',await main.locator('tbody tr').count()===25); await m.getByRole('button',{name:'Show more'}).click(); await row('GZ-OLD00001').waitFor(); const n=await main.locator('tbody tr').count(); await m.waitForTimeout(11000); ok('loaded pages stay after a refresh',await main.locator('tbody tr').count()===n&&n===46,[n,await main.locator('tbody tr').count()]);
await m.route('**/orders/search',x=>x.abort()); await m.waitForTimeout(11000); ok('a failed refresh keeps the list',await main.locator('tbody tr').count()===n); await m.unroute('**/orders/search');

// 5. Live Orders
await m.goto(B+'/admin/live'); await seen(card(two)); r=await card(two).innerText(); ok('card shows the customer and items',['Bilal Test','0321 7654321','Plain Fries','Cash at pickup','Rs 1,398'].every(x=>r.toLowerCase().includes(x.toLowerCase())),r);
await m.screenshot({path:D+'orders-live.png'}); await scan(m,'live orders');
const find=m.getByLabel(/^Search open orders/); await find.fill('0321 7654'); ok('live search',await gone(card(many[0]))&&await seen(card(two))); ok('says what is hidden',await seen(main.getByText('4 open orders are hidden')));
const late=await place('Late Test','0345 1112223'); ok('a new order behind a filter is counted',await seen(main.getByText('5 open orders are hidden'))); await m.getByRole('button',{name:'Show all'}).click(); ok('and shown again',await seen(card(late))); ok('address on delivery cards',/House 7, Test Street/.test(await card(late).innerText()));
await m.getByRole('button',{name:'Table'}).click(); await seen(row(late)); ok('table has the customer',/Late Test/.test(await row(late).innerText())); for(const w of [390,1024]){await m.setViewportSize({width:w,height:850}); await m.waitForTimeout(300); const x=await main.locator('tbody tr').first().getByRole('button',{name:/^Accept/}).boundingBox(); ok(`Accept is in reach in the table at ${w}px`,x&&x.x>=0&&x.x+x.width<=w-16,x); await m.screenshot({path:D+`orders-live-table-${w}.png`})} await m.setViewportSize({width:1280,height:800}); await m.screenshot({path:D+'orders-live-table.png'}); await scan(m,'live table'); await m.getByRole('button',{name:'Board'}).click();

for(const w of [320,390,768,1024,1440]){await m.setViewportSize({width:w,height:850}); for(const u of ['/admin/orders','/admin/live']){await m.goto(B+u); await seen(m.getByText(late)); await m.waitForTimeout(400); ok(`${u} fits ${w}px`,await wide(m)<=0,await wide(m)); if(w===390)await m.screenshot({path:D+u.split('/').pop()+'-390-orders.png'})}}
ok('no script errors',!errors.length,errors); tally(); await b.close();
