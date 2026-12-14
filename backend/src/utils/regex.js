// User text used inside a RegExp: escape every special character, so "(.*" is literal.
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
