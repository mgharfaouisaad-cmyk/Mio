import test from "node:test";
import assert from "node:assert/strict";
import { nextMioUpdatedAt } from "../src/lib/mio/sync-version.mjs";

test("next version is strictly newer even when local clock has not advanced", () => {
  const previous = "2026-12-31T12:00:00.000Z";
  assert.equal(nextMioUpdatedAt(previous, Date.parse(previous)), "2026-12-31T12:00:00.001Z");
});

test("next version uses the later of wall clock and previous version", () => {
  const previous = "2026-12-31T12:00:00.000Z";
  assert.equal(nextMioUpdatedAt(previous, Date.parse(previous) + 5000), "2026-12-31T12:00:05.000Z");
});

test("missing or invalid previous version falls back to supplied clock", () => {
  const now = Date.parse("2026-12-31T12:00:00.000Z");
  assert.equal(nextMioUpdatedAt(null, now), "2026-12-31T12:00:00.000Z");
  assert.equal(nextMioUpdatedAt("not-a-date", now), "2026-12-31T12:00:00.000Z");
});

import { mioProjectFingerprint, mioEntryFingerprint } from "../src/lib/mio/sync-version.mjs";
import { reconcileMioConversationHistory } from "../src/lib/mio/conversation-history.mjs";
import { isMioConversationReplayAllowed } from "../src/lib/mio/scope-guards.mjs";
import { appendLegacyWorkspaceSnapshot, parseLegacyWorkspaceArchive, claimLegacyWorkspaceSnapshot } from "../src/lib/mio/local-workspace.mjs";

test("project fingerprints are stable and ignore unrelated fields", () => {
  const first = mioProjectFingerprint({ name: "Mio", description: "Core", status: "active", updated_at: "v1" });
  const same = mioProjectFingerprint({ name: "Mio", description: "Core", status: "active", updated_at: "v2" });
  const changed = mioProjectFingerprint({ name: "Mio 2", description: "Core", status: "active" });
  assert.equal(first, same);
  assert.notEqual(first, changed);
});

test("entry fingerprints detect meaningful changes and normalize defaults", () => {
  const first = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "C", status: "open", metadata: {} });
  const same = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "C", status: "open", priority: 3, metadata: { confidence: "unverified", source: "", verification: "to_check", decisionStatus: null } });
  const changed = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "Changed", status: "open", metadata: {} });
  assert.equal(first, same);
  assert.notEqual(first, changed);
});


test("conversation history restores chronological order and reconciles durable replies", () => {
  const newestFirst = [
    { id: "user-3", role: "user", content: "sans réponse", metadata: { delivery_status: "pending" } },
    { id: "assistant-2", role: "assistant", content: "réponse 2", metadata: { in_reply_to_message_id: "user-2" } },
    { id: "user-2", role: "user", content: "question 2", metadata: { request_id: "r2", delivery_status: "pending", custom: "keep" } },
    { id: "assistant-1", role: "assistant", content: "réponse 1", metadata: { in_reply_to_message_id: "user-1" } },
    { id: "user-1", role: "user", content: "question 1", metadata: { request_id: "r1", delivery_status: "completed" } },
  ];
  const result = reconcileMioConversationHistory(newestFirst);
  assert.deepEqual(result.map(message => message.id), [
    "user-1", "assistant-1", "user-2", "assistant-2", "user-3",
  ]);
  assert.equal(result.find(message => message.id === "user-2").metadata.delivery_status, "completed");
  assert.equal(result.find(message => message.id === "user-2").metadata.custom, "keep");
  assert.equal(result.find(message => message.id === "user-1").metadata.delivery_status, "completed");
  assert.equal(result.find(message => message.id === "user-3").metadata.delivery_status, "pending");
  assert.equal(newestFirst[2].metadata.delivery_status, "pending", "input must not be mutated");
});

test("conversation history ignores malformed assistant metadata", () => {
  const result = reconcileMioConversationHistory([
    { id: "a", role: "assistant", metadata: ["not", "an", "object"] },
    { id: "u", role: "user", metadata: { delivery_status: "pending" } },
  ]);
  assert.equal(result[0].id, "u");
  assert.equal(result[0].metadata.delivery_status, "pending");
});


test("conversation history marks stale awaiting turns as interrupted without mutating storage data", () => {
  const now = Date.parse("2027-01-02T12:10:00.000Z");
  const oldTurn = {
    id: "user-stale", role: "user", content: "requête interrompue",
    created_at: "2027-01-02T12:07:00.000Z",
    metadata: { request_id: "req-stale", delivery_status: "awaiting_assistant", keep: true },
  };
  const result = reconcileMioConversationHistory([oldTurn], now);
  assert.equal(result[0].metadata.delivery_status, "failed");
  assert.match(result[0].metadata.failure_reason, /Traitement interrompu/);
  assert.equal(result[0].metadata.keep, true);
  assert.equal(oldTurn.metadata.delivery_status, "awaiting_assistant");
});

test("conversation history leaves recent awaiting turns pending", () => {
  const now = Date.parse("2027-01-02T12:10:00.000Z");
  const result = reconcileMioConversationHistory([{
    id: "user-recent", role: "user", created_at: "2027-01-02T12:09:30.000Z",
    metadata: { delivery_status: "awaiting_assistant" },
  }], now);
  assert.equal(result[0].metadata.delivery_status, "awaiting_assistant");
});

test("conversation history never marks a durable assistant reply as interrupted", () => {
  const now = Date.parse("2027-01-02T12:10:00.000Z");
  const result = reconcileMioConversationHistory([
    { id: "assistant-old", role: "assistant", metadata: { in_reply_to_message_id: "user-old" } },
    { id: "user-old", role: "user", created_at: "2027-01-02T12:01:00.000Z", metadata: { delivery_status: "awaiting_assistant" } },
  ], now);
  assert.equal(result.find(message => message.id === "user-old").metadata.delivery_status, "completed");
});


test("conversation replay is restricted to the same owner-resolved thread and project", () => {
  assert.equal(isMioConversationReplayAllowed("c1", "p1", "c1", "p1"), true);
  assert.equal(isMioConversationReplayAllowed("c1", "p1", "c1", "p2"), false);
  assert.equal(isMioConversationReplayAllowed("c1", "p1", "c2", "p1"), false);
  assert.equal(isMioConversationReplayAllowed("c1", null, "c1", null), true);
  assert.equal(isMioConversationReplayAllowed("c1", null, "c1", "p1"), false);
});


test("legacy workspace recovery archives successive anonymous drafts without duplicates", () => {
  const workspace = suffix => JSON.stringify({
    projects: [{ id: "p-" + suffix, name: "Projet " + suffix, description: "", createdAt: "2027-01-02T00:00:00.000Z" }],
    entries: [{ id: "e-" + suffix, projectId: "p-" + suffix, kind: "note", title: "Note", body: "Contenu", done: false, createdAt: "2027-01-02T00:00:00.000Z" }],
  });
  const first = workspace("1");
  const second = workspace("2");
  let archive = appendLegacyWorkspaceSnapshot(null, first, "2027-01-02T01:00:00.000Z");
  archive = appendLegacyWorkspaceSnapshot(archive, second, "2027-01-02T02:00:00.000Z");
  assert.equal(parseLegacyWorkspaceArchive(archive, "owner-a").length, 2);
  assert.equal(appendLegacyWorkspaceSnapshot(archive, second, "2027-01-02T03:00:00.000Z"), null, "identical snapshots must not be duplicated");
});

test("legacy workspace recovery requires explicit per-account claim and hides claimed archives", () => {
  const raw = JSON.stringify({
    projects: [{ id: "p", name: "Projet", description: "", createdAt: "2027-01-02T00:00:00.000Z" }],
    entries: [{ id: "e", projectId: "p", kind: "note", title: "Note", body: "Contenu", done: false, createdAt: "2027-01-02T00:00:00.000Z" }],
  });
  const archive = appendLegacyWorkspaceSnapshot(null, raw, "2027-01-02T01:00:00.000Z");
  const snapshot = parseLegacyWorkspaceArchive(archive, "owner-a")[0];
  assert.equal(snapshot.projects.length, 1);
  assert.equal(snapshot.entries.length, 1);
  const claimed = claimLegacyWorkspaceSnapshot(archive, snapshot.workspaceRaw, "owner-a", "2027-01-02T02:00:00.000Z");
  assert.equal(parseLegacyWorkspaceArchive(claimed, "owner-a").length, 0);
  assert.equal(parseLegacyWorkspaceArchive(claimed, "owner-b").length, 0);
  assert.equal(claimLegacyWorkspaceSnapshot(claimed, snapshot.workspaceRaw, "owner-b", "2027-01-02T03:00:00.000Z"), null);
});

test("legacy workspace recovery accepts the original quarantine format", () => {
  const raw = JSON.stringify({
    projects: [{ id: "p", name: "Projet", description: "", createdAt: "2027-01-02T00:00:00.000Z" }],
    entries: [],
  });
  const snapshots = parseLegacyWorkspaceArchive(raw, "owner-a");
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].capturedAt, "legacy");
});
