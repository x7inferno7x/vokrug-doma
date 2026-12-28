'use strict';
const ext = globalThis.browser || globalThis.chrome;
document.getElementById('go').onsubmit = async event => {
  event.preventDefault();
  try {
    const text = document.getElementById('addr').value.trim();
    if(text&&!parseAddress(text)){
      document.getElementById('hint').textContent='Укажи только улицу, дом и при необходимости корпус. Номер квартиры убери.';
      return;
    }
    if (text) await ext.storage.local.set({draft: text});
    else await ext.storage.local.remove('draft');
    await ext.tabs.create({url: ext.runtime.getURL('compare.html')});
    window.close();
  } catch { document.getElementById('hint').textContent = 'Не удалось открыть сравнение. Проверь доступ к хранилищу.'; }
};
