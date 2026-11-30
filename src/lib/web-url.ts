// The one check for a link a person typed or imported: http or https only, so a "javascript:" or "data:" link can never be saved.
export const isWebUrl = (u: string) => /^https?:\/\/\S+$/i.test(u.trim());
