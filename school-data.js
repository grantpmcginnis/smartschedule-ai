/*
 * Compatibility loader.
 * The school file is schools/oga.js. This file loads it so the page and
 * the older require("./school-data.js") path keep working.
 */
(function (root, factory) {
  "use strict";
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && api) root.SCHOOL_CATALOG = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";
  if (typeof module === "object" && module.exports && typeof require === "function") {
    return require("./schools/oga.js");
  }
  if (root && root.SCHOOL_CATALOG && root.SCHOOL_CATALOG.coreSubjects) return root.SCHOOL_CATALOG;
  throw new Error("schools/oga.js must load before school-data.js.");
});
