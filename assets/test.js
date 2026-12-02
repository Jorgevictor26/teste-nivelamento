(async () => {
const token = localStorage.getItem('eia_token');
if (!token) { location.href = '/'; return; }
const G = {
  gram:['Grammar','Choose or write the correct answer.'], vocab:['Vocabulary','Choose the best word for the sentence.'], pic:['Picture Vocabulary',''],
  text_a:['Reading · A New Routine','Read the text and answer.'], text_b:['Reading · Learning Beyond the Classroom','Read the text and answer.'],
  listen_a:['Listening · A Phone Conversation','Listen and answer. You can listen up to 2 times.'], listen_b:['Listening · A Short Talk','Listen and answer. You can listen up to 2 times.'],
  writing:['Writing','Write directly in the box.']
};
let Q = [], A = {}, i = 0, view = 'q', deadline = 0, offset = 0, ended = false, w5 = 0, w1 = 0;
const timers = {}, plays = {}, app = $('#app');
const done = () => { localStorage.removeItem('eia_token'); location.href = '/placement-test/result'; };
const ans = id => (A[id] ?? '').toString().trim() !== '';
const answered = () => Q.filter(q => ans(q.id)).length;

try {
  const t = await rpc('get_test', { p_token: token });
  if (t.status === 'submitted') return done();
  Q = t.questions; A = t.answers || {};
  deadline = Date.parse(t.deadline_at); offset = Date.parse(t.server_now) - Date.now();
} catch (e) { app.innerHTML = `<h2>We could not load your test</h2><p class="err">${esc(e.message)}</p><a class="btn" href="/">Back to start</a>`; return; }

function head() {
  const n = answered(), N = Q.length, rv = view === 'review';
  const p = rv ? 100 : Math.round((i + 1) / N * 100), t = rv ? 1 : i / (N - 1), m = (a, b) => Math.round(a + (b - a) * t);
  const bar = $('#bar'); bar.style.width = p + '%'; bar.style.background = `rgb(${m(29, 220)},${m(78, 38)},${m(216, 38)})`;
  $('#ptxt').textContent = rv ? `Review · ${n} of ${N} answered` : `Question ${i + 1} of ${N} · ${p}% · ${n} answered`;
}
const setStat = (m, bad) => { const s = $('#stat'); if (s) { s.textContent = m; s.className = 'stat' + (bad ? ' bad' : ''); } };
function grid() { return `<div class="grid">${Q.map((q, k) => `<button class="n ${ans(q.id) ? 'a' : ''} ${view === 'q' && k === i ? 'c' : ''}" data-i="${k}">${k + 1}</button>`).join('')}</div>`; }
function bindGrid() { app.querySelectorAll('.n').forEach(b => b.onclick = () => { i = +b.dataset.i; view = 'q'; render(); scrollTo(0, 0); }); }

function render() {
  head();
  if (view === 'review') return renderReview();
  const q = Q[i], g = G[q.group_code] || ['', ''], v = A[q.id] ?? '';
  let h = `<div class="sec">${esc(g[0])}</div>${g[1] ? `<p class="instr">${esc(g[1])}</p>` : ''}`;
  if (q.passage) h += `<div class="passage">${esc(q.passage)}</div>`;
  if (q.audio_group) h += `<div class="audio"><button class="btn red" id="play">▶ Play audio</button><span id="pl" class="mut">${plays[q.audio_group] == null ? 'You can listen twice.' : `Plays left: ${plays[q.audio_group]}`}</span></div>`;
  if (q.image) h += `<div class="pic">${esc(q.image)}</div>`;
  h += `<h2 class="qt">${i + 1}. ${esc(q.prompt)}</h2>`;
  if (q.type === 'img') h += `<div class="imgs">${q.options.map(o => `<button type="button" class="im ${o.v === v ? 'sel' : ''}" data-v="${esc(o.v)}">${esc(o.e)}</button>`).join('')}</div>`;
  else if (q.options && q.options.length > 4) h += `<select id="in"><option value="">Choose…</option>${q.options.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (q.options) h += q.options.map(o => `<label class="opt"><input type="radio" name="o" value="${esc(o)}" ${o === v ? 'checked' : ''}> ${esc(o)}</label>`).join('');
  else if (q.type === 'essay') h += `<textarea id="in" rows="12" placeholder="Write your answer here…">${esc(v)}</textarea><div class="wc" id="wc"></div>`;
  else h += `<input id="in" type="text" value="${esc(v)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type your answer">`;
  h += `<div class="stat" id="stat"></div><div class="nav"><button class="btn gh" id="prev" ${i === 0 ? 'disabled' : ''}>Previous</button><button class="btn" id="next">${i === Q.length - 1 ? 'Review Answers' : 'Next'}</button></div>`;
  h += `<details><summary>All questions</summary>${grid()}</details>`;
  app.innerHTML = h; bindGrid();
  app.querySelectorAll('input[type=radio]').forEach(r => r.onchange = () => setAns(q.id, r.value));
  app.querySelectorAll('.im').forEach(b => b.onclick = () => { app.querySelectorAll('.im').forEach(x => x.classList.toggle('sel', x === b)); setAns(q.id, b.dataset.v); });
  const inp = $('#in');
  if (inp) { const wc = () => { const w = $('#wc'); if (w) w.textContent = (inp.value.trim().split(/\s+/).filter(Boolean).length) + ' words'; };
    inp.oninput = () => { setAns(q.id, inp.value, true); wc(); }; inp.onchange = () => setAns(q.id, inp.value); wc(); }
  $('#prev').onclick = () => go(i - 1);
  $('#next').onclick = () => i === Q.length - 1 ? (view = 'review', render()) : go(i + 1);
  const pb = $('#play'); if (pb) pb.onclick = () => play(q.audio_group, pb);
}
function go(k) { i = k; render(); scrollTo(0, 0); }

function renderReview() {
  const un = Q.length - answered();
  app.innerHTML = `<h2>Review Answers</h2><p>You answered <b>${Q.length - un}</b> of <b>${Q.length}</b> questions.${un ? ` <span class="tag">${un} unanswered.</span>` : ''}</p>
  <p class="mut">Blue = answered. Click a number to go back to that question.</p>${grid()}
  <div class="nav"><button class="btn gh" id="back">Back to questions</button><button class="btn red" id="sub">Submit Test</button></div>`;
  bindGrid(); $('#back').onclick = () => { view = 'q'; i = Q.length - 1; render(); };
  $('#sub').onclick = () => { $('#dmsg').textContent = un ? `You still have ${un} unanswered question(s).` : 'You have answered all questions.'; $('#dlg').showModal(); };
}
$('#dno').onclick = () => $('#dlg').close();
$('#dyes').onclick = () => { $('#dlg').close(); finish(false); };

function setAns(id, val, deb) {
  A[id] = val; head();
  const b = app.querySelector(`.n[data-i="${Q.findIndex(q => q.id === id)}"]`); if (b) b.classList.toggle('a', ans(id));
  clearTimeout(timers[id]); timers[id] = setTimeout(() => { timers[id] = 0; save(id); }, deb ? 700 : 0);
}
async function save(id) {
  try { const r = await rpc('save_answer', { p_token: token, p_question: id, p_answer: A[id] ?? '' });
    if (r.closed) { finish(true); return; } }
  catch (e) { setStat('⚠ Not saved — check your connection', true); }
}
async function flush() { await Promise.all(Object.keys(timers).filter(k => timers[k]).map(k => { clearTimeout(timers[k]); timers[k] = 0; return save(+k); })); }
async function finish(auto) {
  if (ended) return; ended = true;
  try { await flush(); await rpc('submit_test', { p_token: token }); }
  catch (e) { ended = false; if (auto) setTimeout(() => finish(true), 3000); else alert('Could not submit: ' + e.message + '\nPlease check your connection and try again.'); return; }
  done();
}

// ---- audio (max 2 plays, counted on the server) ----
function speak(script, btn) {
  const lines = script.split('\n').filter(Boolean).map(l => { const m = l.match(/^(\w+):\s*(.*)$/); return { who: m ? m[1] : '', t: m ? m[2] : l }; });
  const names = [...new Set(lines.map(l => l.who))], vs = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  speechSynthesis.cancel(); btn.disabled = true; let k = 0;
  const next = () => { if (k >= lines.length) { btn.disabled = false; return; }
    const l = lines[k++], u = new SpeechSynthesisUtterance(l.t), n = names.indexOf(l.who);
    u.lang = 'en-GB'; u.rate = 0.9; if (vs.length) u.voice = vs[n % vs.length]; u.pitch = names.length > 1 ? (n ? 0.8 : 1.2) : 1;
    u.onend = next; u.onerror = () => { btn.disabled = false; }; speechSynthesis.speak(u); };
  next();
}
async function play(g, btn) {
  try { const r = await rpc('play_audio', { p_token: token, p_group: g });
    if (!r.allowed) { plays[g] = 0; $('#pl').textContent = 'No plays left for this audio.'; btn.disabled = true; return; }
    plays[g] = r.plays_left; $('#pl').textContent = `Plays left: ${r.plays_left}`;
    if (r.url) { btn.disabled = true; const a = new Audio(r.url); a.onended = () => btn.disabled = false; a.play(); } else speak(r.tts_script, btn);
  } catch (e) { $('#pl').textContent = e.message; }
}
addEventListener('beforeunload', () => speechSynthesis.cancel());

// ---- timer ----
function banner(m, ms, crit) { const b = $('#banner'); b.innerHTML = `<div class="banner ${crit ? 'crit' : ''}">${m}</div>`; if (ms) setTimeout(() => b.innerHTML = '', ms); }
setInterval(() => {
  const left = Math.max(0, Math.round((deadline - (Date.now() + offset)) / 1000)), t = $('#timer');
  t.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  t.className = 'timer' + (left <= 60 ? ' crit' : left <= 300 ? ' warn' : '');
  if (left <= 300 && left > 60 && !w5) { w5 = 1; banner('⏰ 5 minutes remaining', 8000); }
  if (left <= 60 && !w1) { w1 = 1; banner('🚨 Only 1 minute left! Your test will be submitted automatically.', 0, true); }
  if (left <= 0) finish(true);
}, 500);
render();
})();
