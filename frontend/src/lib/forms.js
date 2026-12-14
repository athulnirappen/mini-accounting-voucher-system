import { ApiError } from './api.js';

// Puts the server's { fields } under the matching inputs. Returns the message for
// a banner when the error does not belong to one field.
export function applyServerErrors(err, setError, knownFields = []) {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  let placed = false;
  for (const [field, message] of Object.entries(err.fields ?? {})) {
    if (knownFields.length === 0 || knownFields.includes(field)) {
      setError(field, { type: 'server', message });
      placed = true;
    }
  }
  return placed && err.code === 'VALIDATION_ERROR' ? null : err.message;
}
