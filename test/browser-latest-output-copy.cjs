'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {workspace,until}=require('./session-feature-fixture');

(async()=>{
  const cleanup=[],f=workspace({after:fn=>cleanup.push(fn)}),space=f.m.space(f.ui);
  const add=(key,name,status,output)=>{
    const id=key.repeat(24);
    const rec={id,kind:'workspace',name,host:'demo',port:22,username:'device',status,cwd:'.',cols:100,rows:30,createdAt:new Date().toISOString(),logging:true,history:Buffer.alloc(0),base:0,offset:0,worker:null};
    space.records.set(id,rec);
    if(output)f.m.output(space,rec,Buffer.from(output));
    return id;
  };
  const active=add('a','Active fixture','running','demo@app:~$ old\r\nprevious command\r\n\x1b[32mdemo@app:~$\x1b[0m printf active\r\nactive\r\ndemo@app:~$ ');
  const ended=add('b','Ended fixture','exited','demo@app:~$ printf ended\r\nended\r\ndemo@app:~$ ');
  const empty=add('c','Empty fixture','saved','');
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const origin='https://terminal-copy.test';
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    await context.grantPermissions(['clipboard-read'],{origin});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let delayRead,readCalls=0,failRead=false;
    await page.exposeFunction('terminalCall', async(tool,args)=>{
      const action=tool.replace(/^terminal_session_/,'');
      if(action==='read'){
        assert.equal(args.view,'latest');++readCalls;
        if(failRead)throw Error('fixture read failure');
        if(delayRead)await delayRead;
      }
      assert.equal(typeof f.m[action],'function',tool);
      return {status:'result',result:await f.m[action](f.ui,args)};
    });
    await page.addInitScript(()=>{window.fixtureClient={connect:async()=>({capabilities:['bridge.renew','daemon.detach']}),onEvent(){},close(){},call:(name,args)=>window.terminalCall(name,args)};});
    const source=fs.readFileSync(path.join(__dirname,'../workbench.html'),'utf8');
    const html=source.replace("bridge = AideWorkbenchClient.create('terminal')","bridge = window.fixtureClient");
    assert.notEqual(html,source);
    await page.route(origin+'/**',route=>route.request().url().endsWith('/workbench')?route.fulfill({contentType:'text/html',headers:{
      'Permissions-Policy':'camera=(), microphone=(), geolocation=(), usb=(), serial=(), clipboard-read=(), clipboard-write=()',
      'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; connect-src 'none'; worker-src blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-downloads",
    },body:html}):route.fulfill({contentType:'text/html',body:'<iframe title="终端" allow="fullscreen *" sandbox="allow-scripts allow-downloads" style="width:100%;height:830px" src="/workbench"></iframe>'}));
    await page.goto(origin+'/');
    const view=page.frameLocator('iframe'),button=view.locator('#latest-output'),status=view.locator('#latest-output-status');
    const approval=()=>button.evaluate(()=>({origin:self.origin,clipboardWrite:document.featurePolicy.allowsFeature('clipboard-write')}));
    assert.deepEqual(await approval(),{origin:'null',clipboardWrite:false});
    const clipboard=()=>page.evaluate(()=>navigator.clipboard.readText());
    const select=id=>view.locator('[data-session-id="'+id+'"]').click();
    const feedback=expected=>until(async()=>await status.textContent()===expected,expected);
    assert.equal(await button.textContent(),'复制最近输出');
    await select(active);await button.click();await feedback('已复制最近输出');
    assert.equal(await clipboard(),'demo@app:~$ printf active\nactive\ndemo@app:~$ ');
    assert.equal(await view.locator('dialog[open]').count(),0);
    await select(ended);await button.click();await feedback('已复制最近输出');
    const expected='demo@app:~$ printf ended\nended\ndemo@app:~$ ';
    assert.equal(await clipboard(),expected);
    await select(empty);await button.click();await feedback('暂无保留输出');assert.equal(await clipboard(),expected);
    failRead=true;await button.click();await feedback('读取最近输出失败，请重试');assert.equal(await clipboard(),expected);failRead=false;
    await select(active);
    let releaseRead;delayRead=new Promise(resolve=>{releaseRead=resolve;});
    await button.click();await feedback('正在读取…');
    await select(ended);await select(active);
    releaseRead();delayRead=null;
    await select(empty);await button.click();await feedback('暂无保留输出');
    assert.equal(await clipboard(),expected);
    await select(active);delayRead=new Promise(resolve=>{releaseRead=resolve;});
    await button.click();await feedback('正在读取…');
    await page.evaluate(()=>{const field=document.createElement('input');document.body.prepend(field);field.focus();});
    assert.equal(await button.evaluate(()=>document.hasFocus()),false);
    releaseRead();delayRead=null;await feedback('未能复制，请重新点击');
    assert.equal(await clipboard(),expected);
    const beforeSynthetic=readCalls;
    await button.evaluate(el=>el.click());assert.equal(readCalls,beforeSynthetic);
    assert.equal(await view.locator('#latest-output-dialog').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS: actual clipboard with Aide opaque iframe/CSP and clipboard-write=(); active, ended, empty, failure, session switch, focus loss and synthetic click');
  }finally{await browser.close();for(const fn of cleanup.reverse())await fn();}
})().catch(error=>{console.error(error);process.exitCode=1;});
