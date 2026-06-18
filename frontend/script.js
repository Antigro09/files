/* ============================================================
   Public gallery + viewer. Projects come from the backend API
   (GET /api/projects) instead of localStorage.
   ============================================================ */

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : str;
  return div.innerHTML;
}

async function fetchProjects() {
  try {
    const data = await apiGet('/api/projects');
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

const gridEl = document.getElementById('project-grid');

if (gridEl) {
  const countEl = document.getElementById('gallery-count');
  const emptyEl = document.getElementById('empty-state');
  const gallerySection = document.getElementById('gallery');
  const heroSection = document.querySelector('.hero');
  const viewerSection = document.getElementById('viewer-section');
  const aboutSection = document.getElementById('about');

  let projectsCache = [];

  function renderGallery(projects) {
    projectsCache = projects;
    gridEl.innerHTML = '';

    if (projects.length === 0) {
      emptyEl.hidden = false;
      countEl.textContent = '0 scans on record';
      return;
    }

    emptyEl.hidden = true;
    countEl.textContent = projects.length === 1
      ? '1 scan on record'
      : `${projects.length} scans on record`;

    projects.forEach(project => {
      const card = document.createElement('button');
      card.className = 'project-card';
      card.type = 'button';
      card.setAttribute('aria-label', `Open ${project.title}`);
      card.innerHTML = `
        <div class="project-card-thumb">
          <span class="project-card-thumb-label">Matterport scan</span>
        </div>
        <div class="project-card-body">
          <p class="project-card-code">${escapeHtml(project.code)}</p>
          <h3 class="project-card-title">${escapeHtml(project.title)}</h3>
          <p class="project-card-desc">${escapeHtml(project.description || '')}</p>
        </div>
      `;
      card.addEventListener('click', () => openViewer(project));
      gridEl.appendChild(card);
    });
  }

  function openViewer(project) {
    document.getElementById('viewer-title').textContent = project.title;
    document.getElementById('viewer-code-display').textContent = `ID> ${project.code}`;
    document.getElementById('viewer-desc').textContent = project.description || '';
    document.getElementById('viewer-iframe').src =
      `https://my.matterport.com/show/?m=${encodeURIComponent(project.code)}`;

    heroSection.hidden = true;
    gallerySection.hidden = true;
    aboutSection.hidden = true;
    viewerSection.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeViewer() {
    document.getElementById('viewer-iframe').src = '';
    viewerSection.hidden = true;
    heroSection.hidden = false;
    gallerySection.hidden = false;
    aboutSection.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.getElementById('back-to-gallery').addEventListener('click', closeViewer);

  const lookupForm = document.getElementById('lookup-form');
  const lookupInput = document.getElementById('lookup-input');
  const lookupError = document.getElementById('lookup-error');

  lookupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = lookupInput.value.trim().toLowerCase();
    const match = projectsCache.find(p => (p.code || '').toLowerCase() === code);

    if (match) {
      lookupError.hidden = true;
      openViewer(match);
    } else {
      lookupError.hidden = false;
      closeViewer();
      gallerySection.scrollIntoView({ behavior: 'smooth' });
    }
  });

  fetchProjects().then(renderGallery);
}
