import test from "node:test";
import assert from "node:assert/strict";
import { getMioQueryTerms, normalizeMioSearchText, rankMioRecords } from "../src/lib/mio/retrieval.mjs";

test("normalizes French accents and punctuation", () => {
  assert.equal(normalizeMioSearchText("Décision — École, déjà validée !"), "decision ecole deja validee");
});

test("removes common stop words without dropping useful terms", () => {
  assert.deepEqual(getMioQueryTerms("Retrouve la décision prise dans le dossier École"), ["retrouve", "decision", "prise", "dossier", "ecole"]);
});

test("ranks an older relevant memory ahead of newer unrelated memories", () => {
  const records = [
    { id: "recent", title: "Réunion générale", content: "Notes sans rapport", updated_at: "2026-12-31T12:00:00Z" },
    { id: "relevant", title: "Décision isolation Supabase Mio", content: "Base dédiée et séparation physique", updated_at: "2026-12-20T12:00:00Z" },
  ];
  assert.equal(rankMioRecords(records, "isolation Supabase dédiée", { title: 5, content: 2 }, 10, 2)[0].id, "relevant");
});

test("keeps a bounded recent fallback when no record matches", () => {
  const records = Array.from({ length: 8 }, (_, index) => ({
    id: String(index), title: "Sujet différent", updated_at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
  }));
  const ranked = rankMioRecords(records, "robotique lunaire", { title: 4 }, 5, 2);
  assert.equal(ranked.length, 2);
  assert.deepEqual(ranked.map(row => row.id), ["7", "6"]);
});

test("returns no records for an empty collection", () => {
  assert.deepEqual(rankMioRecords([], "mémoire", { title: 4 }), []);
});

test("does not match a query token inside an unrelated word", () => {
  const records = [
    { id: "substring", title: "Partage des mémoires", updated_at: "2026-12-31T12:00:00Z" },
    { id: "exact", title: "Art et mémoire", updated_at: "2026-12-20T12:00:00Z" },
  ];
  assert.equal(rankMioRecords(records, "art", { title: 4 }, 10, 0)[0].id, "exact");
});
