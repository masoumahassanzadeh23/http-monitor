const $ = id => document.getElementById(id);
let base = localStorage.getItem('server') || 'http://localhost:4010';
let token = sessionStorage.getItem('token') || '';
let urls = [], editId = null, busy = false;
$('server').value = base;
$('date').value = new Date().toISOString().slice(0, 10);
function message(text, type = '') { $('message').textContent = text; $('message').className = type; }
function showPage() { $('auth').hidden = !!token; $('dashboard').hidden = !token; $('logout').hidden = !token; }
function logout() { token = ''; sessionStorage.removeItem('token'); urls = []; $('urls').replaceChildren(); $('selected').replaceChildren(); $('stats').replaceChildren(); $('alerts').replaceChildren(); $('edit').hidden = true; showPage(); }
async function api(path, method = 'GET', body, protectedRoute = true) {
  const headers = {};
  if (protectedRoute) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try { response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('ارتباط با سرور برقرار نشد. آدرس و اجرای سرور را بررسی کنید.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && protectedRoute) logout();
    let errors = {400:'درخواست نامعتبر است',401:'ورود نامعتبر است یا باید دوباره وارد شوید',404:'آدرس مورد نظر پیدا نشد',409: path === '/users' ? 'نام کاربری تکراری است' : 'تداخل در ثبت آدرس یا رسیدن به محدودیت ثبت',415:'نوع داده نامعتبر است',500:'خطای داخلی سرور'};
    throw new Error((errors[response.status] || 'خطای سرور') + ' (' + response.status + ')' + (data?.message ? ': ' + data.message : ''));
  }
  if (data === null) throw new Error('پاسخ سرور معتبر نیست');
  return data;
}
async function run(action) {
  if (busy) return;
  busy = true; message('در حال بارگذاری...');
  const buttons = [...document.querySelectorAll('button, #selected')];
  buttons.forEach(b => b.disabled = true);
  try { await action(); } catch (e) { message(e.message, 'error'); }
  finally { busy = false; buttons.forEach(b => b.disabled = false); }
}
function bindForm(id, action) { $(id).addEventListener('submit', e => { e.preventDefault(); if (e.target.reportValidity()) run(() => action(e.target)); }); }
function credentials(form) { return {username: form.username.value, password: form.password.value}; }
function settings(form) { return {interval_seconds: Number(form.interval_seconds.value), failure_threshold: Number(form.failure_threshold.value)}; }
function cell(row, value, cls = '') { const td = row.insertCell(); td.textContent = value; td.className = cls; return td; }
function renderUrls() {
  const old = $('selected').value;
  $('urls').replaceChildren(); $('selected').replaceChildren();
  $('empty').textContent = urls.length ? '' : 'آدرسی ثبت نشده است.';
  for (const u of urls) {
    const row = $('urls').insertRow();
    cell(row, u.url).dir = 'ltr'; cell(row, u.status, u.status);
    cell(row, u.interval_seconds); cell(row, u.failure_threshold);
    cell(row, u.last_checked_at ?? 'هنوز بررسی نشده'); cell(row, u.last_status_code ?? '—'); cell(row, u.consecutive_failures);
    const b = document.createElement('button'); b.textContent = 'ویرایش';
    b.onclick = () => { editId = u.id; $('editTitle').textContent = 'ویرایش ' + u.url; $('edit').interval_seconds.value = u.interval_seconds; $('edit').failure_threshold.value = u.failure_threshold; $('edit').hidden = false; };
    row.insertCell().append(b);
    $('selected').add(new Option(u.url, u.id));
  }
  if (urls.some(u => String(u.id) === old)) $('selected').value = old;
  $('stats').replaceChildren(); $('alerts').replaceChildren(); $('edit').hidden = true;
}
async function loadUrls() { urls = await api('/urls'); renderUrls(); }
function showResult(u) { message('نتیجه سرور: ' + u.url + ' | بازه: ' + u.interval_seconds + ' | آستانه: ' + u.failure_threshold + ' | وضعیت: ' + u.status, 'success'); }
$('saveServer').onclick = () => { const value = $('server').value.trim().replace(/\/+$/, ''); if (!/^https?:\/\//.test(value) || !$('server').checkValidity()) return message('آدرس سرور نامعتبر است', 'error'); logout(); base = value; localStorage.setItem('server', base); message('آدرس سرور تنظیم شد', 'success'); };
$('logout').onclick = () => { logout(); message('از حساب خارج شدید'); };
bindForm('register', async f => { const user = await api('/users', 'POST', credentials(f), false); message('ثبت‌نام موفق: ' + user.username, 'success'); f.reset(); });
bindForm('login', async f => { const data = await api('/login', 'POST', credentials(f), false); token = data.access_token; sessionStorage.setItem('token', token); f.reset(); showPage(); await loadUrls(); message('ورود موفق', 'success'); });
$('refresh').onclick = () => run(async () => { await loadUrls(); message('فهرست دریافت شد', 'success'); });
bindForm('add', async f => { if (urls.length >= 20) throw new Error('حداکثر ۲۰ آدرس مجاز است'); const u = await api('/urls', 'POST', {url: f.url.value, ...settings(f)}); f.reset(); await loadUrls(); showResult(u); });
bindForm('edit', async f => { const u = await api('/urls/' + editId, 'PATCH', settings(f)); await loadUrls(); showResult(u); });
$('cancel').onclick = () => { $('edit').hidden = true; };
function selectedPath() { if (!$('selected').value) throw new Error('ابتدا یک آدرس انتخاب کنید'); return '/urls/' + $('selected').value; }
$('selected').onchange = () => { $('stats').replaceChildren(); $('alerts').replaceChildren(); };
function paragraph(parent, text) { const p = document.createElement('p'); p.textContent = text; parent.append(p); }
function bar(parent, label, count, total, cls) { paragraph(parent, label + ': ' + count); const div = document.createElement('div'); div.className = 'bar'; const span = document.createElement('span'); span.className = cls; span.style.width = (count / total * 100) + '%'; div.append(span); parent.append(div); }
bindForm('statsForm', async () => { const parent = $('stats'); parent.replaceChildren(); const s = await api(selectedPath() + '/statistics?date=' + encodeURIComponent($('date').value)); paragraph(parent, 'تاریخ UTC: ' + s.date + ' | کل بررسی‌ها: ' + s.total_checks); if (!s.total_checks) paragraph(parent, 'داده‌ای برای این روز وجود ندارد (موفق: ۰، ناموفق: ۰)'); else { bar(parent, 'موفق', s.successful_checks, s.total_checks, 'good'); bar(parent, 'ناموفق', s.failed_checks, s.total_checks, 'bad'); } message('آمار دریافت شد', 'success'); });
$('alertsButton').onclick = () => run(async () => { const parent = $('alerts'); parent.replaceChildren(); const alerts = await api(selectedPath() + '/alerts'); if (!alerts.length) paragraph(parent, 'هشداری وجود ندارد.'); for (const a of alerts) paragraph(parent, 'زمان: ' + a.created_at + ' | تعداد خطا: ' + a.failure_count + ' | آستانه: ' + a.failure_threshold); message('هشدارها دریافت شدند', 'success'); });
showPage(); if (token) $('refresh').click();
