(async () => {
const root = $('#root'), card = h => `<div class="card" style="margin-bottom:16px">${h}</div>`;
const LN = { A1: 'A1 — Beginner', A2: 'A2 — Elementary', B1: 'B1 — Intermediate', B2: 'B2 — Upper-Intermediate' };
const pct = (a, b) => b ? Math.round(100 * a / b) : null;
const sug = p => p == null ? '—' : p < 40 ? 'A1 (early)' : p < 60 ? 'A1' : p < 75 ? 'A2' : p < 90 ? 'B1' : 'B2 (provisional)';
const fmt = d => d ? new Date(d).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const bar = e => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px"><img class="lg" src="/assets/logo.png" alt="English in Action"><div style="text-align:right"><small class="mut">${esc(e)}</small><br><button class="btn gh sm" id="lo">Log out</button></div></div>`;
let me = '';
async function logout() { await sb.auth.signOut(); loginView(); }
const bindLo = () => { const b = $('#lo'); if (b) b.onclick = logout; };

function loginView() {
  root.innerHTML = `<div style="max-width:420px;margin:40px auto">${card(`<h1>Admin</h1><p class="mut">English in Action · Academic team</p><form id="f"><label class="f">Email</label><input type="email" name="e" required><label class="f">Password</label><input type="password" name="p" required><button class="btn" style="margin-top:16px;width:100%">Log in</button><div class="err" id="err"></div></form>`)}</div>`;
  $('#f').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: f.get('e'), password: f.get('p') });
    if (error) $('#err').textContent = error.message; else init(); };
}

async function init() {
  if (!sb) { root.innerHTML = card('<p class="err">Platform not configured (assets/config.js).</p>'); return; }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return loginView();
  me = session.user.email;
  let ok = false; try { ok = await rpc('is_admin'); } catch (e) {}
  if (!ok) { root.innerHTML = bar(me) + card('<h2>No access</h2><p>This account is not registered as an administrator.</p>'); bindLo(); return; }
  listView();
}

async function listView() {
  root.innerHTML = bar(me) + card('Loading…'); bindLo();
  const [t, r, ev] = await Promise.all([
    sb.from('tests').select('id,status,started_at,time_used_seconds,auto_score,auto_max,students(full_name,email,phone)').order('started_at', { ascending: false }),
    sb.from('answers').select('test_id').eq('needs_review', true),
    sb.from('evaluations').select('test_id,final_level,created_at').order('created_at', { ascending: false })]);
  if (t.error) { root.innerHTML = bar(me) + card(`<p class="err">${esc(t.error.message)}</p>`); bindLo(); return; }
  const rev = {}, fin = {};
  (r.data || []).forEach(x => rev[x.test_id] = (rev[x.test_id] || 0) + 1);
  (ev.data || []).forEach(x => { if (!(x.test_id in fin)) fin[x.test_id] = x.final_level; });
  const rows = t.data;
  root.innerHTML = bar(me) + card(`<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Students & tests (${rows.length})</h2><button class="btn gh sm" id="rf">Refresh</button></div>
    <input type="text" id="q" placeholder="Search name or email…" style="margin:12px 0"><div class="tw"><table><thead><tr><th>Name</th><th>Contact</th><th>Status</th><th>Started</th><th>Time</th><th>Objective</th><th>Suggestion</th><th>To review</th><th>Final level</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`);
  bindLo(); $('#rf').onclick = listView;
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    $('#tb').innerHTML = rows.filter(x => ((x.students?.full_name || '') + (x.students?.email || '')).toLowerCase().includes(q)).map(x => {
      const s = x.students || {}, sub = x.status === 'submitted', p = sub ? pct(x.auto_score, x.auto_max) : null;
      return `<tr><td><b>${esc(s.full_name)}</b></td><td>${esc(s.email)}<br>${esc(s.phone)}</td><td>${sub ? 'Submitted' : '<span class="tag">In progress</span>'}</td><td>${fmt(x.started_at)}</td><td>${x.time_used_seconds != null ? Math.round(x.time_used_seconds / 60) + ' min' : '—'}</td><td>${p != null ? p + '%' : '—'}</td><td>${sug(p)}</td><td>${rev[x.id] || 0}</td><td><b>${esc(fin[x.id] || '—')}</b></td><td><button class="btn gh sm" data-id="${x.id}">Open</button></td></tr>`;
    }).join('') || '<tr><td colspan="10">No tests yet.</td></tr>';
    document.querySelectorAll('[data-id]').forEach(b => b.onclick = () => detailView(b.dataset.id));
  };
  $('#q').oninput = draw; draw();
}

async function detailView(id) {
  root.innerHTML = bar(me) + card('Loading…'); bindLo();
  const [t, qs, an, ev] = await Promise.all([
    sb.from('tests').select('*,students(*)').eq('id', id).single(),
    sb.from('questions').select('id,position,section,type,prompt,points,question_keys(correct)').order('position'),
    sb.from('answers').select('id,question_id,answer,is_correct,auto_points,needs_review,final_points').eq('test_id', id),
    sb.from('evaluations').select('*').eq('test_id', id).order('created_at', { ascending: false })]);
  const err = t.error || qs.error || an.error || ev.error;
  if (err) { root.innerHTML = bar(me) + card(`<p class="err">${esc(err.message)}</p>`); bindLo(); return; }
  const s = t.data.students, A = an.data, E = ev.data, last = E[0] || {};
  const R = qs.data.map(q => ({ q, a: A.find(x => x.question_id === q.id), k: [].concat(q.question_keys || [])[0]?.correct }));
  const essay = R.find(x => x.q.type === 'essay');
  const calc = () => { let o = 0, m = 0; R.forEach(({ q, a }) => { if (q.type === 'essay') return; m += Number(q.points); if (a) o += Number(a.final_points ?? a.auto_points ?? 0); });
    const w = essay?.a?.final_points; return { o, m, p: pct(o, m), w: w == null ? null : Number(w) }; };
  const kpi = () => { const c = calc(); return `<div><small>Objective</small><br><b>${c.o} / ${c.m}</b> (${c.p ?? 0}%)</div><div><small>Suggestion</small><br><b>${sug(c.p)}</b></div><div><small>Writing</small><br><b>${c.w ?? '—'} / 15</b></div><div><small>Time used</small><br><b>${t.data.time_used_seconds != null ? Math.round(t.data.time_used_seconds / 60) + ' min' : '—'}</b></div>`; };
  const body = R.filter(x => x.q.type !== 'essay').map(({ q, a, k }) => `<tr class="${a ? (a.needs_review ? 'warn' : a.is_correct ? 'good' : 'bad') : ''}"><td>${q.position}</td><td>${esc(q.section)}</td><td>${esc(q.prompt)}</td><td>${a ? esc(a.answer) : '<i class="mut">no answer</i>'}</td><td>${esc(k ?? '')}</td><td>${a ? a.auto_points : '—'}${a?.needs_review ? ' ⚠' : ''} / ${q.points}</td><td>${a ? `<input class="fp" type="number" step="0.5" min="0" max="${q.points}" data-a="${a.id}" value="${a.final_points ?? ''}" placeholder="${a.auto_points}">` : ''}</td></tr>`).join('');
  const lv = (n, v) => `<select name="${n}"><option value="">—</option>${Object.keys(LN).map(k => `<option value="${k}" ${v === k ? 'selected' : ''}>${LN[k]}</option>`).join('')}</select>`;
  root.innerHTML = bar(me) + card(`<button class="btn gh sm" id="bk">← All students</button><h2 style="margin-bottom:0">${esc(s.full_name)}</h2><p class="mut" style="margin-top:4px">${esc(s.email)} · ${esc(s.phone)}${s.age ? ' · ' + s.age + ' years' : ''}<br>Started ${fmt(t.data.started_at)} · Submitted ${fmt(t.data.submitted_at)}${t.data.auto_submitted ? ' (time ran out)' : ''} · ${t.data.status}</p><div class="kpi" id="kpi">${kpi()}</div>`)
  + (essay ? card(`<h2>Writing</h2><div class="passage">${esc(essay.a?.answer || '(no answer)')}</div>${essay.a ? `<label class="f">Writing score (0–15): task 4 · grammar 4 · vocabulary 3 · organisation 2 · spelling 2</label><input class="fp" type="number" step="0.5" min="0" max="15" data-a="${essay.a.id}" value="${essay.a.final_points ?? ''}">` : ''}`) : '')
  + card(`<h2>Answers</h2><p class="mut" style="margin-top:0">Green = correct · Red = wrong · Yellow ⚠ = needs your review. Type a score in the last column to override the automatic points.</p><div class="tw"><table><thead><tr><th>#</th><th>Section</th><th>Question</th><th>Student answer</th><th>Correct answer</th><th>Auto points</th><th>Teacher points</th></tr></thead><tbody>${body}</tbody></table></div>`)
  + card(`<h2>Speaking & final placement</h2><form id="ef"><div class="g2"><div><label class="f">Speaking score (0–15)</label><input type="number" name="sp" step="0.5" min="0" max="15" value="${last.speaking_score ?? ''}"></div><div><label class="f">Recommended level</label>${lv('rl', last.recommended_level)}</div></div>
    <label class="f">Speaking notes</label><textarea name="sn" rows="3">${esc(last.speaking_notes || '')}</textarea>
    <div class="g2"><div><label class="f">Final level (confirmed)</label>${lv('fl', last.final_level)}</div></div>
    <label class="f">Teacher comments</label><textarea name="tc" rows="3">${esc(last.teacher_comments || '')}</textarea>
    <p class="mut" style="font-size:14px">Do not assign B1 or B2 from grammar scores alone: Speaking and Writing must support the result.</p>
    <button class="btn">Save evaluation</button><div class="err" id="eerr"></div></form>`)
  + card(`<h2>Evaluation history</h2>${E.length ? `<div class="tw"><table><thead><tr><th>Date</th><th>By</th><th>Speaking</th><th>Recommended</th><th>Final</th><th>Comments</th></tr></thead><tbody>${E.map(e => `<tr><td>${fmt(e.created_at)}</td><td>${esc(e.evaluator)}</td><td>${e.speaking_score ?? '—'}</td><td>${esc(e.recommended_level || '—')}</td><td><b>${esc(e.final_level || '—')}</b></td><td>${esc(e.teacher_comments || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">No evaluations saved yet.</p>'}`);
  bindLo(); $('#bk').onclick = listView;
  document.querySelectorAll('.fp').forEach(i => i.onchange = async () => {
    const v = i.value === '' ? null : Number(i.value);
    const { error } = await sb.from('answers').update({ final_points: v }).eq('id', i.dataset.a);
    if (error) { alert(error.message); return; }
    A.find(x => x.id === i.dataset.a).final_points = v; i.style.background = '#e6f7e9'; $('#kpi').innerHTML = kpi(); });
  $('#ef').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target), sp = f.get('sp');
    const { error } = await sb.from('evaluations').insert({ test_id: id, writing_score: calc().w, speaking_score: sp === '' ? null : Number(sp), speaking_notes: f.get('sn') || null,
      recommended_level: f.get('rl') || null, final_level: f.get('fl') || null, teacher_comments: f.get('tc') || null, evaluator: me });
    if (error) $('#eerr').textContent = error.message; else detailView(id); };
}
init();
})();
