// Run with `npm run test:browser`. Uses its own database, never the real one.
import pw from 'playwright-core'; import fs from 'fs';
const B='http://localhost:3199',b=await pw.chromium.launch({channel:'chrome'});
const errs=[];let pass=0,fail=0;const D='test-results/';
const ok=(n,v,x='')=>{v?pass++:fail++;console.log(v?'ok  ':'FAIL',n,v?'':x)};
const t=async(n,f)=>{try{await f()}catch(e){ok(n+' (threw)',false,String(e.message).slice(0,300))}};
const mk=async o=>{const c=await b.newContext({viewport:{width:1440,height:900},...o});const p=await c.newPage();p.setDefaultTimeout(6000);p.setDefaultNavigationTimeout(45000);
 p.on('console',m=>m.type()==='error'&&errs.push(m.text().slice(0,250)));p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{window.fl=[];window.cls=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>cls+=e.value)).observe({type:'layout-shift',buffered:true});
  const a=Element.prototype.animate;Element.prototype.animate=function(k,o){if(this.classList.contains('fly-mark')){const P=s=>s.match(/-?[\d.]+/g).slice(1).map(Number);const f=k.map(x=>P(x.transform));fl.push({f0:f[0],fm:f[12],f1:f.at(-1),d:o.duration,minY:Math.min(...f.map(q=>q[1])),minX:Math.min(...f.map(q=>q[0])),top:this.matches(':popover-open')})}return a.call(this,k,o)}});return p};
const units=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('genz-cart-v1')||'[]').reduce((n,i)=>n+i.quantity,0));
const nlines=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('genz-cart-v1')||'[]').length);
const badge=p=>p.evaluate(()=>{const e=document.querySelector('.cart-badge');return e.hasAttribute('data-show')?+e.querySelector('.ticker>span').textContent:0});
const fl=p=>p.evaluate(()=>fl);const card=(p,n)=>p.locator('article',{has:p.getByRole('button',{name:n,exact:true})}).first();
const ctr=async l=>{const r=await l.boundingBox();return{x:r.x+r.width/2,y:r.y+r.height/2}};
const near=(f,c,h=20.25)=>Math.hypot(f[0]+18-c.x,f[1]+h/2-c.y)<3;
for (const width of [390, 1440]) await t(`card skeleton ${width}`, async () => {
  const reduced = width === 390;
  const page = await mk({viewport: {width, height: 850}, reducedMotion: reduced ? 'reduce' : 'no-preference'});
  let release;
  const held = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/*cheese-loaded-fries*', async route => {
      await held;
      await route.continue();
    });
    await page.goto(B+'/menu/starters', {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => document.fonts.ready);
    const item = page.locator('article', {hasText: 'Cheese Loaded Fries'});
    const geometry = () => item.evaluate(el => JSON.stringify(
      [el, ...el.querySelectorAll('.card-photo, .card-slot')].map(node => node.getBoundingClientRect())
    ));
    const before = await geometry();
    const loading = await item.evaluate(el => {
      const slots = [...el.querySelectorAll('.card-photo, .card-slot')];
      return slots.length >= 5 && slots.every(slot =>
        getComputedStyle(slot, '::before').opacity === '1' && getComputedStyle(slot.firstElementChild).opacity === '0'
      );
    });
    ok(`skeleton covers photo, copy, price and control at ${width}`, loading);
    if (reduced) {
      const name = item.getByRole('button', {name: 'Cheese Loaded Fries', exact: true});
      await name.focus();
      ok('keyboard focus immediately reveals a pending card', await name.evaluate(el =>
        getComputedStyle(el).opacity === '1' && getComputedStyle(el.parentElement, '::before').opacity === '0'
      ));
      await name.blur();
    }
    await item.evaluate(el => {
      window.fades = [];
      el.addEventListener('transitionrun', e => {
        if (e.propertyName === 'opacity') window.fades.push(e.pseudoElement);
      });
    });
    release();
    await item.locator('.card-photo:not([data-pending]) img').waitFor();
    await item.evaluate(async el => {
      await Promise.all(el.getAnimations({subtree: true}).map(animation => animation.finished));
    });
    const fades = await page.evaluate(() => window.fades);
    ok(reduced ? 'reduced motion: instant reveal' : 'skeleton and content crossfade',
      reduced ? !fades.length : fades.includes('::before') && fades.includes(''));
    ok(`card geometry stays fixed at ${width}`, before === await geometry());
    ok(`control revealed at ${width}`, await item.locator('.add-control').evaluate(el =>
      getComputedStyle(el).opacity === '1' && getComputedStyle(el).pointerEvents === 'auto'
    ));
  } finally {
    release();
    await page.context().close();
  }
});
let p=await mk();
await t('home',async()=>{
 await p.goto(B,{waitUntil:'networkidle'});const c=card(p,'Cheese Loaded Fries');await c.scrollIntoViewIfNeeded();await p.waitForTimeout(900);
 const add=c.getByRole('button',{name:/^Add Cheese/});const to=await ctr(p.locator('header [data-cart-icon]'));await c.hover();await p.waitForTimeout(400);const from=await ctr(add);const w0=await c.locator('.add-control').boundingBox();const cls0=await p.evaluate(()=>cls);
 await add.click();ok('home: cart updated at once',await units(p)===1);
 await p.waitForTimeout(900);const f=(await fl(p))[0];ok('home: starts at button',near(f.f0,from),JSON.stringify([f.f0,from]));ok('home: ends at header cart',near(f.f1,to),JSON.stringify([f.f1,to]));ok('duration 450-650',f.d>=450&&f.d<=650,f.d);ok('badge 1 after landing',await badge(p)===1);
 const line=(f.f0[1]+f.f1[1])/2,mid=f.fm[1];ok('path is curved',Math.abs((f.f1[0]-f.f0[0])*(f.fm[1]-f.f0[1])-(f.f1[1]-f.f0[1])*(f.fm[0]-f.f0[0]))/Math.hypot(f.f1[0]-f.f0[0],f.f1[1]-f.f0[1])>20);
 const plus=c.getByRole('button',{name:/^Add one more/});await plus.click();await p.waitForTimeout(900);ok('plus: flies again, badge 2',(await fl(p)).length===2&&await badge(p)===2);
 await plus.click();await p.waitForTimeout(900);ok('third add, badge 3',(await fl(p)).length===3&&await badge(p)===3);
 const w1=await c.locator('.add-control').boundingBox();ok('control same size/place',JSON.stringify(w0)===JSON.stringify(w1),JSON.stringify([w0,w1]));ok('no layout shift',await p.evaluate(()=>cls)-cls0<0.001,await p.evaluate(()=>cls)-cls0);
 ok('drawer stays closed',await p.locator('dialog[open]').count()===0);
 const minus=c.getByRole('button',{name:/^Remove one/});for(let i=3;i;i--){await minus.click();}ok('minus to zero',await units(p)===0);await p.waitForTimeout(700);ok('returns to Add',await add.isVisible()&&await badge(p)===0);ok('minus never flies',(await fl(p)).length===3);
});
await t('rapid',async()=>{
 await p.goto(B+'/menu',{waitUntil:'networkidle'});const c=card(p,'Plain Fries');const box=await c.locator('.add-control').boundingBox();
 // left edge: exactly where minus appears
 for(let i=0;i<10;i++){await p.mouse.click(box.x+15,box.y+22);await p.waitForTimeout(60)}
 ok('10 rapid taps on Add = 10',await units(p)===10,await units(p));ok('one cart line',await nlines(p)===1);const live=await p.locator('.fly-mark').count();ok('flights overlap',live>1,live);await p.waitForTimeout(1000);ok('10 flights, badge 10',(await fl(p)).length===10&&await badge(p)===10,(await fl(p)).length+'/'+await badge(p));ok('no leftovers',await p.locator('.fly-mark').count()===0);
 for(const n of ['Chicky Sticks','Crispy Wings','Saucy Wings'])await card(p,n).getByRole('button',{name:'Add '+n+' to cart'}).click();ok('several products at once',await units(p)===13);
 await p.goto(B+'/menu/burgers',{waitUntil:'networkidle'});ok('count survives navigation',await badge(p)===13);await card(p,'Zinger Burger').getByRole('button',{name:/^Add Z/}).click();await p.locator('nav[aria-label="Menu categories"] a',{hasText:'Wraps'}).click();await p.waitForURL('**/wraps');await p.waitForTimeout(1200);ok('navigating mid-flight is clean',await badge(p)===14&&await p.locator('.fly-mark').count()===0);
});
await t('variant',async()=>{
 await p.goto(B+'/menu/classic-pizzas',{waitUntil:'networkidle'});const n0=(await fl(p)).length;const c=card(p,'Creamy Tikka');await c.getByRole('button',{name:/choose size/i}).click();const d=p.locator('dialog[open]');await p.waitForTimeout(500);
 await d.getByRole('button',{name:/choose a size/i}).click();ok('invalid: error, no flight, no add',await d.getByRole('alert').isVisible()&&(await fl(p)).length===n0&&await units(p)===14);
 await d.locator('input[type=radio]').nth(2).check({force:true});await p.waitForTimeout(450);await p.screenshot({path:D+'n-custom.png'});ok('live price',(await d.getByRole('button',{name:/add to cart/i}).innerText()).includes('1,399'));
 await d.getByRole('button',{name:/increase/i}).click();const at=await ctr(d.getByRole('button',{name:/add to cart/i}));await d.getByRole('button',{name:/add to cart/i}).click();const f=(await fl(p)).at(-1);ok('dialog add flies from its button, above dialog',near(f.f0,at)&&f.top);await p.waitForTimeout(1000);ok('dialog closed, +2',await p.locator('dialog[open]').count()===0&&await badge(p)===16);ok('card shows 2 in cart',(await c.locator('.in-cart-tag').innerText()).startsWith('2'));await p.screenshot({path:D+'n-pizzas.png'});
});
await t('drawer',async()=>{
 await p.locator('header').getByRole('button',{name:/^Cart, 16/}).click();await p.waitForTimeout(500);const d=p.locator('dialog[open]');const n=await d.locator('[data-row]').count();
 const y1=await d.locator('[data-row]').nth(1).evaluate(e=>e.offsetTop);await d.getByRole('button',{name:/^Remove/}).nth(1).click();await p.waitForTimeout(60);const g=await d.locator('ul').first().evaluate(u=>{const g=u.querySelector('li[inert]'),r=u.querySelectorAll('[data-row]');const ty=e=>new DOMMatrix(getComputedStyle(e).transform).f;return{g:g?.offsetTop,first:ty(r[0]),second:ty(r[1])}});ok('removed row leaves from its own place, rows below glide up',g.g===y1&&g.first===0&&g.second>0&&g.second<=130,JSON.stringify([y1,g]));await p.screenshot({path:D+'n-remove.png'});await p.waitForTimeout(500);ok('row gone',await d.locator('li').count()===n-1);ok('focus kept in list',await p.evaluate(()=>document.activeElement.hasAttribute('data-remove')));
 await d.getByRole('button',{name:/increase/i}).first().click();await p.waitForTimeout(400);const sub=await d.locator('dl .price').first().locator('.ticker>span').first().innerText();const calc=await p.evaluate(()=>[...document.querySelectorAll('dialog [data-row] .price>span:first-child')].reduce((s,e)=>s+ +e.textContent.replace(/\D/g,''),0));ok('subtotal = lines',+sub.replace(/\D/g,'')===calc,sub+' '+calc);
 while(await d.getByRole('button',{name:/^Remove/}).count()){await d.getByRole('button',{name:/^Remove/}).first().click();await p.waitForTimeout(260)}await p.waitForTimeout(400);ok('empty state focused',await p.evaluate(()=>document.activeElement.hasAttribute('data-empty-cart')));await p.screenshot({path:D+'n-empty.png'});await p.keyboard.press('Escape');await p.waitForTimeout(500);ok('badge gone',await badge(p)===0);
});
await t('keyboard',async()=>{
 await p.evaluate(()=>localStorage.clear());await p.goto(B+'/menu/starters',{waitUntil:'networkidle'});const c=card(p,'Plain Fries');await c.getByRole('button',{name:/^Add Plain/}).focus();await p.keyboard.press('Enter');await p.waitForTimeout(500);ok('focus moves to plus',await p.evaluate(()=>document.activeElement.hasAttribute('data-plus')));await p.keyboard.press('Enter');await p.waitForTimeout(450);ok('announced',(await p.locator('p[role=status].sr-only').allInnerTexts()).join().includes('2 in cart'),(await p.locator('p[role=status]').allInnerTexts()).join('|'));await p.keyboard.press('Shift+Tab');await p.keyboard.press('Enter');await p.keyboard.press('Enter');await p.waitForTimeout(600);ok('focus returns to Add',(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')))==='Add Plain Fries to cart');
});
await t('nav',async()=>{
 await p.goto(B+'/menu',{waitUntil:'networkidle'});const N=p.locator('nav[aria-label="Menu categories"]');const cur=()=>N.locator('[aria-current]').innerText();ok('starters active at top',(await cur()).includes('Starters'));
 for(const n of ['Premium Pizzas','Chillers','Ice Shakes','Burgers']){await N.locator('a',{hasText:n}).click();await p.waitForTimeout(1500);const m=await N.locator('.chip-marker').boundingBox(),a=await N.locator('[aria-current]').boundingBox();ok('nav '+n,(await cur()).includes(n)&&Math.abs(m.x-a.x)<1.5&&Math.abs(m.width-a.width)<1.5,await cur()+JSON.stringify([m,a]))}
 await p.screenshot({path:D+'n-nav.png'});
});
const m=await mk({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
await t('mobile',async()=>{
 await m.goto(B+'/menu/starters',{waitUntil:'networkidle'});const c=card(m,'Saucy Wings');const bar=m.locator('[data-cart-target=bar]');ok('bar hidden when empty',!await bar.isVisible());
 const hd=await ctr(m.locator('header [data-cart-icon]'));await c.getByRole('button',{name:/^Add Saucy/}).tap();await m.waitForTimeout(1300);ok('first flight goes to header',near((await fl(m))[0].f1,hd));ok('bar slid in',await bar.isVisible());
 const bt=await ctr(bar.locator('[data-cart-icon]'));await c.getByRole('button',{name:/^Add one more/}).tap();await m.waitForTimeout(1000);const f=(await fl(m))[1];ok('next flight goes to bar',near(f.f1,bt),JSON.stringify([f.f1,bt]));ok('stays on screen',f.minX>=0&&f.minY>=-2);const tx=(await bar.innerText()).replace(/\s+/g,' ');ok('bar text',/2.*items/.test(tx)&&tx.includes('998')&&tx.includes('View Cart'),tx);await m.screenshot({path:D+'n-mobile.png'});
 await m.evaluate(()=>{const a=Element.prototype.animate;Element.prototype.animate=function(k,o){const r=a.call(this,k,o);if(this.classList.contains('fly-mark')){r.pause();r.currentTime=o.duration*(window.q??.3)}return r}});
 const P=c.getByRole('button',{name:/^Add one more/});for(const q of [.02,.12,.25,.4,.55,.7]){await m.evaluate(q=>{window.q=q},q);await P.tap()}await m.waitForTimeout(500);await m.screenshot({path:D+'n-strip-m.png'});
 const V=await mk({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});await V.goto(B+'/menu/broast',{waitUntil:'networkidle'});await V.getByRole('button',{name:/choose portion/i}).first().tap();await V.waitForTimeout(500);await V.locator('dialog input[type=radio]').nth(1).check({force:true});await V.waitForTimeout(450);await V.screenshot({path:D+'n-sheet.png'});await V.locator('dialog').getByRole('button',{name:/add to cart/i}).tap();await V.waitForTimeout(1300);ok('mobile sheet add',await units(V)===1&&await V.locator('dialog[open]').count()===0&&await V.locator('[data-cart-target=bar]').isVisible());
 await V.goto(B+'/cart',{waitUntil:'networkidle'});await V.getByRole('button',{name:/^Remove/}).tap();await V.waitForTimeout(500);await V.goBack();await V.waitForTimeout(700);ok('bar gone once empty',!await V.locator('[data-cart-target=bar]').isVisible());
});
await t('strip',async()=>{const s=await mk();await s.goto(B,{waitUntil:'networkidle'});const c=card(s,'Cheese Loaded Fries');await c.scrollIntoViewIfNeeded();await s.waitForTimeout(900);await s.evaluate(()=>{const a=Element.prototype.animate;Element.prototype.animate=function(k,o){const r=a.call(this,k,o);if(this.classList.contains('fly-mark')){r.pause();r.currentTime=o.duration*window.q}return r}});const b0=await c.locator('.add-control').boundingBox();for(const q of [.02,.12,.22,.32,.42,.55,.7]){await s.evaluate(q=>{window.q=q},q);await s.mouse.click(b0.x+b0.width/2,b0.y+22)}await s.waitForTimeout(500);await s.screenshot({path:D+'n-strip.png'})});
const r=await mk({reducedMotion:'reduce'});
await t('reduced',async()=>{await r.goto(B+'/menu/starters',{waitUntil:'networkidle'});await card(r,'Plain Fries').getByRole('button',{name:/^Add P/}).click();await r.waitForTimeout(50);ok('reduced: no flight, badge at once',(await fl(r)).length===0&&await badge(r)===1);const ring=await r.evaluate(()=>+getComputedStyle(document.querySelector('header [data-cart-ring]')).opacity);ok('reduced: highlight shows',ring>.3,ring)});
const axe=fs.readFileSync('node_modules/axe-core/axe.min.js','utf8');
for(const u of ['/','/menu','/menu/starters','/menu/classic-pizzas','/cart'])await t('axe '+u,async()=>{await r.goto(B+u,{waitUntil:'networkidle'});await r.waitForTimeout(600);await r.evaluate(axe);const v=await r.evaluate(async()=>(await axe.run()).violations.map(v=>v.id+' '+v.nodes[0].target));ok('axe '+u,!v.length,v.join(' | '))});
for(const w of [320,390,820,1024,1440,1920]){const q=await mk({viewport:{width:w,height:850}});await q.goto(B,{waitUntil:'networkidle'});await q.evaluate(()=>localStorage.setItem('genz-cart-v1',JSON.stringify([{productId:'starters/plain-fries',variantId:null,addOnIds:[],quantity:12,instructions:''}])));const bad=[];for(const u of ['/','/menu/starters','/menu/broast','/cart']){await q.goto(B+u,{waitUntil:'networkidle'});if(await q.evaluate(()=>document.documentElement.scrollWidth>innerWidth))bad.push(u);if(u==='/menu/starters'&&w<330)await q.screenshot({path:D+'n-320.png'})}ok('no overflow '+w,!bad.length,bad);await q.context().close()}
if(fail)process.exitCode=1;console.log({pass,fail},'console errors',[...new Set(errs)]);await b.close();
