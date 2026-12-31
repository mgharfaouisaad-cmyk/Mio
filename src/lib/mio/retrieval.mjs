const STOP_WORDS = new Set([
  "avec", "dans", "pour", "estce", "comment", "faire", "cette", "cela", "document",
  "quel", "quelle", "quels", "quelles", "mon", "ma", "mes", "les", "des", "une",
  "qui", "que", "quoi", "sur", "par", "aux", "plus", "moins", "the", "and", "for",
  "la", "le", "du", "de", "en", "au", "et", "un", "une", "a",
]);

export function normalizeMioSearchText(value) {
  return String(value ?? "")
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function getMioQueryTerms(value) {
  return Array.from(new Set(
    (normalizeMioSearchText(value).match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .filter(term => !STOP_WORDS.has(term))
  )).slice(0, 18);
}

/**
 * Rank private Mio records by lexical relevance while preserving a bounded recent
 * fallback. This is deliberately deterministic and does not change confidence,
 * provenance, project scope, or ownership filters applied by the caller.
 */
export function rankMioRecords(records, query, fieldWeights, limit = 20, fallbackLimit = 4) {
  const normalizedQuery = normalizeMioSearchText(query);
  const terms = getMioQueryTerms(query);
  const scored = records.map((record, index) => {
    let score = 0;
    for (const [field, weight] of Object.entries(fieldWeights)) {
      const value = normalizeMioSearchText(record?.[field]);
      if (!value) continue;
      if (normalizedQuery.length >= 8 && value.includes(normalizedQuery)) score += 8 * weight;
      const tokens = value.split(" ").filter(Boolean);
      for (const term of terms) {
        const occurrences = tokens.filter(token => token === term).length;
        if (occurrences > 0) score += weight * (2 + Math.min(occurrences - 1, 2));
      }
    }
    const timestamp = Date.parse(record?.updated_at ?? record?.captured_at ?? record?.created_at ?? "") || 0;
    return { record, score, timestamp, index };
  }).sort((a, b) => b.score - a.score || b.timestamp - a.timestamp || a.index - b.index);

  const matched = scored.filter(item => item.score > 0).slice(0, Math.max(0, limit));
  const fallback = scored
    .filter(item => item.score === 0)
    .slice(0, Math.max(0, Math.min(fallbackLimit, limit - matched.length)));
  return [...matched, ...fallback].map(item => item.record);
}
