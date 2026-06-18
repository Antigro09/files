/* ============================================================
   Quote form — submits to the backend API (POST /api/quotes).
   Replaces the old localStorage + Web3Forms flow. The database
   is now the source of truth.
   ============================================================ */

// ── Toggles (visual only; booleans are read at submit time) ──────────────────
function bindToggle(checkboxId, trackId) {
  const cb = document.getElementById(checkboxId);
  const track = document.getElementById(trackId);
  function sync() { track.classList.toggle('is-on', cb.checked); }
  cb.addEventListener('change', sync);
  sync();
}
bindToggle('q-darkrooms', 'track-darkrooms');
bindToggle('q-exterior', 'track-exterior');
bindToggle('q-vision', 'track-vision');

// ── Client type radios ───────────────────────────────────────────────────────
const otherWrap = document.getElementById('other-specify-wrap');
let clientType = '';
document.querySelectorAll('input[name="_ct"]').forEach(function (r) {
  r.addEventListener('change', function () {
    const isOther = this.value === 'Other';
    otherWrap.style.display = isOther ? 'block' : 'none';
    clientType = this.value;
    if (!isOther) document.getElementById('q-other-specify').value = '';
  });
});

// ── Submit ───────────────────────────────────────────────────────────────────
document.getElementById('quote-form').addEventListener('submit', async function (e) {
  e.preventDefault();

  const errorEl = document.getElementById('form-error-msg');
  const submitBtn = document.getElementById('submit-btn');
  errorEl.style.display = 'none';

  const name = document.getElementById('q-name').value.trim();
  const email = document.getElementById('q-email').value.trim();
  const sqft = document.getElementById('q-sqft').value.trim();
  const neededBy = document.getElementById('q-needed-by').value;
  const isOther = clientType === 'Other';
  const otherSpec = document.getElementById('q-other-specify').value.trim();

  const missing = [];
  if (!name) missing.push('Name');
  if (!email) missing.push('Email');
  if (!sqft) missing.push('Square footage');
  if (!neededBy) missing.push('Needed by date');
  if (!clientType) missing.push('Client type');
  if (isOther && !otherSpec) missing.push('Please specify your role under Other');

  if (missing.length) {
    errorEl.textContent = 'Please fill in: ' + missing.join(', ') + '.';
    errorEl.style.display = 'block';
    return;
  }

  const payload = {
    name: name,
    email: email,
    phone: document.getElementById('q-phone').value.trim(),
    company: document.getElementById('q-company').value.trim(),
    client_type: isOther && otherSpec ? 'Other: ' + otherSpec : clientType,
    square_footage: sqft ? parseInt(sqft, 10) : null,
    address: document.getElementById('q-address').value.trim(),
    dark_rooms: document.getElementById('q-darkrooms').checked,
    exterior_scan: document.getElementById('q-exterior').checked,
    vision_markers: !document.getElementById('q-vision').checked,
    notes: document.getElementById('q-notes').value.trim(),
    needed_by: neededBy || null,
    urgency: document.getElementById('q-urgency').value || '',
  };

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending...';

  try {
    await apiSend('/api/quotes', 'POST', payload);
    document.getElementById('quote-form').style.display = 'none';
    document.getElementById('success-panel').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    const detail = err.status === 429
      ? 'Too many requests. Please wait a moment and try again.'
      : err.message;
    errorEl.textContent = 'Something went wrong: ' + detail + ' Please try again.';
    errorEl.style.display = 'block';
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send quote request';
  }
});
