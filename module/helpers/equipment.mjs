/**
 * Equipment helpers: trait lookups for weapons, armor and mounts (Castle Smithy).
 */

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Split a comma-separated trait list ("Two-Handed, Heavy, AP 2"). */
export function splitTraits(traits) {
  return String(traits ?? '').split(',').map((t) => t.trim()).filter(Boolean);
}

/**
 * Look up each trait in the glossary. A trait with a value is matched under its generic name:
 * "AP 2" → "AP X", "Variable Grip 1b" → "Variable Grip X", "Club (Swing)" → "Weapon Group (Swing or Thrust)".
 * @param {string} traits
 * @param {Record<string, string>} [glossary]  Defaults to CONFIG.CASUSBELLI.equipmentTraits
 * @returns {{name: string, description: string|null}[]}
 */
export function traitGlossary(traits, glossary = globalThis.CONFIG?.CASUSBELLI?.equipmentTraits ?? {}) {
  return splitTraits(traits).map((name) => {
    if (glossary[name]) return { name, description: glossary[name] };
    const valued = name.match(/^(.+?)\s+\d+\w*$/);
    if (valued && glossary[`${valued[1]} X`]) return { name, description: glossary[`${valued[1]} X`] };
    if (/\((Swing|Thrust)\)$/.test(name)) return { name, description: glossary['Weapon Group (Swing or Thrust)'] ?? null };
    return { name, description: null };
  });
}

/** HTML list of an item's traits with their rules text (unknown traits listed without text). */
export function traitsHtml(traits, glossary) {
  const entries = traitGlossary(traits, glossary);
  if (!entries.length) return '';
  return `<ul>${entries.map((t) => `<li><strong>${escape(t.name)}</strong>${t.description ? `: ${escape(t.description)}` : ''}</li>`).join('')}</ul>`;
}
