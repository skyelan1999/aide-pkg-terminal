'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({headless:true,
    ...(process.env.CHROMIUM_PATH && {executablePath:process.env.CHROMIUM_PATH}),
    args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const html = fs.readFileSync(path.join(__dirname,'../workbench.html'),'utf8')
      .replace("bridge = AideWorkbenchClient.create('terminal')", "bridge = window.fixtureClient");
    await page.addInitScript(() => {
      const session = {id:'a'.repeat(24),name:'设备 121',kind:'ssh',host:'fixture',port:22,
        username:'qa',cwd:'.',status:'running',logging:true,x11Enabled:true,x11ViewerPort:5701};
      window.fixtureClient = {
        connect:async()=>({capabilities:['bridge.renew','daemon.detach','viewer.window']}),
        onEvent(){},close(){},
        call:async tool=>({status:'result',result:tool==='terminal_session_poll'?{sessions:[session]}:{}}),
      };
    });
    await page.route('https://compact-terminal.test/', route=>route.fulfill({contentType:'text/html',body:html}));
    await page.goto('https://compact-terminal.test/');
    await page.locator('#graphical').waitFor();
    const terminal = page.locator('#terminal-area'), show = page.locator('#inspector-toggle');
    const inspector = page.locator('#connection-inspector'), more = page.locator('#tool-overflow summary');
    const settings = page.locator('#display-settings');
    for (const width of [1440,1024,840,768,390,320]) {
      await page.setViewportSize({width,height:900});
      const bounds = await terminal.boundingBox();
      assert(await inspector.isHidden(),'details default hidden');
      for (const id of ['new-top','graphical','latest-output','find','interrupt','logging','logs','inspector-toggle']) {
        const box = await page.locator('#'+id).boundingBox();
        assert(box && box.x>=0 && box.x+box.width<=width+1,id+' in view at '+width);
      }
      assert(await page.locator('html').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no document overflow');
      const toolbar = await page.locator('.toolbar').boundingBox();
      const tabs = await page.locator('#tabs').boundingBox();
      assert(tabs&&tabs.y+tabs.height<=toolbar.y+1,'session tabs are above the controls');
      assert.equal(await page.locator('#latest-output').evaluate(el=>el.closest('.tools')!==null),true);
      assert(toolbar.height <= (width>840?55:115),'compact toolbar at '+width);
      if(width>840)assert(bounds.width>width-240,'no reserved inspector width at '+width);
      await show.press('Enter');
      assert(await inspector.isVisible());
      assert.equal(await inspector.locator('#detail-state').innerText(),'运行中');
      assert.equal(await show.getAttribute('aria-expanded'),'true');
      assert.deepEqual(await terminal.boundingBox(),bounds,'details overlay never resizes terminal');
      await inspector.locator('#inspector-close').press('Escape');
      assert(await inspector.isHidden());
      assert.equal(await show.evaluate(el=>document.activeElement===el),true,'details restore focus');
      assert(await settings.isHidden());
      await more.press('Space');
      assert(await settings.isVisible());
      await page.keyboard.press('Tab');
      assert(await settings.evaluate(el=>document.activeElement===el),'menu actions reached by Tab');
      await page.keyboard.press('Escape');
      assert(await settings.isHidden());
      assert(await more.evaluate(el=>document.activeElement===el),'menu restore focus');
      await more.click();
      await page.locator('#connection-name').click();
      assert(await settings.isHidden(),'outside click dismisses');
      if(process.env.AIDE_EVIDENCE_DIR){
        fs.mkdirSync(process.env.AIDE_EVIDENCE_DIR,{recursive:true});
        await page.screenshot({path:path.join(process.env.AIDE_EVIDENCE_DIR,'compact-'+width+'.png')});
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: compact controls, keyboard/click disclosure, details overlay geometry and widths at 1440/1024/840/768/390/320');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
