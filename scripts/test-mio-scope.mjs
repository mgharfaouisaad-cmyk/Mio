import test from "node:test";
import assert from "node:assert/strict";
import { isMioDossierLinkAllowed, isMioSourceLinkAllowed } from "../src/lib/mio/scope-guards.mjs";

test("dossier links require an explicitly selected matching project", () => {
  assert.equal(isMioDossierLinkAllowed("project-a", "project-a"), true);
  assert.equal(isMioDossierLinkAllowed("project-b", "project-a"), false);
  assert.equal(isMioDossierLinkAllowed(null, "project-a"), false);
  assert.equal(isMioDossierLinkAllowed("project-a", null), false);
  assert.equal(isMioDossierLinkAllowed("project-a", ""), false);
});

test("unscoped records can only link unscoped sources", () => {
  assert.equal(isMioSourceLinkAllowed(null, null), true);
  assert.equal(isMioSourceLinkAllowed("project-a", null), false);
  assert.equal(isMioSourceLinkAllowed(undefined, null), true);
});

test("project records may cite their own or account-level sources, never another project's source", () => {
  assert.equal(isMioSourceLinkAllowed("project-a", "project-a"), true);
  assert.equal(isMioSourceLinkAllowed(null, "project-a"), true);
  assert.equal(isMioSourceLinkAllowed("project-b", "project-a"), false);
});

import { isMioConversationReplayAllowed } from "../src/lib/mio/scope-guards.mjs";

test("idempotent conversation replay stays within the requested project and thread", () => {
  assert.equal(isMioConversationReplayAllowed("thread-a", "project-a", "thread-a", "project-a"), true);
  assert.equal(isMioConversationReplayAllowed("thread-a", "project-a", null, "project-a"), true);
  assert.equal(isMioConversationReplayAllowed("thread-a", null, null, null), true);
  assert.equal(isMioConversationReplayAllowed("thread-a", "project-b", null, "project-a"), false);
  assert.equal(isMioConversationReplayAllowed("thread-a", "project-a", "thread-b", "project-a"), false);
  assert.equal(isMioConversationReplayAllowed("thread-a", "project-a", null, null), false);
});
