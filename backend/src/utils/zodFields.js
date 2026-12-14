// Turns Zod issues into { "lines.0.qty": "message" }: one message per field path,
// so the form can show it under the right input. `prefix` separates query/params from body.
export function zodFields(error, prefix = '') {
  const fields = {};
  for (const issue of error.issues) {
    const path = [prefix, ...issue.path].filter((p) => p !== '').join('.') || '_';
    if (!(path in fields)) fields[path] = issue.message;
  }
  return fields;
}
