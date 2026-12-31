// Plays whole lessons by keyboard, answering from the tones actually scheduled, and checks the
// contract that matters with eyes closed: right plays the next sound, wrong stays silent, the end is audible.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const PORT='4176',ORIGIN='http://127.0.0.1:'+PORT,SHOTS=process.env.TRAINING_SHOTS;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',PORT,'--strictPort'],{stdio:'inherit'});
let browser;
try{
  for(let i=0;;i++){try{if((await fetch(ORIGIN)).ok)break;}catch{}if(i===80)throw new Error('Preview server not ready');await new Promise(r=>setTimeout(r,250));}
  browser=await chromium.launch(process.env.RELEASE_CHROMIUM_PATH?{executablePath:process.env.RELEASE_CHROMIUM_PATH,args:['--no-sandbox','--no-proxy-server']}:{});
  if(SHOTS)await mkdir(SHOTS,{recursive:true});
  async function open(course,storage={},viewport={width:390,height:844}){
    const context=await browser.newContext({viewport,serviceWorkers:'block',deviceScaleFactor:SHOTS?2:1});
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>{throw error;});
    await page.addInitScript(storage=>{
      for(const [key,value] of Object.entries(storage))if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value));
      window.tones=[];window.fanfare=0;
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(at){this.beganAt=at;return start.call(this,at);};
      OscillatorNode.prototype.stop=function(at){
        if(at!==undefined){if(this.type==='sawtooth')window.fanfare++;else window.tones.push(at-.01-this.beganAt);}
        return stop.call(this,at);
      };
    },storage);
    await page.goto(ORIGIN+'/?course='+course+'&mode=study');
    return page;
  }
  const shot=(page,name)=>SHOTS&&page.screenshot({path:SHOTS+'/'+name+'.png'});
  async function audit(page,label){
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target+' '+n.failureSummary).join('; ')),[],label);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflows');
  }
  const answered=(page,n)=>page.waitForFunction(n=>document.querySelector('.drill-track')?.getAttribute('aria-label').startsWith(n+' of'),n);

  async function morse(){
    const timing={characterWpm:30,effectiveWpm:5,frequency:650,volume:70};
    const page=await open('morse',{'speakeasy:morse-timing:v1':timing});
    await page.getByRole('button',{name:/Start lesson/}).waitFor();
    await shot(page,'morse-home');
    await page.getByRole('button',{name:/Start lesson/}).click();
    let heard=0;
    // K is three tones and M is two.
    const listen=async()=>{
      await page.waitForFunction(n=>window.tones.length>n,heard);
      const total=await page.evaluate(()=>window.tones.length),count=total-heard;
      heard=total;
      assert.ok(count===3||count===2,'Unexpected tone count '+count);
      return count===3?'k':'m';
    };
    let target=await listen();
    await page.locator('.is-sounding').waitFor();
    await shot(page,'morse-listening');
    await page.locator('.drill-orb strong').waitFor();
    const wrong=target==='k'?'m':'k';
    await page.keyboard.press('z'); // Not in the lesson, so not graded.
    assert.equal(await page.locator('.drill-track .missed').count(),0);
    await page.keyboard.press(wrong);
    await page.getByText('Not '+wrong.toUpperCase()).first().waitFor();
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(()=>window.tones.length),heard,'A miss must stay silent');
    await audit(page,'morse miss');
    await shot(page,'morse-miss');
    await page.keyboard.press('Space');
    assert.equal(await listen(),target,'Space replays the same sound');
    await page.locator('.is-sounding').waitFor();
    for(let i=1;i<=20;i++){
      // Answers land during the sound and must be kept until it ends.
      await page.keyboard.press(target);
      if(i===12)await shot(page,'morse-streak');
      if(i<20){target=await listen();await page.locator('.is-sounding').waitFor();}
    }
    assert.equal(await page.evaluate(()=>window.fanfare),0,'No fanfare before the end');
    await page.getByRole('heading',{name:'Koch lesson complete'}).waitFor();
    assert.ok(await page.evaluate(()=>window.fanfare)>3,'Finishing plays the fanfare');
    await page.waitForTimeout(500);
    await shot(page,'morse-results');
    await audit(page,'morse results');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('speakeasy:morse-training:v1')));
    assert.equal(saved.history[0].correct,19,'Only the first answer is graded');
    assert.equal(saved.history[0].replays,1);
    assert.equal(saved.qualifyingPasses,1);
    await page.context().close();

    const early=await open('morse',{'speakeasy:morse-timing:v1':timing,'speakeasy:morse-training:v1':{lesson:25,qualifyingPasses:1,stats:{},history:[]}},{width:320,height:568});
    await early.getByRole('button',{name:/Start lesson/}).click();
    await early.locator('.drill-orb strong').waitFor();
    await audit(early,'morse 320px');
    await shot(early,'morse-320');
    await early.getByRole('button',{name:'End session'}).click();
    await early.getByRole('heading',{name:'Morse Training',level:2}).waitFor();
    assert.equal(await early.evaluate(()=>window.fanfare),0,'Leaving early is not a finish');
    await early.getByRole('button',{name:'Practice copy'}).click();
    await early.locator('.drill-orb strong').waitFor();
    await early.keyboard.press('Enter');
    await early.getByRole('button',{name:'Replay (1)'}).waitFor(); // Enter on an empty box replays.
    await early.context().close();
  }
  async function visual(course,lessonIndex,solve,{drill='lesson',clean=14}={}){
    const page=await open(course,{['speakeasy:guided:'+course+':v1']:{version:1,lessonIndex,qualifyingPasses:1,history:[]}});
    await page.getByRole('button',{name:/Start lesson/}).waitFor();
    await shot(page,course+lessonIndex+'-home');
    await audit(page,course+lessonIndex+' home');
    await page.getByRole('button',{name:drill==='flash'?'Practice':/Start lesson/,exact:true}).click();
    await page.locator('.drill-stage').waitFor();
    for(let i=1;i<=15;i++){
      await solve(page,i);
      await answered(page,i);
      if(i<15)await page.waitForFunction(()=>!document.querySelector('.is-right'));
    }
    await page.getByRole('heading',{name:drill==='flash'?'Practice complete':'Lesson complete'}).waitFor();
    assert.ok(await page.evaluate(()=>window.fanfare)>(drill==='flash'?3:7),'Finishing plays the fanfare, longer when unlocking');
    await page.waitForTimeout(500);
    await shot(page,course+lessonIndex+'-'+drill+'-results');
    await audit(page,course+' results');
    const saved=await page.evaluate(course=>JSON.parse(localStorage.getItem('speakeasy:guided:'+course+':v1')),course);
    assert.equal(saved.lessonIndex,drill==='flash'?lessonIndex:lessonIndex+1);
    if(drill==='flash')assert.equal(saved.qualifyingPasses,1,'Practice leaves the unlock count alone');
    assert.equal(saved.history[0].correct,clean);
    await page.context().close();
  }
  async function words(){
    const page=await open('asl',{'speakeasy:guided:asl:v1':{version:1,lessonIndex:5,qualifyingPasses:0,history:[]}});
    await page.getByLabel('Playback pace').selectOption('expert');
    await page.getByRole('button',{name:/Start lesson/}).click();
    const input=page.getByRole('textbox',{name:'Type the word'});
    const watch=()=>page.evaluate(()=>new Promise(resolve=>{
      let word='',last;
      const tick=setInterval(()=>{
        const image=document.querySelector('.guided-prompt img');
        if(!image){if(word){clearInterval(tick);resolve(word);}return;}
        if(image!==last){last=image;word+=image.getAttribute('src').match(/(\w)\.svg/)[1];}
      },15);
    }));
    const word=await watch();
    await input.waitFor();
    await page.keyboard.press('Enter');
    assert.equal(await watch(),word,'Enter on an empty box replays the word');
    await page.keyboard.type(word); // No Enter: the finished word is the answer.
    await answered(page,1);
    await page.getByText('Handshape 1 of').waitFor(); // The next word plays by itself.
    await shot(page,'asl-word');
    await page.keyboard.type('qq');
    assert.equal(await input.inputValue(),'QQ','Typing early stops playback without losing a key');
    await page.getByRole('button',{name:'End lesson'}).click();
    await page.getByRole('heading',{name:'Lesson ended early'}).waitFor();
    assert.equal(await page.evaluate(()=>window.fanfare),0,'Leaving early is not a finish');
    await page.context().close();
  }
  const BRAILLE={A:'1',B:'12',C:'14',D:'145',E:'15',F:'124',G:'1245',H:'125',I:'24',J:'245',K:'13',L:'123',M:'134',N:'1345',O:'135',P:'1234',Q:'12345',R:'1235',S:'234',T:'2345',U:'136',V:'1236',W:'2456',X:'1346',Y:'13456',Z:'1356'};
  await Promise.all([
    morse(),
    visual('asl',0,async(page,i)=>{
      const target=await page.locator('.guided-prompt img').getAttribute('src').then(src=>src.match(/(\w)\.svg/)[1]);
      if(i===5){
        for(const miss of 'abcoy'.replace(target,'').slice(0,2))await page.keyboard.press(miss);
        await page.getByText('It’s '+target.toUpperCase()).first().waitFor();
        await audit(page,'asl reveal');await shot(page,'asl-reveal');
      }
      if(i===8)await page.getByRole('group',{name:'Answers'}).getByRole('button',{name:target.toUpperCase(),exact:true}).click();
      else await page.keyboard.press(target);
      if(i===9)await shot(page,'asl-right');
    }),
    visual('braille',4,async(page,i)=>{
      const target=await page.locator('.guided-target').textContent();
      if(i===3){
        const miss=[...'123456'].find(dot=>!BRAILLE[target].includes(dot));
        await page.keyboard.press(miss);
        await page.getByText('Dot '+miss+' isn’t in '+target).first().waitFor();
        await audit(page,'braille miss');await shot(page,'braille-miss');
      }
      // Finishing the cell is the answer: no Enter. Even prompts use the Braille writer's home row.
      for(const dot of BRAILLE[target])await page.keyboard.press(i%2?dot:'fdsjkl'[dot-1]);
    }),
    visual('asl',4,async(page,i)=>{
      const target=await page.locator('.guided-prompt img').getAttribute('src').then(src=>src.match(/(\w)\.svg/)[1]);
      if(i===2){
        await page.locator('.guided-prompt img').waitFor({state:'detached'});
        const miss=target==='a'?'b':'a';
        await page.keyboard.press(miss);
        await page.getByText('Not '+miss.toUpperCase()).first().waitFor();
        await page.waitForTimeout(300);
        assert.equal(await page.locator('.guided-prompt img').count(),0,'A miss does not flash it again');
        await audit(page,'asl flash hidden');await shot(page,'asl-flash-hidden');
        await page.keyboard.press('Space');
        await page.locator('.guided-prompt img').waitFor();
      }
      await page.keyboard.press(target);
    },{drill:'flash'}),
    words(),
  ]);
  console.log('Training browser checks passed: Morse, ASL and Braille lessons played start to finish by keyboard.');
}finally{await browser?.close();server.kill();}
