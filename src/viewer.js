'use strict';
(() => {
  const state = document.getElementById('viewer-state');
  document.getElementById('viewer-close').onclick = () => window.close();
  window.addEventListener('message',event=>{
    // Sandboxed viewer has an opaque origin. Require both the real host origin
    // and this view's unguessable one-use route before following a close signal.
    if(event.origin!==location.origin||event.data?.type!=='aide.terminal.viewer.close'||event.data.route!==location.pathname)return;
    window.close();
  });
  try {
    const path = location.pathname.replace(/\/window$/, '/websockify');
    if (path === location.pathname) throw Error('图形窗口地址无效');
    const disconnect = AideTerminalViewer.connect(path, {
      screen: document.getElementById('viewer-screen'),
      state,
      copy: document.getElementById('viewer-copy'),
      resolution: document.getElementById('viewer-resolution'),
      clearOnDisconnect: true,
    });
    window.addEventListener('pagehide', disconnect, {once:true});
  } catch (error) {
    state.textContent = error.message;
  }
})();
