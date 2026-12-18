const byId = (id) => document.getElementById(id);
const state = {};
function reset() {
  Object.assign(state, {
    a: 0,
    b: 0,
    double: 0,
    aux: 0,
    right: 0,
    left: 0,
    times: [],
    order: [],
    kinds: [],
    trusted: 0,
    formTrusted: 0,
    formSynthetic: 0,
    hidden: 0,
    esc: null,
    teardown: null,
  });
}
reset();
for (const name of ['click', 'auxclick', 'contextmenu', 'dblclick']) {
  document.addEventListener(
    name,
    (e) => {
      if (!(e.target instanceof Element) || !e.target.matches('.pad')) return;
      e.preventDefault();
      if (e.isTrusted) {
        state.trusted++;
        return;
      }
      if (name === 'dblclick') {
        state.double++;
        return;
      }
      if (name === 'contextmenu') {
        state.right++;
        return;
      }
      if (name === 'click') state.left++;
      else state.aux++;
      if (document.hidden) state.hidden++;
      state[e.target.id]++;
      if (state.times.length < 500000) state.times.push(performance.now());
      if (state.order.length < 10000) {
        state.order.push(e.target.id);
        state.kinds.push(e.button);
      }
    },
    true,
  );
}
byId('private').addEventListener('click', (event) => {
  state[event.isTrusted ? 'formTrusted' : 'formSynthetic']++;
});
byId('reset').onclick = reset;
byId('change').onclick = () => byId('a').replaceWith(byId('a').cloneNode(true));
byId('hidden').onclick = () => {
  byId('b').hidden = !byId('b').hidden;
};
byId('disabled').onclick = () => {
  byId('b').disabled = !byId('b').disabled;
};
byId('shadow').attachShadow({ mode: 'open' }).append(document.createElement('button'));
let animation = 0;
function refresh() {
  const span = state.times.at(-1) - state.times[0];
  const rate = span > 0 ? ((state.times.length - 1) * 1000) / span : 0;
  for (const [key, val] of Object.entries({
    ca: state.a,
    cb: state.b,
    rate: rate.toFixed(1),
    doubles: state.double,
  })) {
    if (byId(key).textContent !== String(val)) byId(key).textContent = String(val);
  }
  if (byId('dynamic').checked) {
    const sample = document.createElement('small');
    sample.textContent = 'Frame ' + ++animation;
    byId('noise').replaceChildren(sample);
    const pad = byId('a');
    pad.style.transform = 'translateX(' + Math.round(Math.sin(animation / 4) * 6) + 'px)';
  }
}
setInterval(refresh, 125);
let work = 0;
setInterval(() => {
  if (!byId('load').checked) return;
  // Controlled arithmetic workload. No spin loop waiting on wall time.
  for (let i = 0; i < 120000; i++) work = Math.sin(work + i);
}, 25);
window.lab = { state, reset, refresh };
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && e.isTrusted) state.esc = performance.now();
  },
  true,
);
new MutationObserver(() => {
  if (
    state.esc !== null &&
    state.teardown === null &&
    document.documentElement.lastElementChild === document.body
  )
    state.teardown = performance.now();
}).observe(document.documentElement, { childList: true });

// Compare platform primitives on the same thread, without dispatch overhead.
window.lab.compare = (strategy, interval, duration) =>
  new Promise((resolve) => {
    const queue = globalThis.scheduler;
    if (strategy === 'task' && !queue?.postTask) {
      resolve(null);
      return;
    }
    const start = performance.now(),
      times = [];
    let handle;
    const schedule = () => {
      if (strategy === 'task') void queue.postTask(tick, { delay: interval });
      if (strategy === 'timeout') setTimeout(tick, interval);
    };
    function tick() {
      const now = performance.now();
      times.push(now - start);
      if (now - start >= duration) {
        clearInterval(handle);
        resolve(times);
      } else schedule();
    }
    if (strategy === 'interval') handle = setInterval(tick, interval);
    else schedule();
  });
