// Exercise destructive account choices against a synthetic identity and mocked sync API.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const origin='http://127.0.0.1:4175';
const KEY='speakeasy:state:v1';
const KEYS={profile:KEY,'morse-training':'speakeasy:morse-training:v1','morse-timing':'speakeasy:morse-timing:v1',
  'guided-asl':'speakeasy:guided:asl:v1','guided-braille':'speakeasy:guided:braille:v1'};
const progress=marker=>JSON.stringify({marker});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir','account-fixture',
  '--host','127.0.0.1','--port','4175','--strictPort'],{stdio:'inherit'});
let browser;
try{
  for(let n=0;n<80;n++){try{if((await fetch(origin)).ok)break;}catch{}if(n===79)throw Error('Preview not ready');await new Promise(r=>setTimeout(r,250));}
  browser=await chromium.launch(process.env.RELEASE_CHROMIUM_PATH?{executablePath:process.env.RELEASE_CHROMIUM_PATH,args:['--no-sandbox','--no-proxy-server']}:{});

  async function scenario(name,{active,contrast=false},run){
    const context=await browser.newContext({viewport:{width:320,height:480},serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>console.error('PAGE ERROR',error.message));
    const native=[];
    page.on('dialog',dialog=>{native.push(dialog.message());void dialog.dismiss();});
    const cloud={records:{profile:{revision:2,json:progress('cloud')}},writes:[],reads:0};
    await page.route('https://sync.invalid/**',async route=>{
      const request=route.request();
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
      if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(request.method()==='GET'){
        cloud.reads++;
        return route.fulfill({headers,json:Object.fromEntries(Object.keys(KEYS).map(key=>{
          const record=cloud.records[key];
          return [key,record?{revision:record.revision,updatedAt:'',value:{schemaVersion:1,storageKey:key,json:record.json}}:null];
        }))});
      }
      const body=request.postDataJSON();
      const key=new URL(request.url()).pathname.split('/').at(-1);
      cloud.writes.push([request.method(),key,body.baseRevision]);
      cloud.records[key]={revision:body.baseRevision+1,json:body.value.json};
      return route.fulfill({headers,json:{revision:body.baseRevision+1}});
    });
    await page.goto(origin);
    await page.getByRole('button',{name:'Settings'}).waitFor();
    // Seed divergent local progress, with a shared baseline when the account is already active.
    await page.evaluate(({KEYS,active,contrast})=>{
      const state=JSON.parse(localStorage.getItem(KEYS.profile)||'{}');
      localStorage.setItem(KEYS.profile,JSON.stringify({...state,...(contrast?{accessibility:{contrast:true,large:true,reduceMotion:true}}:{})}));
      if(!active)return;
      localStorage.setItem('speakeasy:cloud:active','fixture');
      const values=Object.fromEntries(Object.keys(KEYS).map(key=>[key,null]));
      const revisions=Object.fromEntries(Object.keys(KEYS).map(key=>[key,0]));
      localStorage.setItem('speakeasy:cloud:account:fixture',JSON.stringify({uid:'fixture',values:{...values,profile:'{"marker":"baseline"}'},revisions:{...revisions,profile:1}}));
    },{KEYS,active,contrast});
    await page.reload();
    await page.getByRole('button',{name:/account|profile/i}).first().click();
    const account=page.locator('dialog.account-dialog');
    await run({page,account,cloud});
    assert.deepEqual(native,[],'Native browser dialogs must not be used');
    await context.close();
    console.log('Account checks passed:',name);
  }

  async function dismissals({page,account,trigger,title,confirm,action='danger-button'}){
    const button=account.getByRole('button',{name:trigger,exact:true});
    const question=page.getByRole('dialog',{name:title,exact:true});
    for(const dismiss of [
      ()=>question.getByRole('button',{name:'Cancel',exact:true}).click(),
      ()=>question.getByRole('button',{name:'Close confirmation'}).click(),
      ()=>page.keyboard.press('Escape'),
      ()=>page.mouse.click(2,2),
      ()=>page.goBack(),
    ]){
      await button.click();
      await question.waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Cancel');
      await dismiss();
      await question.waitFor({state:'detached'});
      assert.ok(await account.isVisible());
      await page.waitForFunction(name=>document.activeElement?.textContent.trim()===name,trigger);
    }
    await button.click();
    await question.waitFor();
    const confirmButton=question.getByRole('button',{name:confirm,exact:true});
    assert.ok(await confirmButton.evaluate((button,name)=>button.classList.contains(name),action));
    for(const button of await question.locator('.modal-actions button').all())assert.equal(await button.evaluate(element=>{
      const range=document.createRange();
      range.selectNodeContents(element);
      return new Set([...range.getClientRects()].map(rect=>Math.round(rect.top))).size;
    }),1,'Dialog action labels must stay on one line');
    const sizes=await question.locator('.modal-actions button').evaluateAll(buttons=>buttons.map(button=>getComputedStyle(button).fontSize));
    assert.equal(new Set(sizes).size,1,'Dialog actions must share a text size: '+sizes);
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1);
    if(process.env.ACCOUNT_SHOTS)await page.screenshot({path:process.env.ACCOUNT_SHOTS+'/'+trigger.replace(/\W+/g,'-')+'.png'});
    await page.keyboard.press('Escape');
    await question.waitFor({state:'detached'});
  }
  // The device holds a profile and an untouched guided lesson; the cloud holds only a profile.
  const deviceWrites=[['PUT','profile',2],['PUT','guided-asl',0]];
  const local=page=>page.evaluate(key=>localStorage.getItem(key),KEY);

  for(const contrast of [false,true])await scenario('dismissal keeps both copies'+(contrast?' (enhanced contrast)':''),{active:true,contrast},async({page,account,cloud})=>{
    const before=await local(page);
    await dismissals({page,account,trigger:'Keep this device',title:'Replace all cloud progress?',confirm:'Replace cloud progress'});
    await dismissals({page,account,trigger:'Keep cloud copy',title:'Replace this device’s progress?',confirm:'Replace this device'});
    await dismissals({page,account,trigger:'Sign out',title:'Sign out with an unresolved conflict?',confirm:'Sign out anyway'});
    assert.equal(await local(page),before);
    assert.equal(cloud.records.profile.json,progress('cloud'));
    assert.deepEqual(cloud.writes,[]);
  });
  await scenario('keep this device',{active:true},async({page,account,cloud})=>{
    await account.getByRole('button',{name:'Keep this device'}).click();
    // Background sync pauses while the question is open, after any read already in progress.
    await page.waitForTimeout(300);
    const reads=cloud.reads;
    await page.waitForTimeout(2500);
    assert.equal(cloud.reads,reads);
    await page.getByRole('button',{name:'Replace cloud progress'}).click();
    await account.getByText('Sync conflict resolved.').waitFor();
    assert.deepEqual(cloud.writes,deviceWrites);
    assert.equal(cloud.records.profile.json,await local(page));
    // Background sync resumes once the question is answered.
    await page.waitForTimeout(2500);
    assert.ok(cloud.reads>reads+1);
  });
  await scenario('keep cloud copy',{active:true},async({page,account})=>{
    const before=await local(page);
    await account.getByRole('button',{name:'Keep cloud copy'}).click();
    const reloaded=page.waitForEvent('load');
    await page.getByRole('button',{name:'Replace this device',exact:true}).click();
    await reloaded;
    const backup=await page.evaluate(()=>localStorage.getItem(Object.keys(localStorage).find(key=>key.startsWith('speakeasy:cloud:backup:fixture:'))));
    assert.equal(JSON.parse(backup).profile,before);
  });
  await scenario('sign out with a conflict',{active:true},async({page,account,cloud})=>{
    await account.getByRole('button',{name:'Keep this device'}).waitFor();
    await account.getByRole('button',{name:'Sign out',exact:true}).click();
    const reloaded=page.waitForEvent('load');
    await page.getByRole('button',{name:'Sign out anyway'}).click();
    await reloaded;
    assert.equal(await page.evaluate(()=>localStorage.getItem('speakeasy:cloud:active')),null);
    assert.ok(await page.evaluate(()=>localStorage.getItem('speakeasy:cloud:cached:fixture')));
    assert.deepEqual(cloud.writes,[]);
  });
  await scenario('first sign-in choices',{active:false},async({page,account,cloud})=>{
    await dismissals({page,account,trigger:'Continue with cloud progress',title:'Load saved account progress?',confirm:'Load account progress',action:'primary-action'});
    await dismissals({page,account,trigger:'Use this device’s progress',title:'Replace cloud progress?',confirm:'Replace cloud progress'});
    assert.deepEqual(cloud.writes,[]);
    assert.equal(await page.evaluate(()=>localStorage.getItem('speakeasy:cloud:active')),null);
    await account.getByRole('button',{name:'Use this device’s progress'}).click();
    const reloaded=page.waitForEvent('load');
    await page.getByRole('button',{name:'Replace cloud progress',exact:true}).click();
    await reloaded;
    assert.deepEqual(cloud.writes,deviceWrites);
  });
  // Two devices whose addresses name different languages must settle on one choice.
  {
    const cloud={},writes=[],loads=[0,0],languages=['asl,braille','asl,braille,morse'],pages=[],context=[];
    for(const [n,courses] of languages.entries()){
      context[n]=await browser.newContext({serviceWorkers:'block'});
      const page=pages[n]=await context[n].newPage();
      await page.route('https://sync.invalid/**',async route=>{
        const request=route.request();
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
        if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
        if(request.method()==='GET')return route.fulfill({headers,json:Object.fromEntries(Object.keys(KEYS).map(key=>[key,cloud[key]??null]))});
        const {baseRevision,value}=request.postDataJSON();
        const key=new URL(request.url()).pathname.split('/').at(-1);
        if((cloud[key]?.revision??0)!==baseRevision)return route.fulfill({status:409,headers,json:{error:'revision_conflict'}});
        cloud[key]={revision:baseRevision+1,updatedAt:'',value};
        writes.push(key);
        return route.fulfill({headers,json:{revision:baseRevision+1}});
      });
      await page.goto(origin+'/?mode=study&courses='+courses);
      await page.getByRole('button',{name:'Settings'}).waitFor();
      // Store the profile in its reloaded form, so the seeded baseline matches it exactly.
      await page.reload();
      await page.evaluate(({KEYS,synced})=>{
        const values=Object.fromEntries(Object.entries(KEYS).map(([key,name])=>[key,localStorage.getItem(name)]));
        const revisions=Object.fromEntries(Object.keys(KEYS).map(key=>[key,0]));
        // The first device has a choice to upload; the second is up to date and will download it.
        localStorage.setItem('speakeasy:cloud:active','fixture');
        localStorage.setItem('speakeasy:cloud:account:fixture',JSON.stringify({uid:'fixture',values:synced?values:{...values,profile:null},revisions}));
      },{KEYS,synced:n===1});
      page.on('load',()=>loads[n]++);
      await page.reload();
    }
    const selection=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).selectedCourses.join(','),KEY);
    const settle=async(expected,step)=>{
      await pages[0].waitForTimeout(5000);
      const before=[...loads,writes.length];
      await pages[0].waitForTimeout(5000);
      assert.deepEqual([...loads,writes.length],before,step+': devices must stop reloading and uploading');
      for(const page of pages){
        assert.equal(await selection(page),expected,step);
        assert.equal(new URL(page.url()).searchParams.get('courses'),expected,step);
      }
    };
    await settle('asl,braille','different starting languages');
    // A later change on either device reaches the other once.
    await pages[1].evaluate(()=>{
      history.pushState(null,'','?mode=study&courses=braille,morse');
      dispatchEvent(new PopStateEvent('popstate',{state:null}));
    });
    await settle('braille,morse','language change while both are open');
    for(const c of context)await c.close();
    console.log('Account checks passed: two devices agree on languages');
  }
}finally{await browser?.close();server.kill();}
