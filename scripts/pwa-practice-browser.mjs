import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const origin='http://127.0.0.1:4174';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'inherit'});
let browser;
try{
  for(let n=0;n<80;n++){try{if((await fetch(origin)).ok)break;}catch{}if(n===79)throw Error('Preview not ready');await new Promise(r=>setTimeout(r,250));}
  browser=await chromium.launch({headless:true,...(process.env.RELEASE_CHROMIUM_PATH?{executablePath:process.env.RELEASE_CHROMIUM_PATH,args:['--no-sandbox','--no-proxy-server']}: {})});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  page.on('pageerror',e=>console.error('PAGE ERROR',e.message));
  page.on('requestfailed',req=>{if(req.failure()?.errorText!=='net::ERR_ABORTED')console.log('FAILED',req.url(),req.failure());});
  await page.goto(origin+'/?course=braille&mode=study');
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const manifest=await page.evaluate(async()=>await (await fetch('/manifest.webmanifest')).json());
  for(const shortcut of manifest.shortcuts){
    await context.setOffline(true);
    const result=await page.goto(origin+shortcut.url);
    console.log('Shortcut navigation',shortcut.name,result?.status(),page.url());
    const heading={ASL:'ASL Fingerspelling Training',Braille:'Visual Braille Training',Morse:'Morse Training'}[shortcut.name];
    try{await page.getByRole('heading',{name:heading,level:2}).waitFor({timeout:10000});}catch(error){console.error('Page content',await page.locator('body').innerText());throw error;}
    assert.equal(await page.evaluate(async src=>(await fetch(src)).ok,shortcut.icons[0].src),true);
    await context.setOffline(false);
  }
  await page.goto(origin+'/?course=braille&mode=study');
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('button',{name:'5',exact:true}).click();
  await page.getByRole('checkbox',{name:'Daily practice reminder'}).check();
  await page.getByLabel('Reminder time').fill('09:00');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Add calendar reminder'}).click()]);
  assert.equal(download.suggestedFilename(),'speakeasy-daily-practice.ics');
  await page.getByRole('button',{name:'Close',exact:true}).click();
  const entry=page.getByRole('button',{name:/Daily practice/});
  const dialog=page.getByRole('dialog',{name:'Daily practice'});
  await entry.click();
  for(const {width,height} of [{width:320,height:540},{width:768,height:1024},{width:1280,height:768}]){
    await page.setViewportSize({width,height});
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],'Daily practice accessibility');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Daily practice must reflow');
    if(process.env.PRACTICE_SCREENSHOTS_DIR)await page.screenshot({path:process.env.PRACTICE_SCREENSHOTS_DIR+'/daily-'+width+'.png'});
  }
  await context.setOffline(true);
  for(let i=0;i<5;i++){
    await dialog.getByRole('button',{name:'Reveal answer'}).click();
    await dialog.getByRole('button',{name:i===0?'Again':'Got it'}).click();
  }
  await dialog.getByRole('heading',{name:'Daily goal complete!'}).waitFor();
  await dialog.getByRole('button',{name:'Done'}).click();
  assert.equal(await entry.evaluate(el=>el===document.activeElement),true,'Focus returns to daily practice');
  await page.reload();
  assert.match(await entry.innerText(),/5\/5/,'Progress survives offline refresh');
  // Exercise the installed share target's actual POST navigation offline, without ever uploading the payload.
  const secret='Offline shared example < & '+ 'X'.repeat(150);
  await page.evaluate(({action,secret})=>{
    const form=document.createElement('form');form.method='POST';form.action=action;
    const input=document.createElement('input');input.name='text';input.value=secret;form.append(input);
    document.body.append(form);form.submit();
  },{action:manifest.share_target.action,secret});
  await page.waitForURL(/mode=type/);
  await page.waitForFunction(value=>document.querySelector('#free-input')?.value===value,secret.slice(0,120));
  assert.equal(new URL(page.url()).searchParams.has('share'),false,'Opaque share token is stripped');
  assert.equal(page.url().includes('Offline'),false,'Text must not enter URL');
  assert.equal(await page.evaluate(async()=>{const c=await caches.open('speakeasy-share-inbox-v1');return (await c.keys()).length;}),0,'Share payload is consumed');
  assert.equal(await page.evaluate(s=>JSON.stringify(localStorage).includes(s),'Offline shared example'),false,'Shared text is not persisted or synced');
  await context.setOffline(false);
  console.log('PWA course shortcuts, daily review, goal/streak persistence, calendar reminder, narrow layout and offline private share passed.');
}finally{await browser?.close();server.kill();}
