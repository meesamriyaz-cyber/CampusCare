import { API_BASE_URL } from '../config';

export async function apiRequest(
  path,
  { method = 'GET', token = '', body, headers = {}, timeoutMs = 15000 } = {}
) {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${safePath}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });
  } catch (networkErr) {
    const isAbort = networkErr?.name === 'AbortError';
    const err = new Error(
      isAbort ? 'Request timed out — you appear to be offline.' : 'Network request failed — offline mode.'
    );
    err.status = 0;
    err.cause = networkErr;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}
