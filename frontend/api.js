/* ============================================================
   Shared API helpers — same-origin fetch with cookie auth + CSRF.
   ============================================================ */

async function apiError(res) {
  let message = 'Request failed (' + res.status + ').';
  try {
    const data = await res.json();
    if (data && data.detail) {
      message = typeof data.detail === 'string' ? data.detail : 'Invalid request.';
    }
  } catch (e) { /* non-JSON error body */ }
  const err = new Error(message);
  err.status = res.status;
  return err;
}

async function apiGet(path) {
  const res = await fetch(path, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw await apiError(res);
  return res.status === 204 ? null : res.json();
}

/* method: POST | PUT | PATCH | DELETE.  csrf required for state-changing admin calls. */
async function apiSend(path, method, body, csrf) {
  const headers = { 'Accept': 'application/json' };
  if (body !== undefined && body !== null) headers['Content-Type'] = 'application/json';
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const res = await fetch(path, {
    method: method,
    credentials: 'same-origin',
    headers: headers,
    body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw await apiError(res);
  return res.status === 204 ? null : res.json();
}
