// One right click menu. The highlighted text stays on this computer until an address is found in it.
import { findAddress } from './lib.js';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'gidiup', title: 'Check with Gidiup', contexts: ['selection'] });
});
chrome.contextMenus.onClicked.addListener(info => {
  const address = findAddress(info.selectionText) || '';
  chrome.windows.create({ url: 'popup.html?address=' + address + '&asked=1', type: 'popup', width: 380, height: 580 });
});
