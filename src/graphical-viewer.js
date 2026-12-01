'use strict';
(() => {
  function socketURL(path) {
    if (typeof path !== 'string' || !/^\/plugin-viewer\/[a-f0-9]{64}\/websockify$/.test(path)) {
      throw Error('图形窗口地址无效');
    }
    const url = new URL(path, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.href;
  }

  async function writeClipboard(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    const area = document.createElement('textarea');
    area.value = text;
    area.readOnly = true;
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (_) {}
    area.remove();
    return copied;
  }

  function connect(path, {screen, state, copy,resolution,clearOnDisconnect=false,onReady,onDisconnect}) {
    const url = socketURL(path);
    if (typeof AideTerminalRFB !== 'function') throw Error('图形组件未加载，请重新打开工作台');
    let clipboard = '', connected = true;
    state.textContent = '正在连接图形窗口';
    copy.hidden = true;
    const client = new AideTerminalRFB(screen, url, {credentials: {password: ''}});
    client.clipViewport = false;
    client.scaleViewport = true;
    // Fit in CSS pixels at the actual per-window zoom/DPI; preserve the
    // desktop's framebuffer resolution and its input-coordinate mapping.
    client.resizeSession = false;
    let resolutionObserver;
    function updateResolution() {
      const canvas=screen.querySelector('canvas');
      if(!resolution)return;
      resolution.hidden=!canvas?.width||!canvas.height;
      resolution.textContent=resolution.hidden?'':canvas.width+' × '+canvas.height+' px';
    }
    if(resolution){
      resolutionObserver=new MutationObserver(updateResolution);
      resolutionObserver.observe(screen,{attributes:true,attributeFilter:['width','height'],childList:true,subtree:true});
    }
    client.focusOnClick = true;
    const clear = () => {
      connected = false;
      clipboard = '';
      copy.hidden = true;
      copy.onclick = null;
      screen.onpaste = null;
      resolutionObserver?.disconnect();
      if(resolution){resolution.hidden=true;resolution.textContent='';}
    };
    client.addEventListener('connect', () => {
      if (connected) {state.textContent = '图形已连接';updateResolution();onReady?.();}
    });
    client.addEventListener('disconnect', event => {
      if (!connected) return;
      clear();
      if (clearOnDisconnect) screen.replaceChildren();
      state.textContent = event.detail?.clean === false ? '图形窗口连接中断' : '图形窗口已断开';
      onDisconnect?.();
    });
    client.addEventListener('clipboard', event => {
      if (!connected || typeof event.detail?.text !== 'string') return;
      clipboard = event.detail.text;
      copy.hidden = !clipboard;
    });
    copy.onclick = async () => {
      if (!clipboard || !connected) return;
      const copied = await writeClipboard(clipboard);
      if (connected) state.textContent = copied ? '已复制远程剪贴板' : '浏览器未允许复制';
    };
    screen.onpaste = event => {
      const text = event.clipboardData?.getData('text');
      if (text && connected) { client.clipboardPasteFrom(text); event.preventDefault(); }
    };
    return () => {
      if (connected) {
        clear();
        client.disconnect();
      }
      screen.replaceChildren();
    };
  }

  window.AideTerminalViewer = {connect};
})();
