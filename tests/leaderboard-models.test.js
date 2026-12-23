const test = require("node:test");
const assert = require("node:assert/strict");
const m = require("../leaderboard-models.js");

test("Claude model IDs read as short names", () => {
  assert.equal(m.name("claude-sonnet-5-5"), "Sonnet 5.5");
  assert.equal(m.name("claude-opus-5"), "Opus 5");
  assert.equal(m.name("claude-haiku-4-5-20251001"), "Haiku 4.5");
  assert.equal(m.name("composer"), "composer");
  assert.equal(m.name("other"), "Other");
  assert.equal(m.family("anthropic/claude-opus-5.5"), "opus");
  assert.equal(m.family("octopus-1"), "other");
});

test("models are summed across providers and listed largest first", () => {
  const rows = [
    { provider: "claude", model: "claude-opus-5-5", tokens: "5" },
    { provider: "cursor", model: "claude-opus-5-5", tokens: "1" },
    { provider: "cursor", model: "composer", tokens: "9" },
  ];
  assert.deepEqual(m.byModel(rows), [{ key: "composer", tokens: 9 }, { key: "claude-opus-5-5", tokens: 6 }]);
  const providers = m.byProvider(rows);
  assert.deepEqual(providers.map(p => [p.id, p.tokens]), [["claude", 5], ["cursor", 10], ["opencode", 0], ["openrouter", 0]]);
  assert.equal(providers[1].models[0].key, "composer");
});

test("a member's mix keeps the server order and adds up to one", () => {
  const rows = [
    { id: "b", nickname: "moss", model: "claude-sonnet-5-5", tokens: "3" },
    { id: "b", nickname: "moss", model: "claude-haiku-5-5", tokens: "1" },
    { id: "a", nickname: "", model: "claude-opus-5-5", tokens: "2" },
  ];
  const members = m.members(rows);
  assert.deepEqual(members.map(x => x.id), ["b", "a"]);
  assert.deepEqual(members[0].shares.map(s => [s.family, s.share]), [["sonnet", 0.75], ["other", 0.25]]);
  assert.deepEqual(members[1].shares.map(s => [s.family, s.share]), [["opus", 1]]);
});
