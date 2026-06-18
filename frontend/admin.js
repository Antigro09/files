/* ============================================================
   Admin panel — talks to the backend API. Authentication is a
   real server-side session (HttpOnly cookie); this script only
   holds an in-memory CSRF token for state-changing requests.
   ============================================================ */

let csrfToken = null;

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : str;
  return div.innerHTML;
}

// ── Screen toggling ──────────────────────────────────────────────────────────
function showLogin() {
  csrfToken = null;
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('admin-ui').style.display = 'none';
}

function showAdmin() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('admin-ui').style.display = 'block';
  renderTable();
  renderSubmissions();
}

/* If a call fails because the session lapsed, drop back to the login screen. */
function handledAuthError(err) {
  if (err && err.status === 401) {
    showLogin();
    return true;
  }
  return false;
}

// ── Session bootstrap ────────────────────────────────────────────────────────
(async function init() {
  try {
    const me = await apiGet('/api/auth/me');
    csrfToken = me.csrf_token;
    showAdmin();
  } catch (e) {
    showLogin();
  }
})();

// ── Login ────────────────────────────────────────────────────────────────────
document.getElementById('login-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  const errorEl = document.getElementById('login-error');
  const attemptsEl = document.getElementById('login-attempts');
  const btn = document.getElementById('login-btn');
  errorEl.textContent = '';
  attemptsEl.textContent = '';

  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-pw').value;
  btn.disabled = true;

  try {
    const res = await apiSend('/api/auth/login', 'POST', { username: username, password: password });
    csrfToken = res.csrf_token;
    document.getElementById('login-pw').value = '';
    showAdmin();
  } catch (err) {
    if (err.status === 429) {
      errorEl.textContent = err.message; // server-side lockout / rate limit
    } else {
      errorEl.textContent = 'Incorrect username or password.';
    }
  } finally {
    btn.disabled = false;
  }
});

// ── Logout ───────────────────────────────────────────────────────────────────
document.getElementById('btn-logout').addEventListener('click', async function () {
  try { await apiSend('/api/auth/logout', 'POST', null, csrfToken); } catch (e) { /* ignore */ }
  showLogin();
});

// ════════════════════════════════════════════════════════════════════════════
// PROJECTS
// ════════════════════════════════════════════════════════════════════════════
const form = document.getElementById('project-form');
const codeField = document.getElementById('field-code');
const titleField = document.getElementById('field-title');
const descField = document.getElementById('field-description');
const editOriginalField = document.getElementById('edit-code-original');
const submitBtn = document.getElementById('submit-btn');
const cancelBtn = document.getElementById('cancel-edit');
const formHeading = document.getElementById('form-heading');
const statusEl = document.getElementById('form-status');
const tableBody = document.getElementById('project-table-body');
const tableEmpty = document.getElementById('table-empty');

function setStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = 'form-status' + (type ? ' ' + type : '');
}

async function renderTable() {
  let projects = [];
  try {
    projects = await apiGet('/api/projects');
  } catch (err) {
    handledAuthError(err);
    return;
  }
  tableBody.innerHTML = '';

  if (projects.length === 0) {
    tableEmpty.hidden = false;
    return;
  }
  tableEmpty.hidden = true;

  projects.forEach(function (project) {
    const row = document.createElement('tr');
    row.innerHTML =
      '<td class="code-cell">' + escapeHtml(project.code) + '</td>' +
      '<td>' + escapeHtml(project.title) + '</td>' +
      '<td>' + escapeHtml(project.description || '') + '</td>' +
      '<td class="row-actions">' +
        '<button type="button" class="btn btn-ghost" data-action="edit" data-code="' + escapeHtml(project.code) + '">Edit</button>' +
        '<button type="button" class="btn btn-danger" data-action="delete" data-code="' + escapeHtml(project.code) + '">Remove</button>' +
      '</td>';
    tableBody.appendChild(row);
  });
}

function resetForm() {
  form.reset();
  editOriginalField.value = '';
  formHeading.textContent = 'Add a project';
  submitBtn.textContent = 'Add project';
  cancelBtn.hidden = true;
  setStatus('', '');
}

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const code = codeField.value.trim();
  const title = titleField.value.trim();
  const description = descField.value.trim();
  const originalCode = editOriginalField.value;

  if (!code || !title) {
    setStatus('Code and title are required.', 'error');
    return;
  }

  const body = { code: code, title: title, description: description };
  submitBtn.disabled = true;
  try {
    if (originalCode) {
      await apiSend('/api/projects/' + encodeURIComponent(originalCode), 'PUT', body, csrfToken);
      setStatus('Project updated.', 'success');
    } else {
      await apiSend('/api/projects', 'POST', body, csrfToken);
      setStatus('Project added.', 'success');
    }
    await renderTable();
    resetForm();
  } catch (err) {
    if (!handledAuthError(err)) setStatus(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

cancelBtn.addEventListener('click', resetForm);

tableBody.addEventListener('click', async function (e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const code = btn.dataset.code;

  if (btn.dataset.action === 'edit') {
    let projects = [];
    try { projects = await apiGet('/api/projects'); } catch (err) { handledAuthError(err); return; }
    const project = projects.find(function (p) { return p.code === code; });
    if (!project) return;
    codeField.value = project.code;
    titleField.value = project.title;
    descField.value = project.description || '';
    editOriginalField.value = project.code;
    formHeading.textContent = 'Edit project';
    submitBtn.textContent = 'Save changes';
    cancelBtn.hidden = false;
    setStatus('', '');
    codeField.focus();
    document.querySelector('.admin-section').scrollIntoView({ behavior: 'smooth' });
  }

  if (btn.dataset.action === 'delete') {
    if (!confirm('Remove project "' + code + '"?')) return;
    try {
      await apiSend('/api/projects/' + encodeURIComponent(code), 'DELETE', null, csrfToken);
      await renderTable();
      if (editOriginalField.value === code) resetForm();
    } catch (err) {
      if (!handledAuthError(err)) setStatus(err.message, 'error');
    }
  }
});

// ════════════════════════════════════════════════════════════════════════════
// QUOTE SUBMISSIONS
// ════════════════════════════════════════════════════════════════════════════
function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
  } catch (e) { return iso; }
}

function yesNo(bool) { return bool ? 'Yes' : 'No'; }

function subField(label, val, full) {
  return '<div class="sub-field' + (full ? ' full' : '') + '">' +
    '<div class="sub-field-label">' + label + '</div>' +
    '<div class="sub-field-value">' + escapeHtml(val || '—') + '</div>' +
  '</div>';
}

function subFieldBadge(label, isYes) {
  const cls = isYes ? 'badge-yes' : 'badge-no';
  return '<div class="sub-field">' +
    '<div class="sub-field-label">' + label + '</div>' +
    '<div class="sub-field-value"><span class="badge ' + cls + '">' + (isYes ? 'Yes' : 'No') + '</span></div>' +
  '</div>';
}

async function renderSubmissions() {
  const list = document.getElementById('submissions-list');
  const empty = document.getElementById('submissions-empty');
  const clearBtn = document.getElementById('btn-clear-submissions');
  list.innerHTML = '';

  let subs = [];
  try {
    subs = await apiGet('/api/quotes');
  } catch (err) {
    handledAuthError(err);
    return;
  }

  if (subs.length === 0) {
    empty.hidden = false;
    clearBtn.style.display = 'none';
    return;
  }
  empty.hidden = true;
  clearBtn.style.display = 'inline-block';

  subs.forEach(function (s) {
    const card = document.createElement('div');
    card.className = 'submission-card';
    card.innerHTML =
      '<div class="submission-card-header">' +
        '<div>' +
          '<div class="submission-name">' + escapeHtml(s.name || 'Unknown') + '</div>' +
          '<div class="submission-meta">' + escapeHtml(s.email || '') +
            (s.phone ? ' &middot; ' + escapeHtml(s.phone) : '') +
            ' &middot; ' + formatDate(s.submitted_at) + '</div>' +
        '</div>' +
        '<span class="submission-chevron">&#9660;</span>' +
      '</div>' +
      '<div class="submission-body">' +
        '<div class="sub-grid">' +
          subField('Client type', s.client_type) +
          subField('Company', s.company) +
          subField('Square footage', s.square_footage ? s.square_footage + ' sq ft' : '—') +
          subField('Address', s.address) +
          subField('Needed by', s.needed_by) +
          subField('Urgency', s.urgency) +
          subFieldBadge('Dark rooms', s.dark_rooms) +
          subFieldBadge('Exterior scan', s.exterior_scan) +
          subFieldBadge('No vision markers', !s.vision_markers) +
          (s.notes ? subField('Notes', s.notes, true) : '') +
        '</div>' +
        '<div class="submission-actions">' +
          '<button class="btn-delete-sub" data-id="' + s.id + '">Delete submission</button>' +
        '</div>' +
      '</div>';

    card.querySelector('.submission-card-header').addEventListener('click', function () {
      card.classList.toggle('is-open');
    });

    card.querySelector('.btn-delete-sub').addEventListener('click', async function (ev) {
      ev.stopPropagation();
      try {
        await apiSend('/api/quotes/' + this.dataset.id, 'DELETE', null, csrfToken);
        await renderSubmissions();
      } catch (err) { handledAuthError(err); }
    });

    list.appendChild(card);
  });
}

document.getElementById('btn-clear-submissions').addEventListener('click', async function () {
  if (!confirm('Delete all submissions? This cannot be undone.')) return;
  let subs = [];
  try { subs = await apiGet('/api/quotes'); } catch (err) { handledAuthError(err); return; }
  for (const s of subs) {
    try { await apiSend('/api/quotes/' + s.id, 'DELETE', null, csrfToken); }
    catch (err) { if (handledAuthError(err)) return; }
  }
  await renderSubmissions();
});

// ════════════════════════════════════════════════════════════════════════════
// CHANGE PASSWORD
// ════════════════════════════════════════════════════════════════════════════
document.getElementById('change-pw-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  const statusPw = document.getElementById('pw-status');
  statusPw.className = 'form-status';
  statusPw.textContent = '';

  const current = document.getElementById('pw-current').value;
  const newPw = document.getElementById('pw-new').value;
  const confirmPw = document.getElementById('pw-confirm').value;

  if (newPw.length < 12) {
    statusPw.className = 'form-status error';
    statusPw.textContent = 'New password must be at least 12 characters.';
    return;
  }
  if (newPw !== confirmPw) {
    statusPw.className = 'form-status error';
    statusPw.textContent = 'New passwords do not match.';
    return;
  }

  try {
    await apiSend('/api/auth/change-password', 'POST',
      { current_password: current, new_password: newPw }, csrfToken);
    this.reset();
    statusPw.className = 'form-status success';
    statusPw.textContent = 'Password updated.';
  } catch (err) {
    if (!handledAuthError(err)) {
      statusPw.className = 'form-status error';
      statusPw.textContent = err.message;
    }
  }
});
