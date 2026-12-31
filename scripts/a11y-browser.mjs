import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const ORIGIN='http://127.0.0.1:4173';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
try {
  for(let i=0;i<80;i++){try{if((await fetch(ORIGIN)).ok)break;}catch{}if(i===79)throw new Error('Preview server not ready');await new Promise(r=>setTimeout(r,250));}
  browser=await chromium.launch({headless:true,...(process.env.RELEASE_CHROMIUM_PATH?{executablePath:process.env.RELEASE_CHROMIUM_PATH,args:['--no-sandbox','--no-proxy-server']}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage();
  const issues=[];
  async function audit(label){
    console.log('Auditing '+label);
    const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    for(const v of report.violations)issues.push({view:label,id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))});
  }
  for(const course of ['asl','braille','morse']){
    for(const mode of ['study','test','type']){
      await page.goto(ORIGIN+'/?course='+course+'&mode='+mode);
      await page.getByRole('button',{name:new RegExp('Mode: '+mode[0].toUpperCase()+mode.slice(1))}).waitFor();
      await audit(course+'/'+mode);
      if(mode==='study'){
        if(course==='morse'){
          await page.getByRole('heading',{name:'Morse Training',level:2}).waitFor();
          await audit('morse/guided-home');
        }else{
          await page.getByRole('heading',{name:course==='braille'?'Visual Braille Training':'ASL Fingerspelling Training',level:2}).waitFor();
          await audit(course+'/guided-home');
        }
        assert.ok(await page.getByRole('button',{name:/Start lesson/}).isVisible());
        await page.getByRole('button',{name:'Flashcards',exact:true}).click();
      }
      if(mode==='study'){
        const card=page.locator('button.study-card');
        assert.ok(await card.getByText('TAP TO REVEAL',{exact:true}).isVisible());
        await page.getByRole('button',{name:/tap to reveal/i}).click();
        assert.ok(await card.getByText('ANSWER',{exact:true}).isVisible());
        await audit(course+'/study-revealed');
        await page.getByRole('button',{name:'Settings'}).click();
        await page.getByRole('tab',{name:'Study'}).click();
        await page.getByLabel('Reverse flashcards').check();
        await page.getByRole('button',{name:'Close'}).click();
        assert.ok(await card.getByText('TAP TO REVEAL',{exact:true}).isVisible());
        await audit(course+'/study-reversed');
        await card.click();
        await audit(course+'/study-reversed-revealed');
      }
    }
    await page.goto(ORIGIN+'/?course='+course+'&mode=test&direction=encode');
    await page.getByRole('button',{name:'Start test'}).click();
    await page.getByRole('group',{name:/Question 1:/}).waitFor();
    await audit(course+'/test-active');
    await page.getByRole('button',{name:/Option 1:/}).click();
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),'Next','Focus should move to Next after answering');
    await page.getByRole('button',{name:'Next',exact:true}).click();
    assert.match(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')||''),/Question 2/);
  }

  // Revealing a shuffled multilingual card must keep the same character.
  await page.goto(ORIGIN+'/?courses=asl,braille,morse&mode=study');
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('tab',{name:'Study'}).click();
  await page.getByLabel('Reverse flashcards').uncheck();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.getByLabel('Shuffle flashcards').check();
  await page.getByRole('button',{name:'Close'}).click();
  const expectedCard = new URL(page.url()).searchParams.get('card');
  assert.match(expectedCard,/^[A-Z]$/);
  await page.evaluate(() => { Math.random = () => 0.9999; });
  await page.getByRole('button',{name:'Reveal',exact:true}).click();
  assert.equal(await page.locator('.study-card .large-character').textContent(),expectedCard);

  // Braille and ASL guided sessions are offline-only and independent of flashcard progress.
  for(const course of ['braille','asl']){
    await page.goto(ORIGIN+'/?course='+course+'&mode=study');
    await page.getByRole('button',{name:'Start lesson'}).click();
    await page.getByRole('heading',{name:course==='braille'?'Cell foundations':'Distinct handshapes'}).waitFor();
    await audit(course+'/guided-question');
    // Whichever answer is right, trying each in turn reaches the second question.
    for(const answer of await page.getByRole('group',{name:'Answers'}).getByRole('button').all()){
      await answer.click();
      if(await page.locator('.drill-stage.is-right').count())break;
    }
    await page.getByRole('img',{name:/^1 of 15 answered/}).waitFor();
    await audit(course+'/guided-feedback');
    await page.getByRole('button',{name:'End lesson'}).click();
    await page.getByRole('button',{name:'Training home'}).click();
    await page.getByRole('heading',{name:'Learning path'}).waitFor();
    await page.getByRole('button',{name:'Progress'}).click();
    await page.getByRole('dialog',{name:'Learning progress'}).waitFor();
    await page.getByRole('button',{name:'Close progress'}).click();
  }
  // Compose a cell in a later lesson, without unlocking lessons or changing normal progress.
  await page.goto(ORIGIN+'/?course=braille&mode=study');
  await page.evaluate(()=>localStorage.setItem('speakeasy:guided:braille:v1',JSON.stringify({
    version:1,lessonIndex:4,qualifyingPasses:0,history:[]
  })));
  await page.reload();
  await page.getByRole('heading',{name:'Build a Braille cell'}).waitFor();
  await page.getByRole('button',{name:'Start lesson'}).click();
  await page.getByRole('group',{name:'Choose raised dots'}).waitFor();
  // Trying every dot in turn always finishes the cell, right or wrong.
  await page.getByRole('button',{name:'Dot 1'}).click();
  assert.ok(await page.locator('.guided-dot-choices :is(.pressed,.tried)').count());
  for(const dot of [2,3,4,5,6])if(!await page.locator('.drill-stage.is-right').count())await page.getByRole('button',{name:'Dot '+dot}).click();
  await page.locator('.drill-stage.is-right,.drill-stage.is-wrong').waitFor();
  await audit('braille/guided-compose');
  await page.evaluate(()=>localStorage.removeItem('speakeasy:guided:braille:v1'));

  // Exercise the appended guided word lessons at a narrow viewport.
  await page.setViewportSize({width:320,height:540});
  for(const [course,lessonIndex] of [['braille',6],['asl',5]]){
    await page.goto(ORIGIN+'/?course='+course+'&mode=study');
    const key='speakeasy:guided:'+course+':v1';
    await page.evaluate(([key,lessonIndex])=>localStorage.setItem(key,JSON.stringify({
      version:1,lessonIndex,qualifyingPasses:0,history:[]
    })),[key,lessonIndex]);
    await page.reload();
    if(course==='asl')await page.getByLabel('Playback pace').selectOption('expert');
    await page.getByRole('button',{name:'Start lesson'}).click();
    const input=page.getByRole('textbox',{name:'Type the word'});
    if(course==='asl'){
      assert.equal(await input.count(),0,'Answer stays hidden during playback');
      await page.getByText(/^Handshape 2 of /).waitFor();
      await page.getByRole('button',{name:'Pause playback'}).click();
      await audit('asl/guided-word-handshape');
      while(await page.getByRole('button',{name:'Next handshape'}).count()){
        await page.getByRole('button',{name:'Next handshape'}).press('Enter');
      }
      await page.getByRole('button',{name:'Enter word'}).press('Enter');
      await input.waitFor();
      await page.getByRole('button',{name:'Replay word'}).click();
      assert.equal(await input.count(),0);
      while(await page.getByRole('button',{name:'Next handshape'}).count()){
        await page.getByRole('button',{name:'Next handshape'}).press('Enter');
      }
      await page.getByRole('button',{name:'Enter word'}).press('Enter');
    }else{
      const cells=await page.getByRole('group',{name:'Braille word'}).getByRole('img').count();
      assert.ok(cells>=3&&cells<=6);
    }
    await audit(course+'/guided-word-answer');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await input.fill('AAA');
    await input.press('Enter');
    await page.getByText('Not AAA. Look again.').first().waitFor();
    await page.getByRole('button',{name:'End lesson'}).click();
    await page.evaluate(key=>localStorage.removeItem(key),key);
  }
  await page.setViewportSize({width:390,height:844});

  // Guided listening: replay, answer, then leave early. Whole lessons are
  // covered by training-browser.mjs. Leaving never changes
  // existing flashcard mastery.
  await page.goto(ORIGIN+'/?course=morse&mode=study');
  await page.getByRole('heading',{name:'Morse Training',level:2}).waitFor();
  assert.ok(await page.getByRole('button',{name:'Unlock later'}).isDisabled());
  await page.getByRole('button',{name:/Start lesson/}).click();
  await page.getByText('Koch listening').waitFor();
  await page.getByRole('button',{name:/Replay/}).click();
  await page.getByText('What did you hear?').waitFor({timeout:15000});
  await audit('morse/guided-playing');
  await page.getByRole('group',{name:'Answers'}).getByRole('button',{name:'K',exact:true}).click();
  await page.getByRole('img',{name:/^1 of 20 answered/}).waitFor();
  await audit('morse/guided-feedback');
  await page.getByRole('button',{name:'End session'}).click();
  await page.getByRole('heading',{name:'Koch lesson ended early'}).waitFor();
  await audit('morse/guided-results');
  await page.getByRole('button',{name:'Training home'}).click();
  assert.ok(await page.locator('.morse-training-level-row strong').getByText('Current Koch lesson',{exact:true}).isVisible());

  // Advanced learners can select copy difficulty without any network service.
  // Seed local lesson state deliberately; do not contaminate subsequent tests.
  await page.goto(ORIGIN+'/?course=morse&mode=study');
  await page.evaluate(()=>{
    localStorage.setItem('speakeasy:morse-training:v1',JSON.stringify({lesson:39,qualifyingPasses:0,stats:{},history:[]}));
    localStorage.setItem('speakeasy:morse-timing:v1',JSON.stringify({characterWpm:35,effectiveWpm:30,frequency:650,volume:0}));
  });
  await page.reload();
  await page.getByRole('heading',{name:'Morse Training',level:2}).waitFor();
  await page.getByRole('button',{name:'Two-word copy'}).click();
  await page.getByRole('button',{name:'Practice copy'}).click();
  await page.getByRole('heading',{name:'Head copy'}).waitFor();
  await audit('morse/phrase-copy-playback');
  const copyInput=page.getByRole('textbox',{name:'Your answer'});
  await page.waitForFunction(()=>document.querySelector('.drill-word input')?.readOnly===false,{timeout:20000});
  await copyInput.fill('HELLO WORLD');
  await page.getByRole('button',{name:'Check'}).click();
  await page.getByText('Not HELLO WORLD. Try again.').first().waitFor();
  await audit('morse/phrase-copy-feedback');
  await page.getByRole('button',{name:'End session'}).click();
  await page.getByRole('heading',{name:'Practice ended early'}).waitFor();
  await page.getByRole('button',{name:'Training home'}).click();
  await page.getByRole('heading',{name:'Recent listening progress'}).waitFor();
  await audit('morse/listening-trends');
  await page.evaluate(()=>{
    localStorage.removeItem('speakeasy:morse-training:v1');
    localStorage.removeItem('speakeasy:morse-timing:v1');
  });

  // Word Recall is a full keyboard-operated quiz with timed symbol-only prompts.
  // Fix Math.random so reloading the link produces the same selected word.
  await page.addInitScript(() => { Math.random = () => 0.42; });
  for (const course of ['asl','braille','morse']) {
    const link=ORIGIN+'/?course='+course+'&mode=test&unit=recall&difficulty=expert&count=5';
    await page.goto(link);
    await page.getByRole('button',{name:/Content: Word Recall/}).waitFor();
    await audit(course+'/word-recall-ready');
    assert.match(await page.getByRole('button',{name:/Difficulty: Expert/}).innerText(),/Expert/);
    await page.getByRole('button',{name:'Start test'}).click();
    await page.getByRole('group',{name:/Playing word, symbol/}).waitFor();
    assert.equal(await page.locator('.recall-symbol .symbol-visual').count(),1);
    assert.equal(await page.locator('#recall-input').count(),0,'Cannot type while word is showing');
    await audit(course+'/word-recall-showing');
    await page.getByRole('button',{name:'Replay word'}).click();
    await page.getByRole('textbox',{name:'Type the word shown in symbols'}).waitFor({timeout:15000});
    assert.equal(await page.locator('.recall-symbol').count(),0,'Last letter must be fully hidden before text input');
    await audit(course+'/word-recall-answering');
    await page.getByRole('button',{name:'Skip word'}).click();
    const expected=(await page.locator('.recall-correct-word').innerText()).trim();
    assert.match(expected,/^[A-Z]{6,9}$/);
    await audit(course+'/word-recall-skipped');

    // Start the same deterministic session again. Wrong guesses must not
    // reveal the answer; successes must record attempts and replays.
    await page.goto(link);
    await page.getByRole('button',{name:'Start test'}).click();
    await page.getByRole('button',{name:'Replay word'}).click();
    const input=page.getByRole('textbox',{name:'Type the word shown in symbols'});
    await input.waitFor({timeout:15000});
    await input.fill(expected==='QQQQQQQQQ'?'ZZZZZZZZZ':'QQQQQQQQQ');
    await page.getByRole('button',{name:'Check'}).click();
    assert.ok(await page.getByText('Not quite. Try again or replay the word.').isVisible());
    assert.equal(await page.locator('.recall-correct-word').count(),0,'Do not leak the answer on a wrong guess');
    await input.fill(expected);
    await page.getByRole('button',{name:'Check'}).click();
    await page.getByText('Correct',{exact:true}).waitFor();
    await audit(course+'/word-recall-success');
    await page.getByRole('button',{name:'Next word'}).click();
    await page.getByRole('button',{name:'End test'}).click();
    await page.locator('.recall-result-grid').waitFor();
    await audit(course+'/word-recall-results');
    await page.waitForFunction((course) => {
      const sessions=JSON.parse(localStorage.getItem('speakeasy:state:v1')||'{}').sessions||[];
      return sessions.some(s=>s.course===course&&s.wordRecall?.metrics.solved===1&&s.wordRecall?.results?.[0]?.guesses===2&&s.wordRecall?.results?.[0]?.replays===1);
    },course);
  }
  await page.goto(ORIGIN+'/?course=asl&mode=study');
  await page.getByRole('button',{name:/Mode: Study/}).focus();
  await page.keyboard.press('ArrowDown');
  await page.getByRole('option',{name:'Test',exact:true}).click();
  await page.getByRole('button',{name:/Mode: Test/}).waitFor();
  await page.getByRole('button',{name:/Mode: Test/}).click();
  await page.getByRole('option',{name:'Type',exact:true}).click();
  await page.getByRole('button',{name:/Mode: Type/}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='free-input');
  assert.equal(await page.locator('#free-input').evaluate(e=>e.selectionStart),0);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.evaluate(()=>document.querySelector('dialog').open),true);
  await audit('settings/study');
  await page.getByRole('tab',{name:'Audio'}).click();
  await audit('settings/audio');
  await page.getByLabel('Play Morse audio during practice').check();
  await page.getByRole('tab',{name:'Accessibility'}).click();
  await audit('settings/accessibility');
  await page.getByLabel('Larger text and controls').check();
  await page.getByLabel('Enhanced contrast').check();
  await page.getByLabel('Untimed tests only').check();
  await page.getByLabel('Show accuracy only').check();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(),0);
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Settings');
  await page.setViewportSize({width:320,height:568});
  for(const mode of ['study','test','type']){
    await page.goto(ORIGIN+'/?course=braille&mode='+mode+'&direction=decode');
    await page.getByRole('button',{name:new RegExp('Mode: '+mode[0].toUpperCase()+mode.slice(1))}).waitFor();
    const result=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,large:document.querySelector('.app')?.classList.contains('large-controls')}));
    assert.ok(result.large,'Preferences must survive navigation');
    assert.ok(result.width<=result.viewport+1,'Horizontal overflow: '+mode+' '+JSON.stringify(result));
    await audit('320px enhanced '+mode);
  }
  // Native modals must remain fully within the viewport with an internal
  // scrollport, including landscape and 320px-wide devices.
  for(const viewport of [{width:320,height:400},{width:390,height:540},{width:768,height:350}]){
    await page.setViewportSize(viewport);
    await page.goto(ORIGIN+'/?course=asl&mode=study');
    const footer=page.getByRole('link',{name:'David Watson'});
    assert.equal(await footer.getAttribute('href'),'https://davidlwatsonjr.com/');
    await page.getByRole('button',{name:'Settings'}).click();
    for(const tab of ['Study','Audio','Accessibility']){
      await page.getByRole('tab',{name:tab}).click();
      const bounds=await page.locator('dialog.settings-dialog').boundingBox();
      assert.ok(bounds&&bounds.y>=-1&&bounds.y+bounds.height<=viewport.height+1,'Settings exceeds viewport: '+JSON.stringify({viewport,bounds}));
      if(viewport.width<=600){
        assert.ok(Math.abs(bounds.height-viewport.height*0.8)<1,'Mobile Settings height must stay at 80% across tabs');
      }
      const scroll=await page.locator('dialog.settings-dialog .modal-scroll').evaluate(e=>({client:e.clientHeight,height:e.scrollHeight,overflow:getComputedStyle(e).overflowY}));
      assert.equal(scroll.overflow,'auto','Settings content must scroll internally');
      assert.ok(scroll.client<=viewport.height,'Settings scroll area exceeds viewport');
      await audit('settings/'+tab+'/'+viewport.height);
    }
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Progress'}).click();
    await page.getByRole('dialog',{name:'Learning progress'}).waitFor();
    const bounds=await page.locator('dialog.progress-dialog').boundingBox();
    assert.ok(bounds&&bounds.y>=-1&&bounds.y+bounds.height<=viewport.height+1,'Progress exceeds viewport: '+JSON.stringify({viewport,bounds}));
    await audit('progress/'+viewport.height);
    await page.getByRole('button',{name:'Close progress'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Progress');
  }
  await page.setViewportSize({width:390,height:844});
  // All dismissal routes keep preference edits, while deletion requires an explicit action.
  await page.goto(ORIGIN+'/?course=asl&mode=study');
  const settingsOpener=page.getByRole('button',{name:'Settings',exact:true});
  const settingsModal=page.getByRole('dialog',{name:'Settings',exact:true});
  for(const method of ['icon','footer','escape','backdrop','back']){
    await settingsOpener.click();
    await settingsModal.waitFor();
    if(method==='icon')await settingsModal.getByRole('button',{name:'Close',exact:true}).click();
    else if(method==='footer')await settingsModal.getByRole('button',{name:'Done',exact:true}).click();
    else if(method==='escape')await page.keyboard.press('Escape');
    else if(method==='back'){const url=page.url();await page.goBack();assert.equal(page.url(),url);}
    else await page.mouse.click(2,2);
    await settingsModal.waitFor({state:'hidden'});
    assert.ok(await settingsOpener.evaluate(el=>el===document.activeElement));
    await page.waitForFunction(()=>!history.state?.__dwatsonModalHistory);
  }
  await page.getByRole('button',{name:'Progress',exact:true}).click();
  const deleteTrigger=page.getByRole('button',{name:'Delete saved progress'});
  await deleteTrigger.click();
  const confirmation=page.getByRole('dialog',{name:'Delete saved progress?'});
  await confirmation.waitFor();
  assert.ok(await confirmation.getByRole('button',{name:'Cancel',exact:true}).evaluate(el=>el===document.activeElement));
  await audit('delete-progress-confirmation');
  const progressUrl=page.url();
  await page.goBack(); assert.equal(page.url(),progressUrl);
  await confirmation.waitFor({state:'hidden'});
  assert.ok(await page.getByRole('dialog',{name:'Learning progress'}).isVisible());
  await page.getByRole('dialog',{name:'Learning progress'}).getByRole('button',{name:'Close',exact:true}).click();
  // Language multi-select: check all, then two systems, then one.
  await page.goto(ORIGIN+'/?course=asl&mode=study');
  const language=page.getByRole('button',{name:/Languages:/});
  await language.click();
  await page.getByRole('option',{name:'All languages'}).click();
  await page.getByRole('button',{name:'Done'}).click();
  await page.locator('.combined-row').first().waitFor();
  assert.equal(await page.locator('.combined-row').count(),3);
  await audit('multilingual/study-all');
  await language.click();
  await page.getByRole('option',{name:'ASL',exact:true}).click();
  await page.getByRole('button',{name:'Done'}).click();
  assert.equal(await page.locator('.combined-row').count(),2);
  await page.getByRole('button',{name:/Mode: Study/}).click();
  await page.getByRole('option',{name:'Type',exact:true}).click();
  assert.equal(await page.locator('.type-language').count(),2);
  const typed=page.getByRole('textbox',{name:'Your text'});
  await typed.fill('HELLO');
  assert.equal(await page.locator('.type-language').count(),2);
  assert.equal(await page.locator('.segmented').count(),0);
  await audit('multilingual/type-pair');
  await page.getByRole('button',{name:/Mode: Type/}).click();
  await page.getByRole('option',{name:'Test',exact:true}).click();
  await page.getByRole('button',{name:/Content:/}).click();
  await page.getByRole('option',{name:'Word Recall'}).click();
  await page.getByRole('button',{name:/Content: Word Recall/}).waitFor();
  await page.getByRole('button',{name:'Start test'}).click();
  await page.getByRole('group',{name:/Playing word/}).waitFor();
  assert.equal(await page.locator('.recall-symbol .combined-row').count(),2);
  await audit('multilingual/word-recall-pair');
  await page.goto(ORIGIN+'/?courses=asl,braille,morse&mode=type');
  assert.equal(await page.locator('.type-language').count(),3);
  await audit('multilingual/type-all');

  for(const course of ['asl','braille','morse']){await page.goto(ORIGIN+'/learn/'+course+'.html');await audit('guide/'+course);}
  for(const width of [320,768,1280]){
    await page.setViewportSize({width,height:844});
    await page.goto(ORIGIN+'/');
    const footer=page.getByRole('contentinfo');
    await footer.getByRole('link',{name:'Privacy Policy'}).click();
    await page.getByRole('heading',{name:'Privacy Policy',level:1}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/privacy/');
    assert.ok(await page.getByRole('link',{name:'support@davidlwatsonjr.com'}).isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Privacy policy horizontal overflow');
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.brand em').textContent(),'Easy','Privacy wordmark must match the app');
    assert.ok(await page.evaluate(()=>document.fonts.check('700 23px "Outfit Variable"')&&document.fonts.check('400 16px "DM Sans Variable"')),'Privacy fonts unavailable');
    await audit('privacy/'+width);
  }
  if(issues.length){console.error(JSON.stringify(issues,null,2));throw new Error(issues.length+' accessibility violations found');}
  console.log('Accessibility browser checks passed: 9 views, active quizzes, keyboard navigation, settings focus, preferences, 320px reflow and all learning guides.');
} finally {if(browser)await browser.close();server.kill();}
