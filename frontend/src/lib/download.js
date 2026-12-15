import { api } from './api.js';

// The server names the file; only its last path part is used.
export function filenameFromDisposition(header, fallback) {
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header ?? '');
  const name = match ? decodeURIComponent(match[1]).split(/[/\\]/).pop() : '';
  return name || fallback;
}

// Exports need the Bearer token, so a plain link cannot be used: fetch the file through
// the API client, then hand it to the browser as a download.
export async function downloadReport(path, query, fallbackName) {
  const res = await api(path, { query, raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const name = filenameFromDisposition(res.headers.get('content-disposition'), fallbackName);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}
