/*
 * Optional draft helper.
 * ---------------------------------
 * draftSchedule(schoolData, requests) returns proposed placements.
 * The rule list in scheduler.js checks every proposal. A proposal that
 * breaks a rule is rejected, and the rule list fills that schedule instead.
 *
 * This file is a stub. It is off unless a test turns a mock on.
 * It does not use the network, and it has no API key.
 * A real helper would have to run on a server the school controls.
 * It must never receive real student names or records.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DraftProvider = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function draftSchedule() {
    return { proposals: [] };
  }

  // Off unless a caller passes a provider with enabled: true.
  var off = {
    id: "off",
    enabled: false,
    draftSchedule: draftSchedule
  };

  // Deterministic stub for tests. proposalsByName maps a student name to
  // { periodNumber: "Course id" }. The same input always returns the same list.
  function mockProvider(proposalsByName) {
    var source = proposalsByName || {};
    return {
      id: "mock",
      enabled: true,
      draftSchedule: function () {
        var proposals = [];
        Object.keys(source).forEach(function (name) {
          proposals.push({ name: name, placements: source[name] });
        });
        return { proposals: proposals };
      }
    };
  }

  return {
    id: "off",
    enabled: false,
    draftSchedule: draftSchedule,
    off: off,
    mockProvider: mockProvider
  };
});
