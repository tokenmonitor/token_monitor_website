/* Pure leaderboard model math: display names, families, and totals by model,
 * provider and member. Works in the browser (window.TokenMonModels) and in
 * node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonModels = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Every provider that reports token counts, in display order.
  var PROVIDERS = [["claude", "Claude Code"], ["cursor", "Grok Build"], ["opencode", "OpenCode"], ["openrouter", "OpenRouter"]];
  var FAMILIES = [["opus", "Opus"], ["sonnet", "Sonnet"], ["other", "Other"]];

  // "claude-sonnet-5-5" reads as "Sonnet 5.5". Other IDs stay as reported.
  function name(model) {
    var m = /^claude-(opus|sonnet|haiku|fable)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(model);
    if (!m) return model === "other" ? "Other" : model;
    return m[1][0].toUpperCase() + m[1].slice(1) + " " + m[2] + (m[3] ? "." + m[3] : "");
  }

  // The colour family of a model ID: "opus", "sonnet", "haiku", "fable" or "other".
  function family(model) {
    var m = /(?:^|[-/])(opus|sonnet|haiku|fable)(?:$|[-.])/.exec(model);
    return m ? m[1] : "other";
  }

  function largest(map) {
    return Object.keys(map).map(function (k) { return { key: k, tokens: map[k] }; })
      .sort(function (a, b) { return b.tokens - a.tokens || (a.key < b.key ? -1 : 1); });
  }

  // Tokens per model across providers, largest first.
  function byModel(rows) {
    var sum = {};
    rows.forEach(function (r) { sum[r.model] = (sum[r.model] || 0) + Number(r.tokens); });
    return largest(sum);
  }

  // Every provider with its total and its models, largest model first.
  function byProvider(rows) {
    return PROVIDERS.map(function (p) {
      var own = byModel(rows.filter(function (r) { return r.provider === p[0]; }));
      return { id: p[0], title: p[1], models: own, tokens: own.reduce(function (n, m) { return n + m.tokens; }, 0) };
    });
  }

  // One entry per member, in the order the rows list them, with the share of
  // their tokens in each of the Opus, Sonnet and Other families.
  function members(rows) {
    var order = [], seen = {};
    rows.forEach(function (r) {
      var m = seen[r.id];
      if (!m) {
        m = seen[r.id] = { id: r.id, nickname: r.nickname, total: 0, parts: { opus: 0, sonnet: 0, other: 0 } };
        order.push(m);
      }
      var f = family(r.model);
      m.parts[f === "opus" || f === "sonnet" ? f : "other"] += Number(r.tokens);
      m.total += Number(r.tokens);
    });
    return order.map(function (m) {
      return {
        id: m.id,
        nickname: m.nickname,
        shares: FAMILIES.map(function (f) { return { family: f[0], title: f[1], share: m.total ? m.parts[f[0]] / m.total : 0 }; })
          .filter(function (s) { return s.share > 0; })
      };
    });
  }

  return { PROVIDERS: PROVIDERS, FAMILIES: FAMILIES, name: name, family: family, byModel: byModel, byProvider: byProvider, members: members };
});
