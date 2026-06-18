/* ============================================================
   Admin panel logic — depends on loadProjects/saveProjects
   from script.js
   ============================================================ */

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

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function setStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = 'form-status' + (type ? ' ' + type : '');
}

function renderTable() {
  const projects = loadProjects();
  tableBody.innerHTML = '';

  if (projects.length === 0) {
    tableEmpty.hidden = false;
    return;
  }
  tableEmpty.hidden = true;

  projects.forEach(project => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td class="code-cell">${escapeHtml(project.code)}</td>
      <td>${escapeHtml(project.title)}</td>
      <td>${escapeHtml(project.description || '')}</td>
      <td class="row-actions">
        <button type="button" class="btn btn-ghost" data-action="edit" data-code="${escapeHtml(project.code)}">Edit</button>
        <button type="button" class="btn btn-danger" data-action="delete" data-code="${escapeHtml(project.code)}">Remove</button>
      </td>
    `;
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

form.addEventListener('submit', (e) => {
  e.preventDefault();

  const code = codeField.value.trim();
  const title = titleField.value.trim();
  const description = descField.value.trim();
  const originalCode = editOriginalField.value;

  if (!code || !title) {
    setStatus('Code and title are required.', 'error');
    return;
  }

  const projects = loadProjects();
  const isEditing = !!originalCode;

  const duplicate = projects.find(
    p => p.code.toLowerCase() === code.toLowerCase() &&
         p.code.toLowerCase() !== originalCode.toLowerCase()
  );
  if (duplicate) {
    setStatus('A project with this code already exists.', 'error');
    return;
  }

  if (isEditing) {
    const idx = projects.findIndex(p => p.code.toLowerCase() === originalCode.toLowerCase());
    if (idx !== -1) {
      projects[idx] = { code, title, description };
    }
    setStatus('Project updated.', 'success');
  } else {
    projects.push({ code, title, description });
    setStatus('Project added.', 'success');
  }

  saveProjects(projects);
  renderTable();
  resetForm();
});

cancelBtn.addEventListener('click', resetForm);

tableBody.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;

  const code = btn.dataset.code;
  const projects = loadProjects();
  const project = projects.find(p => p.code === code);
  if (!project) return;

  if (btn.dataset.action === 'edit') {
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
    const remaining = projects.filter(p => p.code !== code);
    saveProjects(remaining);
    renderTable();
    if (editOriginalField.value === code) resetForm();
  }
});

renderTable();
