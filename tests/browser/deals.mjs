// Run with `npm run test:browser -- deals`. Uses its own database, never the real one.
// The offers below exist only in that database.
import {B,D,b,mk,login,call,sql,wide,ok,tally,errors} from './lib.mjs'; import {readFileSync} from 'node:fs'; import sharp from 'sharp';
const axe=readFileSync('node_modules/axe-core/axe.min.js','utf8');
const scan=async(p,n)=>{await p.waitForTimeout(600);await p.evaluate(axe);const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].html.slice(0,200)]));ok('axe '+n,!v.length,v)};
const seen=(l,t=8000)=>l.first().waitFor({timeout:t}).then(()=>true,()=>false);
const gone=(l,t=8000)=>l.first().waitFor({state:'hidden',timeout:t}).then(()=>true,()=>false);
const photo=async(name,color)=>({name,mimeType:'image/png',buffer:await sharp({create:{width:700,height:500,channels:3,background:color}}).png().toBuffer()});
const text=p=>p.locator('main').innerText();
const m=await mk('owner'), c=await mk('customer',{viewport:{width:390,height:844}});
const dlg=()=>m.getByRole('dialog'); m.on('dialog',d=>d.accept());

// 1. nothing invented
await c.goto(B+'/deals'); ok('no deals to begin with',await seen(c.getByRole('heading',{name:/No deals running/i})),await c.locator('body').innerText());
await c.goto(B+'/'); ok('homepage has no deals section',await c.locator('#deals-title').count()===0);
await login(m,'owner@example.test'); await m.goto(B+'/admin/deals'); ok('admin says none yet',await seen(m.getByText('No deals yet.')));
await m.screenshot({path:D+'deals-empty.png'}); await scan(m,'deals, empty');

// 2. a combo
await m.getByRole('button',{name:'Add deal'}).click(); await dlg().getByLabel('Name').fill('Test Box');
const pick=dlg().getByLabel('Add an item to the combo');
await pick.selectOption('plain-fries/'); await dlg().getByLabel('How many Plain Fries').fill('2'); await pick.selectOption('broast/half');
await dlg().getByLabel('Combo price, Rs').fill('1600'); await dlg().getByRole('button',{name:'Add deal'}).click();
ok('a combo that saves nothing is refused',await seen(dlg().getByRole('alert').getByText(/Rs 1,597 bought one by one/)));
await dlg().getByLabel('Combo price, Rs').fill('1400'); ok('saving shown while typing',await seen(dlg().getByText(/Customers save Rs 197/)));
await dlg().locator('input[type=file]').setInputFiles(await photo('box.png','#b5651d')); await seen(dlg().locator('img'));
await scan(m,'combo editor'); await m.screenshot({path:D+'deal-combo-editor.png'});
await dlg().getByRole('button',{name:'Add deal'}).click(); ok('added switched off',await seen(m.getByText('Test Box saved, switched off.'))&&sql("select active from deals")==='f');
await c.goto(B+'/deals'); ok('customers don\'t see it yet',/No deals running/i.test(await text(c)));
await m.getByRole('switch',{name:'Test Box active'}).click(); ok('switched on',await seen(m.getByText('Test Box is on.')));
await c.goto(B+'/deals'); let t=await text(c); ok('combo shown with its real saving',/Test Box/i.test(t)&&/Rs 1,400/.test(t)&&/Rs 1,597/.test(t)&&/Save Rs 197/.test(t),t);

// 3. a percentage off chosen products
await m.getByRole('button',{name:'Add deal'}).click(); await dlg().getByRole('button',{name:'Percent off'}).click(); await dlg().getByLabel('Name').fill('Starter Test');
await dlg().getByRole('button',{name:'Add deal'}).click(); ok('needs a value',await seen(dlg().getByRole('alert').getByText(/1 to 90%/)));
await dlg().getByLabel('Percent off').fill('10'); await dlg().getByLabel('Search products to include').fill('plain fries'); await dlg().getByRole('checkbox',{name:'Plain Fries'}).check();
await dlg().getByLabel('Search products to include').fill(''); await dlg().getByRole('checkbox',{name:'All Classic Pizzas'}).check(); await dlg().getByRole('switch',{name:'Active'}).click();
await scan(m,'discount editor'); await m.screenshot({path:D+'deal-discount-editor.png'}); await dlg().getByRole('button',{name:'Add deal'}).click(); ok('discount is on',await seen(m.getByText('Starter Test saved.')));
await c.goto(B+'/menu/starters'); const card=c.locator('article',{hasText:'Plain Fries'}).first(); t=await card.innerText(); await c.waitForTimeout(900); await card.scrollIntoViewIfNeeded(); ok('card shows both prices',/Rs 179/.test(t)&&/Rs 199/.test(t)&&/10% off/.test(t),t); await c.screenshot({path:D+'deals-cards-mobile.png'});
await c.goto(B+'/menu/classic-pizzas'); await c.getByRole('button',{name:/^Choose size/}).first().click(); await c.getByRole('dialog').locator('fieldset label').first().click(); await c.waitForTimeout(500); ok('sizes show the lower price',/Usually/.test(await c.getByRole('dialog').innerText())); await c.screenshot({path:D+'deals-dialog-mobile.png'}); await scan(c,'product dialog with an offer');

// 4. an order-wide deal and a code, in the admin
await m.getByRole('button',{name:'Add deal'}).click(); await dlg().getByRole('button',{name:'Rupees off'}).click(); await dlg().getByLabel('Name').fill('Big Order Test'); await dlg().getByRole('button',{name:'Whole menu'}).click();
await dlg().getByLabel('Rupees off').fill('300'); await dlg().getByRole('button',{name:'Add deal'}).click(); ok('needs a minimum order',await seen(dlg().getByRole('alert').getByText(/minimum order must be more/i)));
await dlg().getByLabel('Minimum order, Rs').fill('3000'); await dlg().getByLabel('Ends').fill('2031-01-31T23:30'); await dlg().getByRole('switch',{name:'Active'}).click(); await dlg().getByRole('button',{name:'Add deal'}).click(); ok('order deal is on',await seen(m.getByText('Big Order Test saved.')));
ok('the end is Lahore time',sql("select to_char(ends_at at time zone 'UTC','YYYY-MM-DD HH24:MI') from deals where slug='big-order-test'")==='2031-01-31 18:30');
await m.screenshot({path:D+'deals-list.png'}); await scan(m,'deals list');
await c.goto(B+'/checkout'); ok('no code field while there are no codes',await c.locator('#promo-code').count()===0);
await m.getByRole('button',{name:'Promo codes'}).click(); await m.getByRole('button',{name:'Add promo code'}).click(); await dlg().getByLabel('Code',{exact:true}).fill('test50'); await dlg().getByLabel('Percent off').fill('50'); await dlg().getByLabel('Uses in total').fill('1'); await dlg().getByRole('switch',{name:'Active'}).click();
await scan(m,'code editor'); await m.screenshot({path:D+'deal-code-editor.png'}); await dlg().getByRole('button',{name:'Add code'}).click(); ok('code is on',await seen(m.getByText('TEST50 saved.'))); await m.screenshot({path:D+'codes-list.png'});

// 5. the customer uses them
await c.goto(B+'/deals'); await c.waitForTimeout(700); await c.screenshot({path:D+'deals-mobile.png',fullPage:true}); await scan(c,'deals page'); ok('terms are written out',/On orders of Rs 3,000 or more/.test(await text(c))&&/Until 31 Jan 2031/.test(await text(c)));
await c.goto(B+'/'); await c.locator('#deals-title').scrollIntoViewIfNeeded(); await c.waitForTimeout(700); await c.screenshot({path:D+'home-deals-mobile.png'}); await scan(c,'homepage with deals');
await c.goto(B+'/menu'); await c.fill('#menu-search','test box'); ok('search finds the combo',await seen(c.locator('article',{hasText:'Test Box'})));
await c.getByRole('button',{name:'Add Test Box to cart'}).click(); await c.waitForTimeout(1200); await c.fill('#menu-search','plain fries'); await c.getByRole('button',{name:'Add Plain Fries to cart'}).click(); await c.waitForTimeout(1200);
ok('mobile bar takes the discount off',/Rs 1,579/.test(await c.getByRole('region',{name:'Cart'}).innerText())&&/Rs 20 off/.test(await c.getByRole('region',{name:'Cart'}).innerText()),await c.getByRole('region',{name:'Cart'}).innerText());
await c.goto(B+'/cart'); await c.waitForTimeout(700); t=await text(c); ok('cart names the deal',/Starter Test/.test(t)&&/Rs 1,579/.test(t)&&/2 × Plain Fries, 1 × Broast \(Half\)/.test(t),t); await c.screenshot({path:D+'deals-cart-mobile.png',fullPage:true});
await c.goto(B+'/checkout'); await c.locator('main').getByText('Pickup',{exact:true}).first().click(); await c.fill('#name','Browser Test'); await c.fill('#phone','0300 1234567');
await c.fill('#promo-code','NOPE'); await c.keyboard.press('Enter'); ok('a wrong code is explained, and Enter places nothing',await seen(c.getByText("That promo code isn't valid."))&&sql('select count(*) from orders')==='0'); await scan(c,'checkout, wrong code');
await c.fill('#promo-code','test50'); await c.getByRole('button',{name:'Apply'}).click(); ok('a right code is applied',await seen(c.getByText('takes Rs 100 off.'))); t=await c.locator('aside').innerText(); ok('and replaces the deal, not added to it',/Code TEST50/.test(t)&&!/Starter Test/.test(t)&&/Rs 1,499/.test(t),t); await c.screenshot({path:D+'checkout-code-mobile.png',fullPage:true}); await scan(c,'checkout with a code');
// the deal ends while the customer fills in the form
await c.getByRole('button',{name:'Remove',exact:true}).click(); ok('back to the deal',await seen(c.locator('aside').getByText('Starter Test'))); await c.waitForTimeout(900);
await call(m,'/deals/starter-test','PATCH',{active:false}); await c.getByRole('button',{name:'Place order',exact:true}).click(); ok('an ended deal stops the order',await seen(c.locator('#order-error'))&&sql('select count(*) from orders')==='0'); ok('and the page shows the real total',await seen(c.locator('aside').getByText('Rs 1,599').last())&&await gone(c.locator('aside').getByText('Starter Test')));
await c.fill('#promo-code','TEST50'); await c.getByRole('button',{name:'Apply'}).click(); await seen(c.getByText('takes Rs 100 off.')); await c.getByRole('button',{name:'Place order',exact:true}).click(); await c.waitForURL(/\/order\/GZ-/,{timeout:15000}).catch(()=>{});
ok('order placed with the code',sql("select discount_minor||' '||discount_label||' '||total_minor from orders")==='10000 Code TEST50 149900',sql('select discount_minor,discount_label,total_minor from orders')); ok('order page names it',await seen(c.getByText('Code TEST50')));
ok('code used once',sql("select used_count from promo_codes")==='1'); await m.reload(); await m.getByRole('button',{name:'Promo codes'}).click(); ok('admin shows it used up',await seen(m.getByText('Used up'))&&await seen(m.getByText(/Used 1 of 1/)));

// 6. a deal ends on an open page, by itself
const ends=new Date(Date.now()+12000).toISOString(); const box=(await call(m,'/deals')).body.data.deals.find(d=>d.id==='test-box');
const r=await call(m,'/deals/test-box','PATCH',{details:{kind:'combo',title:box.title,description:null,price:box.price,items:box.items.map(({productId,variantId,quantity})=>({productId,variantId,quantity})),startsAt:null,endsAt:ends}}); ok('end date saved',r.status===200,r);
await c.goto(B+'/deals'); ok('still there',await c.locator('article',{hasText:'Test Box'}).count()===1); ok('leaves the open page when it ends',await gone(c.locator('article',{hasText:'Test Box'}),20000));
await c.goto(B+'/deals'); await c.reload(); ok('and stays gone',await gone(c.locator('article',{hasText:'Test Box'}),4000));

// 7. archive, restore, narrow screens
await m.goto(B+'/admin/deals'); ok('shown as ended',await seen(m.locator('li',{hasText:'Test Box'}).getByText('Ended',{exact:true})));
await m.getByRole('button',{name:'Edit Test Box'}).click(); await dlg().getByRole('button',{name:'Archive'}).click(); await seen(m.getByText('Test Box is archived.')); await m.getByRole('button',{name:/^Archived \(1/}).click(); await m.getByRole('button',{name:'Restore'}).click(); ok('restored switched off',await seen(m.getByText(/Test Box is restored/))&&sql("select active from deals where slug='test-box'")==='f');
await call(m,'/deals/starter-test','PATCH',{active:true}); await call(m,'/deals/test-box','PATCH',{details:{kind:'combo',title:'Test Box',description:'A long description to see how it wraps on a narrow phone.',price:140000,items:[{productId:'plain-fries',variantId:null,quantity:2},{productId:'broast',variantId:'half',quantity:1}],startsAt:null,endsAt:null},active:true});
for(const w of [320,390,768,1440]){await m.setViewportSize({width:w,height:850}); await m.goto(B+'/admin/deals'); await m.locator('main li').first().waitFor(); ok(`admin fits ${w}px`,await wide(m)<=0,await wide(m)); if(w===390)await m.screenshot({path:D+'deals-admin-390.png'});
 await c.setViewportSize({width:w,height:850}); for(const u of ['/deals','/','/menu']){await c.goto(B+u); await c.waitForTimeout(500); ok(`${u} fits ${w}px`,await wide(c)<=0,await wide(c)); if(u==='/deals'&&w!==390)await c.screenshot({path:D+`deals-${w}.png`,fullPage:true})}}
ok('no script errors',!errors.length,errors); tally(); await b.close();
