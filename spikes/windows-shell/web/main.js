const answer = document.getElementById('answer');
const { invoke } = window.__TAURI_INTERNALS__;
answer.textContent = await invoke('ping');
for (const forbidden of ['plugin:event|listen', 'plugin:window|close', 'plugin:app|version'])
  answer.textContent += await invoke(forbidden).then(
    () => ' ALLOWED ' + forbidden,
    () => ' refused',
  );
await invoke('tell', { text: 'page ' + answer.textContent + ' ' + window.navigator.userAgent });
