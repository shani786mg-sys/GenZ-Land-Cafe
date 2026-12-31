// Run with `npm run test:browser`. Uses its own database, never the real one.
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
const B='http://localhost:3199', D='test-results/'; execSync('mkdir -p '+D);
const sql=q=>execSync(`docker exec -i genz-land-db-1 sh -c 'psql -U $POSTGRES_USER -d genz_e2e -qtA'`,{input:q}).toString().trim();
let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x)))};
const b=await chromium.launch({channel:'chrome'});
const errors=[];
const mk=async(o={})=>{const c=await b.newContext({viewport:{width:390,height:844},...o});const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of (4|5)\d\d|ERR_FAILED/.test(m.text()))errors.push(m.text())});return p};
const orders=()=>+sql('select count(*) from orders');
const add=async(p,items)=>{await p.goto(B+'/menu');await p.evaluate(i=>localStorage.setItem('genz-cart-v1',JSON.stringify(i.map(x=>({variantId:null,addOnIds:[],quantity:1,instructions:'',...x})))),items)};
const settle=p=>p.waitForTimeout(900);
const fill=async(p,phone='0300 1234567')=>{await p.fill('#name','Browser Test');await p.fill('#phone',phone)};
const review=async p=>{const n=p.locator('#cart-notice button');if(await n.isVisible())await n.click()};
const place=p=>p.getByRole('button',{name:/^Place order$/});

// 1. real taps → pickup, with a fast double click
let p=await mk();
await p.goto(B+'/menu/starters',{waitUntil:'networkidle'});
await p.getByRole('button',{name:'Add Plain Fries to cart'}).click();
await p.waitForTimeout(900);
ok('added with seen price',(await p.evaluate(()=>JSON.parse(localStorage['genz-cart-v1'])[0].seenPrice))===19900);
await p.goto(B+'/checkout'); await p.locator('main').getByText('Pickup',{exact:true}).first().click(); await fill(p); await settle(p);
await p.screenshot({path:D+'checkout-mobile.png',fullPage:true});
await place(p).dblclick(); await p.waitForURL(/\/order\/GZ-/,{timeout:15000});
await p.getByRole('heading',{level:1,name:/order received/i}).waitFor();
ok('double click makes one order',orders()===1,orders());
ok('cart emptied',(await p.evaluate(()=>localStorage['genz-cart-v1']))==='[]');
const ref=p.url().split('/').pop();
await p.screenshot({path:D+'order-mobile.png',fullPage:true});
await p.reload(); await p.getByRole('heading',{level:1,name:/order received/i}).waitFor(); ok('confirmation survives refresh',orders()===1);
ok('no token in the address',!/token/i.test(p.url()));
const body=await p.locator('main').innerText(); ok('page shows no name or number',!/Browser Test|1234567/.test(body));
ok('never says accepted or paid',!/^(accepted|paid)$/im.test(body)&&/Not paid yet/.test(body),body);

// status change by staff appears without a reload
sql(`update orders set status='ACCEPTED' where reference='${ref}'; insert into order_status_history(id,order_id,from_status,to_status,created_at) select gen_random_uuid(),id,'RECEIVED','ACCEPTED',now() from orders where reference='${ref}'`);
await p.getByRole('heading',{level:1,name:/^accepted$/i}).waitFor({timeout:25000}).then(()=>ok('live status update',true),()=>ok('live status update',false));

// 2. another device: reference alone is not enough
let q=await mk({viewport:{width:1280,height:900}});
await q.goto(B+'/order/'+ref); await q.getByRole('heading',{name:'Find your order'}).waitFor(); ok('reference alone opens nothing',true);
await q.fill('#phone','03009999999'); await q.getByRole('button',{name:'Find my order'}).click(); await q.getByText("couldn't find an order").waitFor(); ok('wrong number refused',true);
await q.goto(B+'/track-order'); await q.fill('#reference',ref.toLowerCase()); await q.fill('#phone','+92 300 1234567'); await q.screenshot({path:D+'track.png'}); await q.getByRole('button',{name:'Find my order'}).click();
await q.getByRole('heading',{level:1,name:/accepted/i}).waitFor(); ok('right number opens it',true); await q.screenshot({path:D+'order-desktop.png'});

// 3. delivery validation + unknown fields focus
await add(p,[{productId:'starters/plain-fries',quantity:3}]); await p.goto(B+'/checkout'); await p.locator('main').getByText('Delivery',{exact:true}).first().click(); await settle(p);
ok('old cart ids still work',await p.getByText('Plain Fries').first().isVisible());
await place(p).click(); ok('focus goes to the first problem',(await p.evaluate(()=>document.activeElement.id))==='area'); 
await p.selectOption('#area','test-zone'); await p.fill('#address','House 1, Test Street'); await fill(p,'042 1234567'); await place(p).click();
ok('landline refused',await p.locator('#phone-error').isVisible()); await p.fill('#phone','0300-1234567'); await settle(p);
ok('delivery total shown',/Rs 697/.test(await p.locator('aside').innerText()),await p.locator('aside').innerText());

// 4. price changes while the customer is on the page
sql("update products set price_minor=22000 where slug='plain-fries'");
await place(p).click(); await p.getByText('Your cart has changed').waitFor(); const n1=orders();
ok('price change stops the order',n1===1&&/now Rs 220. It was Rs 199/.test(await p.locator('#cart-notice').innerText()),n1);
await p.screenshot({path:D+'changed.png',fullPage:true});
await place(p).click(); await p.waitForTimeout(500); ok('must be reviewed first',orders()===1);
await p.locator('#cart-notice button').click(); ok('new total shown',/Rs 760/.test(await p.locator('aside').innerText()));

// 5. connection drops after the café got the order
await p.route('**/api/v1/orders',async r=>{await r.fetch();await r.abort()},{times:1});
await settle(p); await place(p).click(); await p.getByText('The connection dropped').waitFor(); ok('order exists, reply lost',orders()===2,orders());
await p.reload(); await settle(p); await p.fill('#address','House 1, Test Street'); await fill(p); await settle(p); await place(p).click(); 
await p.waitForURL(/\/order\/GZ-/,{timeout:15000}).catch(()=>{}); ok('retry after refresh returns the same order',orders()===2&&/order\/GZ/.test(p.url()),[orders(),p.url(),await p.locator('#order-error').innerText().catch(()=>'')]);

// 5b. same, but edited before retrying
await add(p,[{productId:'plain-fries',quantity:3}]); await p.goto(B+'/checkout'); await p.selectOption('#area','test-zone'); await p.fill('#address','House 1, Test Street'); await fill(p); await settle(p); await review(p); await settle(p);
await p.route('**/api/v1/orders',async r=>{await r.fetch();await r.abort()},{times:1}); await place(p).click(); await p.getByText('The connection dropped').waitFor();
await p.fill('#instructions','Ring twice'); await place(p).click(); await p.getByText('earlier attempt went through').waitFor(); ok('edited retry is not a second order',orders()===3&&await p.getByRole('link',{name:/See order GZ-/}).isVisible(),orders());
await p.locator('#order-error').scrollIntoViewIfNeeded(); await p.screenshot({path:D+'earlier.png'});

// 6. sold out
await add(p,[{productId:'plain-fries',quantity:3},{productId:'saucy-wings'}]); sql("update products set available=false where slug='saucy-wings'");
await p.goto(B+'/cart'); await p.getByText('Saucy Wings can\'t be ordered').waitFor(); ok('sold-out item explained in the cart',true); await p.screenshot({path:D+'soldout.png'});
await p.locator('#cart-notice button').click(); ok('removed after review',(await p.evaluate(()=>JSON.parse(localStorage['genz-cart-v1']).length))===1);

// 7. below minimum, closed, off, database down
await add(p,[{productId:'plain-fries'}]); await p.goto(B+'/checkout'); await p.selectOption('#area','test-zone'); await p.getByText('The minimum order for Test Zone is Rs 500').waitFor(); ok('minimum order explained',true);
sql("update branch_hours set opens_at=600,closes_at=601"); await p.reload(); await p.getByText('The café is closed right now').waitFor(); ok('closed: button off',await p.getByRole('button',{name:'The café is closed'}).isDisabled()); await p.screenshot({path:D+'closed.png',fullPage:true});
sql("update branch_hours set opens_at=0,closes_at=0; update restaurant_settings set ordering_enabled=false");
await p.fill('#address','House 1, Test Street'); await p.evaluate(()=>localStorage.setItem('x','1')); await p.reload(); await p.waitForTimeout(1500);
ok('switched off: explained',/Online ordering is disabled/.test(await p.locator('main').innerText()));
sql("update restaurant_settings set ordering_enabled=true; update products set available=true,price_minor=case slug when 'plain-fries' then 19900 else price_minor end");
ok('orders in total',orders()===3,orders()); ok('no script errors',!errors.length,errors);
console.log(`${pass} passed, ${fail} failed`); if(fail) process.exitCode=1; await b.close();
