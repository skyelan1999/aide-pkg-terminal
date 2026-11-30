'use strict';

module.exports = async function openWorkbenchOverflow(root) {
  const disclosure = root.locator('#tool-overflow');
  if ((await disclosure.getAttribute('open')) === null) await root.locator('#tool-overflow summary').click();
};
