/* ============================================================
   Shared data layer (localStorage acting as a JSON "database")
   ============================================================ */

const STORAGE_KEY = 'datumscan_projects';

const DEFAULT_PROJECTS = [
  {
    code: 'ovVhjwB2Vdy',
    title: 'Riverside Office Loft',
    description: 'Open-plan office fit-out, third floor, including reception and conference suite.'
  }
];

function loadProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PROJECTS));
      return DEFAULT_PROJECTS.slice();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (e) {
    return [];
  }
}

function saveProjects(projects) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

function findProjectByCode(code) {
  const normalized = (code || '').trim();
  if (!normalized) return null;
  return loadProjects().find(
    p => p.code.toLowerCase() === normalized.toLowerCase()
  ) || null;
}

/* ============================================================
   Client-side gallery + viewer
   ============================================================ */

const gridEl = document.getElementById('project-grid');
const countEl = document.getElementById('gallery-count');
const emptyEl = document.getElementById('empty-state');
const gallerySection = document.getElementById('gallery');
const heroSection = document.querySelector('.hero');
const viewerSection = document.getElementById('viewer-section');
const aboutSection = document.getElementById('about');

if (gridEl) {

  function renderGallery() {
    const projects = loadProjects();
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

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function openViewer(project) {
    document.getElementById('viewer-title').textContent = project.title;
    document.getElementById('viewer-code-display').textContent = `ID> ${project.code}`;
    document.getElementById('viewer-desc').textContent = project.description || '';
    document.getElementById('viewer-iframe').src = `https://my.matterport.com/show/?m=${encodeURIComponent(project.code)}`;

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

  /* Lookup form */
  const lookupForm = document.getElementById('lookup-form');
  const lookupInput = document.getElementById('lookup-input');
  const lookupError = document.getElementById('lookup-error');

  lookupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = lookupInput.value.trim();
    const match = findProjectByCode(code);

    if (match) {
      lookupError.hidden = true;
      openViewer(match);
    } else {
      lookupError.hidden = false;
      closeViewer();
      gallerySection.scrollIntoView({ behavior: 'smooth' });
    }
  });

  renderGallery();
}
