/*
 * SmartSchedule scheduler
 * -----------------------
 * This is a greedy, rule-based scheduler. It follows the school file it is given.
 * It does not train on past runs.
 *
 * The browser page (index.html) and the Node tests both use this file.
 * Nothing here reads or stores real student records. All names are fictional
 * and live only in memory.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (typeof root !== "undefined") {
    root.SmartSchedule = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // School settings live in school-data.js. This file reads them.
  function readSchoolCatalog() {
    var root = typeof globalThis !== "undefined" ? globalThis : this;
    if (typeof require === "function") {
      try { return require("./school-data.js"); } catch (err) { /* browser or missing file */ }
    }
    return root && root.SCHOOL_CATALOG ? root.SCHOOL_CATALOG : null;
  }
  var SCHOOL = readSchoolCatalog();
  if (!SCHOOL || !SCHOOL.placeholderTeachers) {
    throw new Error("schools/oga.js must load before the scheduler.");
  }

  function readValidator() {
    var globalRoot = typeof globalThis !== "undefined" ? globalThis : this;
    if (typeof require === "function") {
      try { return require("./school-validate.js"); } catch (err) { /* browser or missing file */ }
    }
    return globalRoot && globalRoot.SchoolValidate ? globalRoot.SchoolValidate : null;
  }

  var schoolValidator = readValidator();
  if (!schoolValidator || typeof schoolValidator.validateSchool !== "function") {
    throw new Error("school-validate.js must load before the scheduler.");
  }
  var loadedSchoolCheck = schoolValidator.validateSchool(SCHOOL);
  if (!loadedSchoolCheck.ok) {
    throw new Error("School file is not usable.\n" + loadedSchoolCheck.errors.join("\n"));
  }

  function schoolGrades() {
    return SCHOOL.grades.slice();
  }

  function schoolSubjects() {
    return SCHOOL.coreSubjects.map(function (subject) { return subject.id; });
  }

  function subjectSpec(subjectId) {
    var list = SCHOOL.coreSubjects || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === subjectId) return list[i];
    }
    return null;
  }

  function sectionsPerPeriodFor(grade, subjectId) {
    var spec = subjectSpec(subjectId);
    if (!spec) return 2;
    var byGrade = spec.sectionsPerPeriodByGrade;
    if (byGrade && byGrade[grade] != null) return Number(byGrade[grade]);
    return Number(spec.sectionsPerPeriod) || 2;
  }

  function maxRankedPicks() {
    var rules = SCHOOL.electiveAssignment;
    var count = rules && Number(rules.maxRankedPicks);
    return count || 5;
  }

  function fillerRules() {
    var fillers = SCHOOL.electiveAssignment && SCHOOL.electiveAssignment.fillers;
    return fillers || { maxLevel: 1, allowCompetition: false };
  }

  function giftedCourseIds(school) {
    var list = [];
    var courses = (school || SCHOOL).courses || [];
    for (var i = 0; i < courses.length; i++) {
      if (courses[i].gifted) list.push(courses[i].id);
    }
    return list;
  }

  function placeholderTeacher(courseId) {
    var courses = SCHOOL.courses || [];
    for (var i = 0; i < courses.length; i++) {
      if (courses[i].id === courseId) return courses[i].placeholderTeacher || courses[i].sampleTeacher;
    }
    return "Teacher Missing";
  }

  // Academic competition courses are application-only. A student can be placed
  // in one when they request it and a seat is open. They are never used as a
  // backup filler. The lists live on the school file, in this order.
  var academicCompetitionCourses = SCHOOL.academicCompetitionCourses.slice();
  var electiveCourses = SCHOOL.electiveCourses.slice();

  var allRequestCourses = academicCompetitionCourses.concat(electiveCourses);

  // Class sizes and the day come from the school file.
  var SCHEDULE_DEFAULTS = {
    periods: SCHOOL.periods.slice(),
    grades: schoolGrades(),
    coreSectionSize: SCHOOL.caps.core,
    peSectionSize: SCHOOL.caps.pe
  };

  var SCHOOL_RULES_DEFAULTS = {
    schoolName: SCHOOL.schoolRules.schoolName,
    academicYear: SCHOOL.schoolRules.academicYear,
    periodCount: SCHOOL.schoolRules.periodCount,
    lunchAfterPeriodByGrade: {
      6: SCHOOL.schoolRules.lunchAfterPeriodByGrade[6],
      7: SCHOOL.schoolRules.lunchAfterPeriodByGrade[7],
      8: SCHOOL.schoolRules.lunchAfterPeriodByGrade[8]
    }
  };

  var configuredSchoolRules = null;

  function getSchoolRules() {
    var rules = configuredSchoolRules || SCHOOL_RULES_DEFAULTS;
    return {
      schoolName: rules.schoolName,
      academicYear: rules.academicYear,
      periodCount: rules.periodCount,
      lunchAfterPeriodByGrade: Object.assign({}, rules.lunchAfterPeriodByGrade)
    };
  }

  function getPeriodCount() {
    return getSchoolRules().periodCount;
  }

  function getActivePeriods() {
    var periods = [];
    for (var period = 1; period <= getPeriodCount(); period++) periods.push(period);
    return periods;
  }

  function normalizeSchoolRules(input) {
    var current = getSchoolRules();
    var schoolName = String(input && input.schoolName != null ? input.schoolName : current.schoolName).trim();
    var academicYear = String(input && input.academicYear != null ? input.academicYear : current.academicYear).trim();
    var periodCount = Number(input && input.periodCount != null ? input.periodCount : current.periodCount);
    var lunch = input && input.lunchAfterPeriodByGrade;
    if (!schoolName || schoolName.length > 100 || academicYear.length > 24) {
      return { ok: false, error: "Enter a school name up to 100 characters and an academic year up to 24 characters." };
    }
    if (!Number.isInteger(periodCount) || periodCount < 6 || periodCount > 8) {
      return { ok: false, error: "Choose a school day with 6, 7, or 8 periods." };
    }
    if (!lunch || typeof lunch !== "object" || Array.isArray(lunch)) {
      return { ok: false, error: "Set a lunch period for grades 6, 7, and 8." };
    }
    var normalized = {};
    for (var i = 0; i < SCHEDULE_DEFAULTS.grades.length; i++) {
      var grade = SCHEDULE_DEFAULTS.grades[i];
      var period = Number(lunch[grade]);
      if (!Number.isInteger(period) || period < 1 || period >= periodCount) {
        return { ok: false, error: "Lunch must follow a period before the end of the selected school day." };
      }
      normalized[grade] = period;
    }
    return {
      ok: true,
      schoolRules: {
        schoolName: schoolName,
        academicYear: academicYear,
        periodCount: periodCount,
        lunchAfterPeriodByGrade: normalized
      }
    };
  }

  function setSchoolRules(input) {
    var outcome = normalizeSchoolRules(input);
    if (!outcome.ok) return outcome;
    configuredSchoolRules = outcome.schoolRules;
    return { ok: true, schoolRules: getSchoolRules() };
  }

  // Additional core sections are staffed internally and are not school-bank
  // fields. The bank editor exposes only each class's primary teacher.
  function namesFromCatalog(which) {
    var core = SCHOOL.placeholderTeachers.core;
    var names = {};
    var grades = schoolGrades();
    var subjects = schoolSubjects();
    for (var g = 0; g < grades.length; g++) {
      var grade = grades[g];
      names[grade] = {};
      for (var s = 0; s < subjects.length; s++) {
        names[grade][subjects[s]] = core[grade][subjects[s]][which];
      }
    }
    return names;
  }

  var ASSISTANT_TEACHERS = namesFromCatalog("assistant");

  function defaultTeacherNames() {
    return namesFromCatalog("primary");
  }

  function defaultCoreClassBank() {
    var teachers = defaultTeacherNames();
    var classes = [];
    var grades = schoolGrades();
    var subjects = schoolSubjects();
    for (var g = 0; g < grades.length; g++) {
      var grade = grades[g];
      for (var s = 0; s < subjects.length; s++) {
        var subject = subjects[s];
        var spec = subjectSpec(subject);
        classes.push({
          id: "core-" + grade + "-" + subject.toLowerCase(),
          name: grade + " " + subject,
          grade: grade,
          subject: subject,
          family: subject,
          primaryTeacher: teachers[grade][subject],
          periods: getActivePeriods(),
          capacity: spec ? spec.capacity : (subject === "PE" ? SCHEDULE_DEFAULTS.peSectionSize : SCHEDULE_DEFAULTS.coreSectionSize),
          required: spec ? spec.required !== false : true,
          waivable: spec ? !!spec.waivable : subject === "PE"
        });
      }
    }
    return classes;
  }

  function normalizePeriods(input) {
    if (!Array.isArray(input)) return [];
    return input.map(Number).filter(function (period, index, all) {
      return Number.isInteger(period) && period >= 1 && period <= 8 && all.indexOf(period) === index;
    }).sort(function (a, b) { return a - b; });
  }

  function normalizeGrades(input) {
    if (input == null) return schoolGrades();
    if (!Array.isArray(input)) return null;
    var grades = input.map(Number);
    var allowedGrades = schoolGrades();
    if (grades.some(function (grade) { return allowedGrades.indexOf(grade) === -1; })) return null;
    return grades.filter(function (grade, index) { return grades.indexOf(grade) === index; }).sort();
  }

  function getCoreClassBank() {
    var classes = configuredCoreClassBank || defaultCoreClassBank();
    return classes.map(function (item) {
      return Object.assign({}, item, { periods: item.periods.slice() });
    });
  }

  function normalizeCoreClassBank(input, otherCourses) {
    if (!Array.isArray(input)) return { ok: false, error: "Core bank must be a class list." };
    var defaults = defaultCoreClassBank();
    if (input.length !== defaults.length) return { ok: false, error: "Core bank must keep all 15 grade-level required classes." };
    var seen = {};
    var seenSlots = {};
    var normalized = [];
    for (var i = 0; i < input.length; i++) {
      var item = input[i] || {};
      var original = defaults.find(function (candidate) { return candidate.id === item.id; });
      var name = String(item.name || "").trim();
      var grade = Number(item.grade);
      var subject = String(item.subject || "");
      var primaryTeacher = String(item.primaryTeacher || "").trim();
      var periods = normalizePeriods(item.periods);
      var capacity = Number(item.capacity);
      var key = name.toLowerCase();
      var active = true;
      var slot = grade + "-" + subject;
      var family = String(item.family || subject).trim();
      if (!original || !name || seen[key] || schoolGrades().indexOf(grade) === -1 ||
        schoolSubjects().indexOf(subject) === -1 || seenSlots[slot] ||
        (active && !primaryTeacher) || (active && !periods.length) ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 1000 || !family) {
        return { ok: false, error: "Each core class needs a unique name, a unique grade/subject, a teacher, valid periods, a family, and 1–1,000 seats." };
      }
      seen[key] = true;
      seenSlots[slot] = true;
      normalized.push({
        id: original.id,
        name: name,
        grade: grade,
        subject: subject,
        family: family,
        primaryTeacher: primaryTeacher,
        periods: periods,
        capacity: capacity,
        required: !!item.required,
        waivable: !!item.waivable,
        active: active,
        requestable: !item.required,
        backupEligible: !!item.backupEligible
      });
    }
    var otherNames = {};
    var otherBankCourses = Array.isArray(otherCourses)
      ? otherCourses
      : getElectiveClassBank().concat(configuredCustomCourses);
    otherBankCourses.forEach(function (course) {
      if (course && course.name) otherNames[String(course.name).trim().toLowerCase()] = true;
    });
    if (normalized.some(function (course) { return otherNames[course.name.toLowerCase()]; })) {
      return { ok: false, error: "Core class names must be unique across both banks." };
    }
    return { ok: true, classes: normalized };
  }

  function setCoreClassBank(input) {
    var outcome = normalizeCoreClassBank(input);
    if (!outcome.ok) return outcome;
    configuredCoreClassBank = outcome.classes;
    return { ok: true, classes: getCoreClassBank() };
  }

  function setClassBanks(input) {
    var source = input || {};
    var schoolRulesOutcome = Object.prototype.hasOwnProperty.call(source, "schoolRules")
      ? normalizeSchoolRules(source.schoolRules)
      : { ok: true, schoolRules: getSchoolRules() };
    if (!schoolRulesOutcome.ok) return schoolRulesOutcome;
    var electiveInput = source.electiveClasses || getElectiveClassBank();
    var customInput = Array.isArray(source.customCourses) ? source.customCourses : configuredCustomCourses;
    var core = normalizeCoreClassBank(
      source.coreClasses || getCoreClassBank(),
      electiveInput.concat(customInput)
    );
    if (!core.ok) return core;
    var electives = normalizeElectiveClassBank(electiveInput, core.classes);
    if (!electives.ok) return electives;
    var names = {};
    core.classes.forEach(function (course) { names[course.name.toLowerCase()] = true; });
    if (electives.classes.some(function (course) { return names[course.name.toLowerCase()]; })) {
      return { ok: false, error: "Class names must be unique across the core and elective banks." };
    }
    configuredCoreClassBank = core.classes;
    configuredElectiveClassBank = electives.classes;
    configuredSchoolRules = schoolRulesOutcome.schoolRules;
    return {
      ok: true,
      coreClasses: getCoreClassBank(),
      electiveClasses: getElectiveClassBank(),
      schoolRules: getSchoolRules()
    };
  }

  var competitionSet = objectSet(academicCompetitionCourses);
  var electiveSet = objectSet(electiveCourses);
  var requestSet = objectSet(allRequestCourses);
  var configuredCustomCourses = [];
  var configuredCoreClassBank = null;
  var configuredElectiveClassBank = null;

  function objectSet(list) {
    var set = {};
    for (var i = 0; i < list.length; i++) set[list[i]] = true;
    return set;
  }

  function normalizeCustomCourses(input) {
    if (!Array.isArray(input)) return [];
    var seen = {};
    var occupied = {};
    getCoreClassBank().forEach(function (course) { occupied[course.name.toLowerCase()] = true; });
    getElectiveClassBank().forEach(function (course) { occupied[course.name.toLowerCase()] = true; });
    return input.map(function (item) {
      var name = String(item && item.name || "").trim();
      var teacher = String(item && item.teacher || "").trim();
      var periods = normalizePeriods(item && item.periods);
      var grades = normalizeGrades(item && item.grades);
      var capacity = Number(item && item.capacity);
      if (!capacity) capacity = 24;
      var family = String(item && item.family || inferSubjectFamily(name)).trim();
      var level = item && item.level != null ? Number(item.level) : inferCourseLevel(name);
      var key = name.toLowerCase();
      if (!name || !teacher || !grades || !periods.length || !grades.length || !Number.isInteger(capacity) || capacity < 1 ||
        capacity > 1000 || !family || !Number.isInteger(level) || level < 0 || level > 3 ||
        seen[key] || occupied[key]) {
        return null;
      }
      seen[key] = true;
      return {
        id: String(item && item.id || "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
        name: name,
        teacher: teacher,
        periods: periods,
        grades: grades,
        capacity: capacity,
        category: item && item.category === "Academic competition" ? "Academic competition" : "Elective",
        family: family,
        level: level,
        active: true,
        requestable: true,
        backupEligible: !!(item && item.backupEligible),
        custom: true
      };
    }).filter(Boolean);
  }

  function setCustomCourses(input) {
    configuredCustomCourses = normalizeCustomCourses(input);
    return getCustomCourses();
  }

  function getCustomCourses() {
    return configuredCustomCourses.map(function (course) {
      return {
        name: course.name,
        teacher: course.teacher,
        periods: course.periods.slice(),
        grades: course.grades.slice(),
        capacity: course.capacity,
        id: course.id,
        category: course.category,
        family: course.family,
        level: course.level,
        active: course.active,
        requestable: course.requestable,
        backupEligible: course.backupEligible,
        custom: true
      };
    });
  }

  function getRequestCourses() {
    var coreRequests = getCoreClassBank().filter(function (course) {
      return course.active && course.requestable && !course.required;
    }).map(function (course) { return course.name; });
    return coreRequests.concat(getElectiveClassBank().filter(function (course) {
      return course.active && course.requestable;
    }).map(function (course) { return course.name; })).concat(
      configuredCustomCourses.filter(function (course) {
        return course.active && course.requestable;
      }).map(function (course) { return course.name; })
    );
  }

  function courseEligibleForGrade(item, grade) {
    if (grade == null || grade === "") return true;
    if (item.grade != null) return Number(item.grade) === Number(grade);
    return !Array.isArray(item.grades) || item.grades.map(Number).indexOf(Number(grade)) !== -1;
  }

  function isConfiguredRequest(course, config, grade) {
    var core = config && Array.isArray(config.coreClasses) ? config.coreClasses : getCoreClassBank();
    var builtIns = config && Array.isArray(config.electiveClasses) ? config.electiveClasses : getElectiveClassBank();
    var custom = config && Array.isArray(config.customCourses) ? config.customCourses : configuredCustomCourses;
    return core.some(function (item) {
      return item.name === course && item.active !== false && item.requestable && !item.required && courseEligibleForGrade(item, grade);
    }) || builtIns.some(function (item) {
      return item.name === course && item.active && item.requestable && courseEligibleForGrade(item, grade);
    }) || custom.some(function (item) {
      return item.name === course && item.active && item.requestable !== false && courseEligibleForGrade(item, grade);
    });
  }

  function isRequestAvailableForGrade(course, grade) {
    return isConfiguredRequest(course, null, grade);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeKey(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/m\/j/g, "mj")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function compareText(a, b) {
    var left = String(a);
    var right = String(b);
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }

  function inferSubjectFamily(course) {
    var name = String(course || "");
    if (name.indexOf("Science Olympiad") !== -1) return "Science Olympiad";
    if (name.indexOf("Math") !== -1) return "Math";
    if (name.indexOf("ELA") !== -1) return "ELA";
    if (name.indexOf("History") !== -1) return "History";
    if (name.indexOf("Science") !== -1) return "Science";
    if (/(^| )PE($| )/.test(name)) return "PE";
    return name.replace(/ [123]$/, "");
  }

  function inferCourseLevel(course) {
    var match = String(course || "").match(/ ([123])$/);
    return match ? Number(match[1]) : 0;
  }

  function findConfiguredClass(course) {
    var key = String(course || "");
    var core = configuredCoreClassBank || [];
    var electives = configuredElectiveClassBank || [];
    for (var i = 0; i < core.length; i++) if (core[i].name === key) return core[i];
    for (var e = 0; e < electives.length; e++) if (electives[e].name === key) return electives[e];
    for (var c = 0; c < configuredCustomCourses.length; c++) {
      if (configuredCustomCourses[c].name === key) return configuredCustomCourses[c];
    }
    return null;
  }

  function subjectFamily(course) {
    var configured = findConfiguredClass(course);
    return configured && configured.family ? configured.family : inferSubjectFamily(course);
  }

  function courseLevel(course) {
    var configured = findConfiguredClass(course);
    return configured && configured.level != null ? Number(configured.level) : inferCourseLevel(course);
  }

  function isCompetitionCourse(course) {
    var configured = findConfiguredClass(course);
    return configured ? configured.category === "Academic competition" : !!competitionSet[course];
  }

  // Backups may be level 1, or a course that has no level number.
  // Level 2, level 3, and application-only competitions are not backups.
  function isBackupEligible(course) {
    var configured = findConfiguredClass(course);
    if (!configured && !electiveSet[course]) return false;
    var rules = fillerRules();
    if (isCompetitionCourse(course) && !rules.allowCompetition) return false;
    var level = courseLevel(course);
    var maxLevel = rules.maxLevel != null ? Number(rules.maxLevel) : 1;
    if (level > maxLevel) return false;
    return configured ? !!configured.backupEligible : electiveSet[course];
  }

  function backupCourseList(grade, config) {
    if (config && config.schoolRun) {
      var runList = [];
      (config.electiveClasses || []).forEach(function (course) {
        if (course.active !== false && course.requestable !== false && course.backupEligible &&
          courseEligibleForGrade(course, grade)) {
          runList.push(course.name);
        }
      });
      runList.sort(compareText);
      return runList;
    }
    var list = getElectiveClassBank().filter(function (course) {
      return course.active && course.requestable && courseEligibleForGrade(course, grade) && isBackupEligible(course.name);
    }).map(function (course) { return course.name; });
    getCoreClassBank().forEach(function (course) {
      if (course.active && course.requestable && !course.required &&
        courseEligibleForGrade(course, grade) && isBackupEligible(course.name)) {
        list.push(course.name);
      }
    });
    configuredCustomCourses.forEach(function (course) {
      if (course.active && course.requestable && courseEligibleForGrade(course, grade) &&
        isBackupEligible(course.name)) list.push(course.name);
    });
    list.sort(compareText);
    return list;
  }

  function requiredCoursesForGrade(student, config) {
    var bank = config && Array.isArray(config.coreClasses) ? config.coreClasses : getCoreClassBank();
    return bank.filter(function (course) {
      return course.active !== false && Number(course.grade) === Number(student.grade) &&
        course.required !== false && (!course.waivable || !student.peWaiver);
    });
  }

  function requiredFamilies(student, config) {
    return requiredCoursesForGrade(student, config).map(function (course) {
      return course.family || subjectFamily(course.name);
    });
  }

  function gradePriority(grade) {
    if (grade === 8) return 1;
    if (grade === 7) return 2;
    if (grade === 6) return 3;
    return 4;
  }

  function getLunchAfterPeriod(grade) {
    var rules = getSchoolRules().lunchAfterPeriodByGrade;
    return rules[Number(grade)] || 5;
  }

  function createEmptySchedule(count) {
    var total = count || getPeriodCount();
    var schedule = {};
    for (var period = 1; period <= total; period++) schedule[period] = null;
    return schedule;
  }

  function periodSearchOrder(preferred, count) {
    var total = count || getPeriodCount();
    var start = preferred >= 1 && preferred <= total ? preferred : 1;
    var order = [];
    for (var i = 0; i < total; i++) order.push(((start - 1 + i) % total) + 1);
    return order;
  }

  function resolveConfig(config) {
    if (config && config.schoolRun) {
      return {
        periods: config.periods.slice(),
        grades: config.grades.slice(),
        coreSectionSize: config.coreSectionSize,
        peSectionSize: config.peSectionSize,
        coreClasses: config.coreClasses,
        electiveClasses: config.electiveClasses,
        customCourses: [],
        schoolRun: true,
        requireGiftedElective: config.requireGiftedElective === true,
        maxRankedPicks: config.maxRankedPicks,
        giftedCourses: (config.giftedCourses || []).slice()
      };
    }
    var source = config || {};
    var coreOutcome = normalizeCoreClassBank(source.coreClasses || getCoreClassBank());
    if (!coreOutcome.ok) throw new Error(coreOutcome.error);
    var electiveOutcome = normalizeElectiveClassBank(source.electiveClasses || getElectiveClassBank());
    if (!electiveOutcome.ok) throw new Error(electiveOutcome.error);
    return {
      periods: source.periods || getActivePeriods(),
      grades: source.grades || SCHEDULE_DEFAULTS.grades.slice(),
      coreSectionSize: source.coreSectionSize || SCHEDULE_DEFAULTS.coreSectionSize,
      peSectionSize: source.peSectionSize || SCHEDULE_DEFAULTS.peSectionSize,
      coreClasses: coreOutcome.classes,
      electiveClasses: electiveOutcome.classes,
      customCourses: normalizeCustomCourses(source.customCourses || configuredCustomCourses),
      requireGiftedElective: SCHOOL.requireGiftedElective === true,
      maxRankedPicks: maxRankedPicks(),
      giftedCourses: giftedCourseIds(SCHOOL)
    };
  }

  function resolveTeacherNames(input) {
    var defaults = defaultTeacherNames();
    var names = {};
    var grades = schoolGrades();
    var subjects = schoolSubjects();
    for (var g = 0; g < grades.length; g++) {
      var grade = grades[g];
      names[grade] = {};
      for (var s = 0; s < subjects.length; s++) {
        var subject = subjects[s];
        var typed = input && input[grade] && input[grade][subject];
        var trimmed = String(typed == null ? "" : typed).trim();
        names[grade][subject] = trimmed || defaults[grade][subject];
      }
    }
    return names;
  }

  // Elective sections. Periods for one teacher never repeat.
  // Exclusive teachers (one course only) teach that course every period so a
  // backup seat exists no matter which period a student still has open.
  function electiveSectionPlans() {
    var plans = [];
    var source = SCHOOL.electiveSections || [];
    for (var i = 0; i < source.length; i++) {
      var item = source[i];
      var periods = item.everyPeriod ? getActivePeriods() : item.periods;
      var teacher = placeholderTeacher(item.course);
      for (var p = 0; p < periods.length; p++) {
        plans.push({
          course: item.course,
          teacher: teacher,
          period: periods[p],
          seats: item.capacity
        });
      }
    }
    return plans;
  }

  function getElectiveClassBank() {
    if (configuredElectiveClassBank) {
      return configuredElectiveClassBank.map(function (item) {
        return Object.assign({}, item, { periods: item.periods.slice(), grades: item.grades.slice() });
      });
    }
    var byCourse = {};
    var plans = electiveSectionPlans();
    for (var i = 0; i < plans.length; i++) {
      var plan = plans[i];
      if (!byCourse[plan.course]) {
        byCourse[plan.course] = {
          id: "elective-" + Object.keys(byCourse).length,
          name: plan.course,
          teacher: plan.teacher,
          periods: [],
          grades: schoolGrades(),
          capacity: plan.seats,
          category: competitionSet[plan.course] ? "Academic competition" : "Elective",
          family: subjectFamily(plan.course),
          level: courseLevel(plan.course),
          active: true,
          requestable: true,
          backupEligible: isBackupEligible(plan.course),
          custom: false
        };
      }
      if (byCourse[plan.course].periods.indexOf(plan.period) === -1) {
        byCourse[plan.course].periods.push(plan.period);
      }
    }
    return Object.keys(byCourse).map(function (course) {
      byCourse[course].periods.sort(function (a, b) { return a - b; });
      return byCourse[course];
    });
  }

  function normalizeElectiveClassBank(input, coreCourses) {
    if (!Array.isArray(input)) return { ok: false, error: "Elective bank must be a class list." };
    var defaults = getElectiveClassBank();
    if (input.length !== defaults.length) return { ok: false, error: "Edit existing offerings here; add or remove classes with the bank controls." };
    var normalized = [];
    var coreNames = {};
    (Array.isArray(coreCourses) ? coreCourses : getCoreClassBank()).forEach(function (course) {
      coreNames[course.name.toLowerCase()] = true;
    });
    var seenIds = {};
    var seenNames = {};
    for (var i = 0; i < input.length; i++) {
      var item = input[i] || {};
      var original = defaults.find(function (candidate) { return candidate.id === item.id; });
      var name = String(item.name || "").trim();
      var teacher = String(item.teacher || "").trim();
      var periods = normalizePeriods(item.periods);
      var grades = normalizeGrades(item.grades);
      var capacity = Number(item.capacity);
      var category = item.category === "Academic competition" ? "Academic competition" : "Elective";
      var family = String(item.family || "").trim();
      var level = Number(item.level);
      var active = true;
      if (!original || seenIds[item.id] || !name || seenNames[name.toLowerCase()] || coreNames[name.toLowerCase()] ||
        !grades || !teacher || !periods.length || !grades.length ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 1000 ||
        !family || !Number.isInteger(level) || level < 0 || level > 3) {
        return { ok: false, error: "Each elective needs a unique name, teacher, valid periods, family, level, and 1–1,000 seats." };
      }
      seenIds[item.id] = true;
      seenNames[name.toLowerCase()] = true;
      var requestable = true;
      var backupEligible = !!item.backupEligible && category !== "Academic competition" && level < 2;
      normalized.push({
        id: original.id,
        name: name,
        teacher: teacher,
        periods: periods,
        grades: grades,
        capacity: capacity,
        category: category,
        family: family,
        level: level,
        active: active,
        requestable: requestable,
        backupEligible: backupEligible,
        custom: false
      });
    }
    return { ok: true, classes: normalized };
  }

  function setElectiveClassBank(input) {
    var outcome = normalizeElectiveClassBank(input);
    if (!outcome.ok) return outcome;
    configuredElectiveClassBank = outcome.classes;
    return { ok: true, classes: getElectiveClassBank() };
  }

  function getClassBankConfiguration() {
    return {
      coreClasses: getCoreClassBank(),
      electiveClasses: getElectiveClassBank(),
      customCourses: getCustomCourses(),
      schoolRules: getSchoolRules()
    };
  }

  var CLASS_BANK_BACKUP_FORMAT = "smartschedule-class-bank-backup";
  var CLASS_BANK_BACKUP_VERSION = 3;

  function createClassBankBackup(configuration, exportedAt) {
    var source = configuration || getClassBankConfiguration();
    return {
      format: CLASS_BANK_BACKUP_FORMAT,
      version: CLASS_BANK_BACKUP_VERSION,
      exportedAt: String(exportedAt || new Date().toISOString()),
      configuration: {
        coreClasses: Array.isArray(source.coreClasses) ? source.coreClasses : [],
        electiveClasses: Array.isArray(source.electiveClasses) ? source.electiveClasses : [],
        customCourses: Array.isArray(source.customCourses) ? source.customCourses : [],
        schoolRules: source.schoolRules || getSchoolRules()
      }
    };
  }

  function parseClassBankBackup(input) {
    var backup;
    try {
      backup = typeof input === "string" ? JSON.parse(input) : input;
    } catch (error) {
      return { ok: false, error: "The selected file is not valid JSON." };
    }
    if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
      return { ok: false, error: "The selected file is not a SmartSchedule setup backup." };
    }
    if (backup.format !== CLASS_BANK_BACKUP_FORMAT) {
      return { ok: false, error: "This file is not a SmartSchedule class-bank backup." };
    }
    if (backup.version !== 1 && backup.version !== 2 && backup.version !== CLASS_BANK_BACKUP_VERSION) {
      return { ok: false, error: "This backup version is not supported by this preview." };
    }
    var configuration = backup.configuration;
    if (!configuration || typeof configuration !== "object" ||
      !Array.isArray(configuration.coreClasses) ||
      !Array.isArray(configuration.electiveClasses) ||
      !Array.isArray(configuration.customCourses)) {
      return { ok: false, error: "The backup is missing one or more class-bank lists." };
    }
    if (backup.version === CLASS_BANK_BACKUP_VERSION &&
      (!configuration.schoolRules || typeof configuration.schoolRules !== "object" ||
        Array.isArray(configuration.schoolRules))) {
      return { ok: false, error: "The backup is missing school rule settings." };
    }
    var schoolRules = backup.version === 1
      ? SCHOOL_RULES_DEFAULTS
      : Object.assign({}, SCHOOL_RULES_DEFAULTS, configuration.schoolRules || {});
    if (schoolRules.lunchAfterPeriodByGrade) {
      schoolRules.lunchAfterPeriodByGrade = Object.assign(
        {},
        SCHOOL_RULES_DEFAULTS.lunchAfterPeriodByGrade,
        schoolRules.lunchAfterPeriodByGrade
      );
    }
    if (!schoolRules || typeof schoolRules !== "object" || Array.isArray(schoolRules)) {
      return { ok: false, error: "The backup is missing school rule settings." };
    }
    return {
      ok: true,
      exportedAt: String(backup.exportedAt || ""),
      configuration: {
        coreClasses: configuration.coreClasses,
        electiveClasses: configuration.electiveClasses,
        customCourses: configuration.customCourses,
        schoolRules: schoolRules
      }
    };
  }

  function restoreClassBankBackup(input) {
    var parsed = parseClassBankBackup(input);
    if (!parsed.ok) return parsed;
    var previous = getClassBankConfiguration();
    var bankResult = setClassBanks(parsed.configuration);
    if (!bankResult.ok) {
      return { ok: false, error: bankResult.error };
    }
    var restoredCustom = setCustomCourses(parsed.configuration.customCourses);
    if (restoredCustom.length !== parsed.configuration.customCourses.length) {
      setClassBanks(previous);
      setCustomCourses(previous.customCourses);
      return {
        ok: false,
        error: "The backup contains an invalid or conflicting custom class. Your current setup was kept."
      };
    }
    return {
      ok: true,
      exportedAt: parsed.exportedAt,
      previous: previous,
      configuration: getClassBankConfiguration()
    };
  }

  function buildMasterSchedule(teacherNames, config) {
    var settings = resolveConfig(config);
    var names = resolveTeacherNames(teacherNames);
    if (!settings.schoolRun && !configuredCoreClassBank && teacherNames) {
      settings.coreClasses = settings.coreClasses.map(function (course) {
        return Object.assign({}, course, {
          primaryTeacher: names[course.grade][course.subject]
        });
      });
    }
    var sections = {};
    var busy = {};
    var warnings = [];

    function teacherFree(teacher, period) {
      return !busy[teacher] || !busy[teacher][period];
    }

    function addSection(course, teacher, period, seats, priority, room) {
      if (!sections[course]) sections[course] = [];
      var section = {
        id: course + "|p" + period + "|" + teacher,
        course: course,
        period: period,
        teacher: teacher,
        seats: seats,
        capacity: seats,
        // 0 is the teacher typed on the page. 1 is the second teacher.
        // When both sections have the same number of open seats, use 0 first.
        priority: priority || 0
      };
      if (room) section.room = room;
      sections[course].push(section);
      if (!busy[teacher]) busy[teacher] = {};
      busy[teacher][period] = course;
    }

    // Prefer the requested period. If that teacher is already busy then, try
    // the other periods in order. If every period is taken, skip the section.
    function placeSection(course, teacher, period, seats, priority, allowedPeriods, room) {
      var order;
      if (Array.isArray(allowedPeriods) && allowedPeriods.length) {
        var start = allowedPeriods.indexOf(period);
        var configuredOrder = start < 0
          ? allowedPeriods.slice()
          : allowedPeriods.slice(start).concat(allowedPeriods.slice(0, start));
        order = configuredOrder.filter(function (candidate) {
          return settings.periods.indexOf(Number(candidate)) !== -1;
        });
      } else {
        order = periodSearchOrder(period).filter(function (candidate) {
          return settings.periods.indexOf(Number(candidate)) !== -1;
        });
      }
      for (var i = 0; i < order.length; i++) {
        var candidate = order[i];
        if (!teacherFree(teacher, candidate)) continue;
        addSection(course, teacher, candidate, seats, priority, room);
        if (candidate !== period) {
          warnings.push(
            teacher + " already teaches a class in period " + period +
            ", so " + course + " was moved to period " + candidate + "."
          );
        }
        return true;
      }
      warnings.push(
        teacher + " is already teaching every period, so one section of " +
        course + " was not added."
      );
      return false;
    }

    for (var coreIndex = 0; coreIndex < settings.coreClasses.length; coreIndex++) {
      var coreClass = settings.coreClasses[coreIndex];
      if (coreClass.active === false) continue;
      for (var corePeriodIndex = 0; corePeriodIndex < coreClass.periods.length; corePeriodIndex++) {
        var corePeriod = coreClass.periods[corePeriodIndex];
        if (settings.periods.indexOf(Number(corePeriod)) === -1) continue;
        var sectionCount = settings.schoolRun
          ? (Number(coreClass.sectionsPerPeriod) || 1)
          : sectionsPerPeriodFor(coreClass.grade, coreClass.subject);
        if (sectionCount >= 1 && coreClass.primaryTeacher) {
          placeSection(coreClass.name, coreClass.primaryTeacher, corePeriod, coreClass.capacity, 0, coreClass.periods, coreClass.room);
        }
        if (sectionCount >= 2) {
          var assistant = coreClass.assistantTeacher ||
            (ASSISTANT_TEACHERS[coreClass.grade] && ASSISTANT_TEACHERS[coreClass.grade][coreClass.subject]);
          if (assistant) {
            placeSection(coreClass.name, assistant, corePeriod, coreClass.capacity, 1, coreClass.periods, coreClass.room);
          }
        }
      }
    }

    var electives = settings.electiveClasses.concat(settings.customCourses);
    for (var i = 0; i < electives.length; i++) {
      var plan = electives[i];
      if (plan.active === false || plan.requestable === false) continue;
      for (var electivePeriodIndex = 0; electivePeriodIndex < plan.periods.length; electivePeriodIndex++) {
        var electivePeriod = plan.periods[electivePeriodIndex];
        if (settings.periods.indexOf(Number(electivePeriod)) === -1) continue;
        if (!placeSection(plan.name, plan.teacher, electivePeriod, plan.capacity, 0, plan.periods, plan.room)) {
          warnings.push(plan.name + " could not be offered in Period " + electivePeriod + " because no configured section was available.");
        }
      }
    }

    var requestCourses = settings.schoolRun
      ? settings.electiveClasses.filter(function (course) {
        return course.requestable !== false;
      }).map(function (course) { return course.name; })
      : getRequestCourses();
    for (var c = 0; c < requestCourses.length; c++) {
      var requestCourse = requestCourses[c];
      if (!sections[requestCourse] || sections[requestCourse].length === 0) {
        warnings.push("No section was created for " + requestCourse + ".");
      }
    }

    return { sections: sections, warnings: warnings, teacherNames: names, config: settings };
  }

  function compareOpenSections(a, b) {
    if (b.seats !== a.seats) return b.seats - a.seats;
    var priorityA = a.priority || 0;
    var priorityB = b.priority || 0;
    if (priorityA !== priorityB) return priorityA - priorityB;
    return compareText(a.id, b.id);
  }

  function placeInPeriod(schedule, sections, course, period) {
    if (schedule[period]) return null;
    var list = sections[course];
    if (!list || list.length === 0) return null;
    var options = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].period === period && list[i].seats > 0) options.push(list[i]);
    }
    if (options.length === 0) return null;
    options.sort(compareOpenSections);
    var chosen = options[0];
    chosen.seats -= 1;
    var item = { course: course, teacher: chosen.teacher, sectionId: chosen.id };
    schedule[period] = item;
    return item;
  }

  function placeInFirstOpen(schedule, sections, course, periods) {
    for (var i = 0; i < periods.length; i++) {
      var placed = placeInPeriod(schedule, sections, course, periods[i]);
      if (placed) return placed;
    }
    return null;
  }

  function familyTaken(schedule, course, count) {
    var family = subjectFamily(course);
    var total = count || getPeriodCount();
    for (var period = 1; period <= total; period++) {
      if (schedule[period] && subjectFamily(schedule[period].course) === family) return true;
    }
    return false;
  }

  function scheduleHasFamily(schedule, family) {
    for (var period = 1; period <= getPeriodCount(); period++) {
      if (schedule[period] && subjectFamily(schedule[period].course) === family) return true;
    }
    return false;
  }

  function openPeriods(schedule, count) {
    var open = [];
    var total = count || getPeriodCount();
    for (var period = 1; period <= total; period++) {
      if (!schedule[period]) open.push(period);
    }
    return open;
  }

  function uniquePeriods(list) {
    var seen = {};
    var result = [];
    for (var i = 0; i < list.length; i++) {
      var period = list[i];
      if (!seen[period]) {
        seen[period] = true;
        result.push(period);
      }
    }
    return result;
  }

  function scheduleHasGifted(schedule, giftedCourses, count) {
    var set = {};
    (giftedCourses || []).forEach(function (id) { set[id] = true; });
    var total = count || getPeriodCount();
    for (var period = 1; period <= total; period++) {
      if (schedule[period] && set[schedule[period].course]) return true;
    }
    return false;
  }

  function collectReasons(student, schedule, config, count) {
    var total = count || getPeriodCount();
    var reasons = [];
    var required = requiredCoursesForGrade(student, config);
    for (var i = 0; i < required.length; i++) {
      var found = false;
      for (var period = 1; period <= total; period++) {
        if (schedule[period] && schedule[period].course === required[i].name) found = true;
      }
      if (!found) {
        reasons.push("Missing required class: " + required[i].name + ".");
      }
    }
    if (config && config.requireGiftedElective && !scheduleHasGifted(schedule, config.giftedCourses, total)) {
      reasons.push("Missing a required gifted elective.");
    }
    for (var empty = 1; empty <= total; empty++) {
      if (!schedule[empty]) reasons.push("Period " + empty + " has no class.");
    }
    return reasons;
  }

  // indexInGrade spreads students across periods so they do not all want the
  // same core section. 0 means period pattern A, 1 means the next rotation.
  function buildStudentSchedule(student, sections, indexInGrade, config) {
    var periodCount = config && config.periods && config.periods.length
      ? config.periods.length
      : getPeriodCount();
    var schedule = createEmptySchedule(periodCount);
    var received = [];
    var missed = [];
    var rotation = (indexInGrade || 0) % periodCount;

    function preferred(offset) {
      return ((offset + rotation) % periodCount) + 1;
    }

    var requiredCore = requiredCoursesForGrade(student, config);
    for (var c = 0; c < requiredCore.length; c++) {
      placeInFirstOpen(schedule, sections, requiredCore[c].name, periodSearchOrder(preferred(c), periodCount));
    }

    var rankings = Array.isArray(student.rankings) ? student.rankings.slice() : [];
    var pickLimit = config && config.maxRankedPicks ? config.maxRankedPicks : maxRankedPicks();
    if (rankings.length > pickLimit) rankings = rankings.slice(0, pickLimit);
    for (var r = 0; r < rankings.length; r++) {
      if (openPeriods(schedule, periodCount).length === 0) break;
      var requested = rankings[r];
      if (!requested) continue;
      if (!isConfiguredRequest(requested, config, student.grade) || familyTaken(schedule, requested, periodCount)) {
        missed.push({ course: requested, rank: r + 1 });
        continue;
      }
      var electiveOrder = uniquePeriods(
        [preferred(5), preferred(6), preferred(4)].concat(periodSearchOrder(preferred(5), periodCount))
      );
      var placedRequest = placeInFirstOpen(schedule, sections, requested, electiveOrder);
      if (placedRequest) received.push({ course: requested, rank: r + 1 });
      else missed.push({ course: requested, rank: r + 1 });
    }

    if (config && config.requireGiftedElective && !scheduleHasGifted(schedule, config.giftedCourses, periodCount)) {
      var giftedIds = config.giftedCourses || [];
      var giftedHoles = openPeriods(schedule, periodCount);
      for (var g = 0; g < giftedHoles.length; g++) {
        if (scheduleHasGifted(schedule, giftedIds, periodCount)) break;
        for (var gi = 0; gi < giftedIds.length; gi++) {
          var gift = giftedIds[gi];
          if (familyTaken(schedule, gift, periodCount)) continue;
          if (!isConfiguredRequest(gift, config, student.grade)) continue;
          if (placeInPeriod(schedule, sections, gift, giftedHoles[g])) {
            received.push({ course: gift, rank: "Gifted" });
            break;
          }
        }
      }
    }

    var backups = backupCourseList(student.grade, config);
    var cursor = backups.length ? (indexInGrade || 0) % backups.length : 0;
    var empties = openPeriods(schedule, periodCount);
    for (var e = 0; e < empties.length; e++) {
      var period = empties[e];
      var filled = false;
      for (var t = 0; t < backups.length; t++) {
        var backup = backups[(cursor + t) % backups.length];
        if (familyTaken(schedule, backup, periodCount)) continue;
        if (placeInPeriod(schedule, sections, backup, period)) {
          received.push({ course: backup, rank: "Backup" });
          cursor = (cursor + t + 1) % backups.length;
          filled = true;
          break;
        }
      }
      if (!filled) {
        // collectReasons adds the empty-period sentence. Nothing else to do.
      }
    }

    var reasons = collectReasons(student, schedule, config, periodCount);
    var complete = reasons.length === 0;
    return {
      student: student,
      schedule: schedule,
      notes: reasons,
      reasons: reasons,
      receivedElectives: received,
      missedElectives: missed,
      manual: false,
      complete: complete,
      status: complete ? "scheduled" : "partial"
    };
  }

  function captureSeats(sections) {
    var snap = {};
    Object.keys(sections || {}).forEach(function (course) {
      snap[course] = sections[course].map(function (section) { return section.seats; });
    });
    return snap;
  }

  function restoreSeats(sections, snap) {
    Object.keys(snap || {}).forEach(function (course) {
      var seats = snap[course];
      for (var i = 0; i < seats.length; i++) sections[course][i].seats = seats[i];
    });
  }

  function courseRecordInConfig(course, config) {
    var lists = [];
    if (config && config.coreClasses) lists = lists.concat(config.coreClasses);
    if (config && config.electiveClasses) lists = lists.concat(config.electiveClasses);
    for (var i = 0; i < lists.length; i++) {
      if (lists[i].name === course) return lists[i];
    }
    return null;
  }

  function proposalIsAdvanced(course, config) {
    var record = courseRecordInConfig(course, config);
    var level = record && record.level != null ? Number(record.level) : courseLevel(course);
    var competition = record
      ? record.category === "Academic competition"
      : isCompetitionCourse(course);
    return competition || level >= 2;
  }

  // A draft is accepted only when every period is legal. Anything else is
  // rolled back so the rule list can fill that student instead.
  function tryApplyProposal(student, placements, sections, config) {
    var periodCount = config && config.periods && config.periods.length
      ? config.periods.length
      : getPeriodCount();
    var source = placements || {};
    var keys = Object.keys(source);
    for (var k = 0; k < keys.length; k++) {
      var key = Number(keys[k]);
      if (!Number.isInteger(key) || key < 1 || key > periodCount) {
        return {
          ok: false,
          reason: "The draft used period " + keys[k] + ", which is not in this school day. The rule list filled this schedule instead."
        };
      }
    }
    for (var needed = 1; needed <= periodCount; needed++) {
      var value = source[needed] != null ? source[needed] : source[String(needed)];
      if (!value) {
        return {
          ok: false,
          reason: "The draft left out period " + needed + ". A finished schedule needs every period, so the rule list filled this schedule instead."
        };
      }
    }

    var requested = {};
    (student.rankings || []).forEach(function (id) { requested[id] = true; });
    var families = {};
    for (var check = 1; check <= periodCount; check++) {
      var courseName = source[check] != null ? source[check] : source[String(check)];
      if (student.peWaiver && /(^| )PE$/.test(courseName)) {
        return {
          ok: false,
          reason: "The draft gave this student PE in period " + check + ", but a PE waiver is on file. The rule list filled this schedule instead."
        };
      }
      var family = subjectFamily(courseName);
      if (families[family]) {
        return {
          ok: false,
          reason: "The draft put " + courseName + " in period " + check + " as well as another " + family + " class. A student can take a subject only once, so the rule list filled this schedule instead."
        };
      }
      families[family] = true;
      if (proposalIsAdvanced(courseName, config) && !requested[courseName]) {
        return {
          ok: false,
          reason: "The draft put " + courseName + " in period " + check + ", but this student did not request it. Level 2, level 3, and competition classes are only placed when requested, so the rule list filled this schedule instead."
        };
      }
    }

    var snap = captureSeats(sections);
    var schedule = createEmptySchedule(periodCount);
    for (var period = 1; period <= periodCount; period++) {
      var course = source[period] != null ? source[period] : source[String(period)];
      if (!placeInPeriod(schedule, sections, course, period)) {
        restoreSeats(sections, snap);
        return {
          ok: false,
          reason: "The draft put " + course + " in period " + period + ", but that class is not offered then or the section is full. The rule list filled this schedule instead."
        };
      }
    }
    var reasons = collectReasons(student, schedule, config, periodCount);
    if (reasons.length) {
      restoreSeats(sections, snap);
      return {
        ok: false,
        reason: "The draft broke a rule (" + reasons[0] + "). The rule list filled this schedule instead."
      };
    }
    var received = [];
    var missed = [];
    var rankings = student.rankings || [];
    var placed = {};
    for (var placedPeriod = 1; placedPeriod <= periodCount; placedPeriod++) {
      placed[schedule[placedPeriod].course] = true;
    }
    for (var r = 0; r < rankings.length; r++) {
      if (!rankings[r]) continue;
      if (placed[rankings[r]]) received.push({ course: rankings[r], rank: r + 1 });
      else missed.push({ course: rankings[r], rank: r + 1 });
    }
    for (var fillerPeriod = 1; fillerPeriod <= periodCount; fillerPeriod++) {
      var fillerCourse = schedule[fillerPeriod].course;
      if (rankings.indexOf(fillerCourse) !== -1) continue;
      var requiredNames = requiredCoursesForGrade(student, config).map(function (item) { return item.name; });
      if (requiredNames.indexOf(fillerCourse) !== -1) continue;
      received.push({ course: fillerCourse, rank: "Backup" });
    }
    return {
      ok: true,
      result: {
        student: student,
        schedule: schedule,
        notes: [],
        reasons: [],
        receivedElectives: received,
        missedElectives: missed,
        manual: false,
        complete: true,
        status: "scheduled"
      }
    };
  }

  function generateSchedules(students, teacherNames, config) {
    var provider = config && config.draftProvider;
    var schoolData = config && config.schoolData ? config.schoolData : SCHOOL;
    var built = buildMasterSchedule(teacherNames, config);
    var list = Array.isArray(students) ? students.slice() : [];
    var ordered = list.map(function (student, index) {
      return { student: student, index: index };
    });
    ordered.sort(function (a, b) {
      var byGrade = gradePriority(a.student.grade) - gradePriority(b.student.grade);
      if (byGrade) return byGrade;
      var byName = compareText(a.student.name || "", b.student.name || "");
      if (byName) return byName;
      return a.index - b.index;
    });

    var proposals = null;
    if (provider && provider.enabled === true && typeof provider.draftSchedule === "function") {
      var drafted = provider.draftSchedule(schoolData, list) || {};
      proposals = {};
      var items = drafted.proposals || [];
      for (var itemIndex = 0; itemIndex < items.length; itemIndex++) {
        if (items[itemIndex] && items[itemIndex].name) {
          proposals[items[itemIndex].name] = items[itemIndex].placements || {};
        }
      }
    }

    var draftRejections = [];
    var counters = {};
    var results = ordered.map(function (entry) {
      var grade = entry.student.grade;
      var indexInGrade = counters[grade] || 0;
      counters[grade] = indexInGrade + 1;
      var placement = proposals && proposals[entry.student.name];
      if (placement) {
        var attempt = tryApplyProposal(entry.student, placement, built.sections, built.config);
        if (attempt.ok) return attempt.result;
        draftRejections.push({ name: entry.student.name, reason: attempt.reason });
      }
      return buildStudentSchedule(entry.student, built.sections, indexInGrade, built.config);
    });

    var output = {
      results: results,
      sections: built.sections,
      warnings: built.warnings
    };
    if (provider && provider.enabled === true) output.draftRejections = draftRejections;
    return output;
  }

  function compileSchool(data) {
    var periods = data.periods.slice();
    var grades = data.grades.slice();
    var courseById = {};
    data.courses.forEach(function (course) { courseById[course.id] = course; });
    var coreClasses = [];
    grades.forEach(function (grade) {
      data.coreSubjects.forEach(function (subject) {
        var pair = data.placeholderTeachers.core[grade][subject.id];
        var count = subject.sectionsPerPeriod;
        if (subject.sectionsPerPeriodByGrade && subject.sectionsPerPeriodByGrade[grade] != null) {
          count = subject.sectionsPerPeriodByGrade[grade];
        }
        coreClasses.push({
          id: "core-" + grade + "-" + String(subject.id).toLowerCase(),
          name: grade + " " + subject.id,
          grade: grade,
          subject: subject.id,
          family: subject.id,
          primaryTeacher: pair.primary,
          assistantTeacher: pair.assistant || "",
          sectionsPerPeriod: count,
          periods: periods.slice(),
          capacity: subject.capacity,
          required: subject.required !== false,
          waivable: !!subject.waivable,
          active: true,
          requestable: false
        });
      });
    });
    var fillers = data.electiveAssignment.fillers || {};
    var maxLevel = fillers.maxLevel != null ? Number(fillers.maxLevel) : 1;
    var electiveClasses = [];
    (data.electiveSections || []).forEach(function (plan, index) {
      var course = courseById[plan.course];
      var level = course.level != null ? Number(course.level) : inferCourseLevel(plan.course);
      var competition = !!course.competition;
      var backup = course.filler !== false;
      if (competition && !fillers.allowCompetition) backup = false;
      if (level > maxLevel) backup = false;
      electiveClasses.push({
        id: "elective-" + index,
        name: plan.course,
        teacher: course.placeholderTeacher || course.sampleTeacher,
        periods: plan.everyPeriod ? periods.slice() : plan.periods.slice(),
        grades: grades.slice(),
        capacity: plan.capacity,
        category: competition ? "Academic competition" : "Elective",
        family: inferSubjectFamily(plan.course),
        level: level,
        active: true,
        requestable: true,
        backupEligible: backup,
        room: plan.room || ""
      });
    });
    return {
      schoolRun: true,
      periods: periods,
      grades: grades,
      coreSectionSize: data.caps.core,
      peSectionSize: data.caps.pe,
      coreClasses: coreClasses,
      electiveClasses: electiveClasses,
      customCourses: [],
      requireGiftedElective: data.requireGiftedElective === true,
      maxRankedPicks: data.electiveAssignment.maxRankedPicks,
      giftedCourses: giftedCourseIds(data)
    };
  }

  function scheduleSchool(schoolData, students, teacherNames, options) {
    var check = validateSchool(schoolData);
    if (!check.ok) {
      return { ok: false, errors: check.errors, results: [], sections: {}, warnings: [] };
    }
    var compiled = compileSchool(schoolData);
    if (options && options.draftProvider) compiled.draftProvider = options.draftProvider;
    compiled.schoolData = schoolData;
    var output = generateSchedules(students || [], teacherNames, compiled);
    output.ok = true;
    output.errors = [];
    return output;
  }

  var validateSchool = schoolValidator.validateSchool;

  function buildMasterList(results, sectionCatalog) {
    var periods = [];
    for (var period = 1; period <= getPeriodCount(); period++) {
      periods.push({ period: period, sections: [], unassigned: [] });
    }
    var sectionMaps = periods.map(function () { return {}; });
    var catalog = sectionCatalog || {};
    var list = Array.isArray(results) ? results : [];
    for (var i = 0; i < list.length; i++) {
      var result = list[i] || {};
      var student = result.student || {};
      var studentInfo = {
        name: String(student.name || "Unnamed student"),
        grade: Number(student.grade) || null,
        resultIndex: i
      };
      var schedule = result.schedule || {};
      for (var p = 1; p <= getPeriodCount(); p++) {
        var assignment = schedule[p] || schedule[String(p)];
        if (!assignment || !assignment.course) {
          periods[p - 1].unassigned.push(studentInfo);
          continue;
        }
        var sectionId = assignment.sectionId || assignment.course + "|p" + p + "|" + (assignment.teacher || "");
        var sectionMap = sectionMaps[p - 1];
        if (!sectionMap[sectionId]) {
          var options = catalog[assignment.course] || [];
          var catalogSection = options.find(function (section) {
            return section.id === assignment.sectionId || (section.period === p && section.teacher === assignment.teacher);
          });
          var section = {
            id: sectionId,
            course: String(assignment.course),
            teacher: String(assignment.teacher || ""),
            period: p,
            capacity: catalogSection ? Number(catalogSection.capacity) : null,
            students: []
          };
          sectionMap[sectionId] = section;
          periods[p - 1].sections.push(section);
        }
        sectionMap[sectionId].students.push(studentInfo);
      }
    }
    periods.forEach(function (periodData) {
      periodData.sections.sort(function (a, b) {
        return compareText(a.course, b.course) || compareText(a.teacher, b.teacher) || compareText(a.id, b.id);
      });
      periodData.sections.forEach(function (section) {
        section.students.sort(function (a, b) {
          return (a.grade || 0) - (b.grade || 0) || compareText(a.name, b.name);
        });
      });
      periodData.unassigned.sort(function (a, b) {
        return (a.grade || 0) - (b.grade || 0) || compareText(a.name, b.name);
      });
    });
    return periods;
  }

  function createDemoStudents() {
    var names = [
      "Demo Student 1",
      "Demo Student 2",
      "Demo Student 3",
      "Demo Student 4",
      "Demo Student 5",
      "Demo Student 6",
      "Demo Student 7",
      "Demo Student 8"
    ];
    var students = [];
    var requestCourses = getRequestCourses();
    for (var i = 0; i < names.length; i++) {
      var rankings = [];
      for (var k = 0; k < maxRankedPicks() && requestCourses.length; k++) {
        rankings.push(requestCourses[(i * 7 + k * 5) % requestCourses.length]);
      }
      students.push({
        name: names[i],
        grade: schoolGrades()[i % schoolGrades().length],
        peWaiver: i === 4,
        rankings: rankings
      });
    }
    students.push({
      name: "Preference Example A",
      grade: 6,
      peWaiver: false,
      rankings: requestCourses.slice(0, 5)
    });
    students.push({
      name: "Preference Example B",
      grade: 8,
      peWaiver: false,
      rankings: requestCourses.slice(0, 5).reverse()
    });
    return students;
  }

  function splitFields(line) {
    var result = [];
    var current = "";
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && (char === "," || char === "\t" || char === ";")) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }

  function lineHasSeparator(line) {
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var char = line[i];
      if (char === '"') inQuotes = !inQuotes;
      else if (!inQuotes && (char === "," || char === "\t" || char === ";")) return true;
    }
    return false;
  }

  function foldNumbers(key) {
    var words = { one: "1", two: "2", three: "3", i: "1", ii: "2", iii: "3" };
    return String(key || "").split(" ").map(function (token) {
      return words[token] || token;
    }).join(" ");
  }

  function courseKey(text) {
    return foldNumbers(normalizeKey(text));
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a) return b.length;
    if (!b) return a.length;
    var prev = new Array(b.length + 1);
    var curr = new Array(b.length + 1);
    var i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      curr[0] = i;
      var leftCode = a.charCodeAt(i - 1);
      for (j = 1; j <= b.length; j++) {
        var cost = leftCode === b.charCodeAt(j - 1) ? 0 : 1;
        var del = prev[j] + 1;
        var ins = curr[j - 1] + 1;
        var sub = prev[j - 1] + cost;
        var best = del < ins ? del : ins;
        curr[j] = best < sub ? best : sub;
      }
      var swap = prev;
      prev = curr;
      curr = swap;
    }
    return prev[b.length];
  }

  function maxTypoDistance(length) {
    if (length < 6) return 0;
    if (length < 12) return 1;
    return 2;
  }

  var courseByKey = {};
  var aliasMap = {};
  var searchKeys = [];

  function rememberKey(key, course) {
    if (!key || key.length < 2 || /^[123]$/.test(key)) return;
    searchKeys.push({ key: key, course: course });
    if (!aliasMap[key]) aliasMap[key] = [];
    if (aliasMap[key].indexOf(course) === -1) aliasMap[key].push(course);
  }

  function addAlias(alias, course) {
    rememberKey(courseKey(alias), course);
  }

  function linkLevels(bases, courseForLevel, levels) {
    for (var n = 0; n < levels.length; n++) {
      var level = levels[n];
      var course = courseForLevel(level);
      var word = level === 1 ? "one" : level === 2 ? "two" : "three";
      var roman = level === 1 ? "i" : level === 2 ? "ii" : "iii";
      for (var b = 0; b < bases.length; b++) {
        addAlias(bases[b], course);
        addAlias(bases[b] + " " + level, course);
        addAlias(bases[b] + " " + word, course);
        addAlias(bases[b] + " " + roman, course);
      }
    }
  }

  (function buildCourseAliases() {
    for (var i = 0; i < allRequestCourses.length; i++) {
      var official = allRequestCourses[i];
      courseByKey[courseKey(official)] = official;
      rememberKey(courseKey(official), official);
      var withoutMj = official.replace(/^M\/J\s+/i, "");
      if (withoutMj !== official) addAlias(withoutMj, official);
    }

    function numbered(prefix, levels) {
      var names = {};
      for (var n = 0; n < levels.length; n++) names[levels[n]] = prefix + " " + levels[n];
      return function (level) { return names[level]; };
    }

    linkLevels(["odyssey", "odyssey of the mind", "ootm"], numbered("Odyssey of the Mind", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["fll", "robotics", "lego", "lego robotics", "first lego", "first lego league robotics"], numbered("FIRST Lego League Robotics", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["science olympiad", "sci oly", "olympiad"], numbered("Science Olympiad", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["chess"], numbered("Chess", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["quiz bowl", "quizbowl", "qb"], numbered("Quiz Bowl", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["fbla", "future business leaders", "future business leaders of america"], function (level) {
      return "Advanced Academics, Future Business Leaders of America " + level;
    }, [1, 2, 3]);
    linkLevels(["debate", "speech", "speech debate", "speech and debate"], numbered("M/J Speech-Debate", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["art", "studio art", "2d art", "2 d art", "2d studio art"], numbered("M/J 2-D Studio Art", [1, 2]), [1, 2]);
    linkLevels(["chorus", "choir"], numbered("M/J Chorus", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["creative writing", "writing"], numbered("M/J Creative Writing", [1, 2, 3]), [1, 2, 3]);
    linkLevels(["info tech", "ict", "info and comm tech", "info comm tech"], numbered("Info & Comm Tech", [1, 2]), [1, 2]);
    linkLevels(["french"], numbered("French", [1, 2]), [1, 2]);
    linkLevels(["spanish", "span"], numbered("Spanish", [1, 2]), [1, 2]);
    linkLevels(["photo", "photography", "creative photography"], function () {
      return "M/J Creative Photography 1";
    }, [1]);
    linkLevels(["theatre", "theater", "drama"], function () { return "M/J Theatre 1"; }, [1]);
    linkLevels(["japanese", "japan"], function () { return "Japanese 1"; }, [1]);
    addAlias("band", "M/J Instrumental Ensemble");
    addAlias("instrumental", "M/J Instrumental Ensemble");
    addAlias("instrumental ensemble", "M/J Instrumental Ensemble");
    addAlias("orchestra", "M/J Instrumental Ensemble");
    addAlias("fundamentals", "Fundamentals of Visual & Perf Arts");
    addAlias("visual arts", "Fundamentals of Visual & Perf Arts");
    addAlias("perf arts", "Fundamentals of Visual & Perf Arts");
    addAlias("dit", "Digital Information Technology");
    addAlias("digital it", "Digital Information Technology");
    addAlias("digital information technology", "Digital Information Technology");
    addAlias("app creators", "App Creators/Automation & Robotics");
    addAlias("apps", "App Creators/Automation & Robotics");
    addAlias("automation", "App Creators/Automation & Robotics");
    addAlias("automation and robotics", "App Creators/Automation & Robotics");
    addAlias("robotics", "App Creators/Automation & Robotics");
    addAlias("financial literacy", "M/J Intro to Personal Financial Literacy");
    addAlias("personal finance", "M/J Intro to Personal Financial Literacy");
    addAlias("finance", "M/J Intro to Personal Financial Literacy");
    addAlias("personal financial literacy", "M/J Intro to Personal Financial Literacy");
  })();

  function sortCourseList(list) {
    var order = {};
    var requestCourses = getRequestCourses();
    for (var i = 0; i < requestCourses.length; i++) order[requestCourses[i]] = i;
    return list.slice().sort(function (a, b) {
      return (order[a] || 0) - (order[b] || 0);
    });
  }

  function finishCourseMatch(course, typed) {
    var note = "";
    if (normalizeKey(typed) !== normalizeKey(course)) {
      note = 'Read "' + String(typed).trim() + '" as ' + course + ".";
    }
    return { ok: true, course: course, note: note };
  }

  function ambiguousCourseMatch(options, typed) {
    return { ok: false, kind: "ambiguous", options: sortCourseList(options), typed: typed };
  }

  function fuzzyCourses(key, requestCourses) {
    var allowed = maxTypoDistance(key.length);
    if (!allowed) return { kind: "none" };
    var stripped = key.replace(/ /g, "");
    var bestByCourse = {};
    var candidates = [];
    for (var r = 0; r < requestCourses.length; r++) {
      candidates.push({ key: courseKey(requestCourses[r]), course: requestCourses[r] });
    }
    for (var i = 0; i < searchKeys.length; i++) {
      if (requestCourses.indexOf(searchKeys[i].course) !== -1) candidates.push(searchKeys[i]);
    }
    for (var c = 0; c < candidates.length; c++) {
      var target = candidates[c].key;
      var course = candidates[c].course;
      if (!target || target === key) continue;
      var targetStripped = target.replace(/ /g, "");
      if (Math.abs(target.length - key.length) > allowed && Math.abs(targetStripped.length - stripped.length) > allowed) {
        continue;
      }
      var distance = levenshtein(key, target);
      var strippedDistance = levenshtein(stripped, targetStripped);
      if (strippedDistance < distance) distance = strippedDistance;
      if (distance > allowed) continue;
      if (bestByCourse[course] == null || distance < bestByCourse[course]) bestByCourse[course] = distance;
    }
    var courses = Object.keys(bestByCourse);
    if (!courses.length) return { kind: "none" };
    courses.sort(function (a, b) {
      if (bestByCourse[a] !== bestByCourse[b]) return bestByCourse[a] - bestByCourse[b];
      return compareText(a, b);
    });
    var best = bestByCourse[courses[0]];
    var winners = [];
    for (var c = 0; c < courses.length; c++) {
      if (bestByCourse[courses[c]] === best) winners.push(courses[c]);
    }
    if (winners.length === 1) return { kind: "one", course: winners[0] };
    return { kind: "many", courses: sortCourseList(winners) };
  }

  function classifyCourse(input, grade) {
    var typed = String(input || "").trim();
    var key = courseKey(typed);
    if (!key) return { ok: true, course: "", note: "" };
    var allCourses = getRequestCourses();
    var requestCourses = grade == null
      ? allCourses
      : allCourses.filter(function (course) { return isConfiguredRequest(course, null, grade); });
    for (var requestIndex = 0; requestIndex < requestCourses.length; requestIndex++) {
      if (courseKey(requestCourses[requestIndex]) === key) {
        return finishCourseMatch(requestCourses[requestIndex], typed);
      }
    }
    if (grade != null) {
      var unavailable = allCourses.find(function (course) { return courseKey(course) === key; });
      if (unavailable) return { ok: false, kind: "ineligible", course: unavailable, typed: typed, grade: Number(grade) };
    }
    if (courseByKey[key] && requestCourses.indexOf(courseByKey[key]) !== -1) {
      return finishCourseMatch(courseByKey[key], typed);
    }

    var aliasHits = (aliasMap[key] || []).filter(function (course) {
      return requestCourses.indexOf(course) !== -1;
    });
    if (aliasHits.length === 1) return finishCourseMatch(aliasHits[0], typed);
    if (aliasHits.length > 1) return ambiguousCourseMatch(aliasHits, typed);

    if (key.length >= 5) {
      var contained = [];
      for (var i = 0; i < requestCourses.length; i++) {
        var official = courseKey(requestCourses[i]);
        if (official.indexOf(key) !== -1) contained.push(requestCourses[i]);
      }
      if (contained.length === 1) return finishCourseMatch(contained[0], typed);
      if (contained.length > 1) return ambiguousCourseMatch(contained, typed);
    }

    var fuzzy = fuzzyCourses(key, requestCourses);
    if (fuzzy.kind === "one") return finishCourseMatch(fuzzy.course, typed);
    if (fuzzy.kind === "many") return ambiguousCourseMatch(fuzzy.courses, typed);
    return { ok: false, kind: "unknown", typed: typed };
  }

  function searchCourses(query) {
    var key = courseKey(query);
    var requestCourses = getRequestCourses();
    if (!key) return requestCourses;
    var seen = {};
    var found = [];
    function add(course) {
      if (course && !seen[course]) {
        seen[course] = true;
        found.push(course);
      }
    }
    for (var i = 0; i < requestCourses.length; i++) {
      if (courseKey(requestCourses[i]).indexOf(key) !== -1) add(requestCourses[i]);
    }
    for (var s = 0; s < searchKeys.length; s++) {
      if (searchKeys[s].key.indexOf(key) !== -1) add(searchKeys[s].course);
    }
    return sortCourseList(found);
  }

  function parseGrade(value) {
    var key = normalizeKey(value);
    if (!key) return { ok: false };
    key = key.replace(/^grade /, "").replace(/ grade$/, "");
    var words = { six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8 };
    if (words[key]) return { ok: true, grade: words[key] };
    var match = key.match(/^([0-9]+)(?:st|nd|rd|th)?$/);
    if (!match) return { ok: false };
    var grade = Number(match[1]);
    if (schoolGrades().indexOf(grade) === -1) return { ok: false };
    return { ok: true, grade: grade };
  }

  function parseWaiverStrict(value) {
    var key = normalizeKey(value);
    if (!key || key === "blank") return { ok: true, waiver: false, blank: true };
    var yes = { y: 1, yes: 1, yeah: 1, yep: 1, true: 1, "1": 1, waived: 1, waiver: 1, signed: 1 };
    var no = { n: 1, no: 1, nope: 1, false: 1, "0": 1, none: 1 };
    if (yes[key]) return { ok: true, waiver: true, blank: false };
    if (no[key]) return { ok: true, waiver: false, blank: false };
    return { ok: false };
  }

  function takeCoursePhrases(tokens, grade) {
    var choices = [];
    var index = 0;
    while (index < tokens.length && choices.length < maxRankedPicks()) {
      var found = null;
      var maxLen = Math.min(8, tokens.length - index);
      for (var len = maxLen; len >= 1; len--) {
        var phrase = tokens.slice(index, index + len).join(" ");
        var match = classifyCourse(phrase, grade);
        var useful = (match.ok && match.course) || match.kind === "ambiguous";
        if (useful) {
          found = { len: len, match: match, typed: phrase };
          break;
        }
      }
      if (!found) {
        var token = tokens[index];
        choices.push({ match: classifyCourse(token, grade), typed: token });
        index += 1;
      } else {
        choices.push(found);
        index += found.len;
      }
    }
    return choices;
  }

  function takeCourseFields(fields, grade) {
    var choices = [];
    var index = 0;
    var limited = fields.slice(0, 8);
    while (index < limited.length && choices.length < maxRankedPicks()) {
      var found = null;
      var maxLen = Math.min(3, limited.length - index);
      for (var len = maxLen; len >= 1; len--) {
        var phrase = limited.slice(index, index + len).join(" ").replace(/\s+/g, " ").trim();
        var withComma = limited.slice(index, index + len).join(", ").trim();
        var match = classifyCourse(phrase, grade);
        var commaMatch = classifyCourse(withComma, grade);
        var chosen = match;
        var typed = phrase;
        if ((!match.ok || !match.course) && ((commaMatch.ok && commaMatch.course) || commaMatch.kind === "ambiguous")) {
          chosen = commaMatch;
          typed = withComma;
        }
        if ((chosen.ok && chosen.course) || chosen.kind === "ambiguous") {
          found = { len: len, match: chosen, typed: typed };
          break;
        }
      }
      if (!found) {
        choices.push({ match: classifyCourse(limited[index], grade), typed: limited[index] });
        index += 1;
      } else {
        choices.push(found);
        index += found.len;
      }
    }
    return choices;
  }

  function parseLooseLine(line) {
    var tokens = line.trim().split(/\s+/);
    var gradeAt = -1;
    var grade = null;
    var gradeWidth = 1;
    for (var i = 0; i < tokens.length; i++) {
      var two = i + 1 < tokens.length ? parseGrade(tokens[i] + " " + tokens[i + 1]) : null;
      var one = parseGrade(tokens[i]);
      if (two && two.ok && normalizeKey(tokens[i]) === "grade") {
        gradeAt = i;
        grade = two;
        gradeWidth = 2;
        break;
      }
      if (one && one.ok && tokens[i + 1] && normalizeKey(tokens[i + 1]) === "grade") {
        gradeAt = i;
        grade = one;
        gradeWidth = 2;
        break;
      }
      if (one && one.ok) {
        gradeAt = i;
        grade = one;
        gradeWidth = 1;
        break;
      }
    }
    if (gradeAt < 0) {
      for (var b = 1; b < tokens.length; b++) {
        var rawGrade = tokens[b];
        var gradeKey = normalizeKey(rawGrade);
        if (/^[0-9]/.test(gradeKey) || /^(nine|ninth|five|fifth|ten|tenth)$/.test(gradeKey)) {
          return { badGrade: true, name: tokens.slice(0, b).join(" "), rawGrade: rawGrade };
        }
      }
      return null;
    }
    if (gradeAt === 0 || !grade) return null;
    var name = tokens.slice(0, gradeAt).join(" ").trim();
    var rest = tokens.slice(gradeAt + gradeWidth);
    var waiver = { ok: true, waiver: false, blank: true, assumed: true };
    if (rest.length && normalizeKey(rest[0]) && parseWaiverStrict(rest[0]).ok) {
      waiver = parseWaiverStrict(rest[0]);
      waiver.assumed = false;
      rest = rest.slice(1);
    } else if (rest[0] && normalizeKey(rest[0]) === "grade") {
      rest = rest.slice(1);
    }
    return {
      name: name,
      grade: grade,
      waiver: waiver,
      choices: takeCoursePhrases(rest, grade.grade)
    };
  }

  function emptyParse(errors) {
    return { students: [], errors: errors || [], notes: [], questions: [] };
  }

  function isHeaderLine(line) {
    var cells = splitFields(line);
    if (normalizeKey(cells[0]) === "name") return true;
    var first = line.trim().split(/\s+/)[0];
    return normalizeKey(first) === "name";
  }

  function ambiguousMessage(lineNumber, name, typed, options) {
    return "Line " + lineNumber + ': "' + typed + '" for ' + name +
      " matches more than one course (" + options.join(", ") + "). Type the full course name.";
  }

  function parseStudentCsv(text) {
    var errors = [];
    var students = [];
    var notes = [];
    var questions = [];
    var raw = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    var lines = raw.split("\n");
    var rows = [];
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].trim()) rows.push({ line: lines[i].trim(), number: i + 1 });
    }
    if (rows.length === 0) {
      errors.push({
        line: 0,
        message: "The import box is empty. Add a header and at least one student."
      });
      return emptyParse(errors);
    }

    var start = 0;
    if (isHeaderLine(rows[0].line)) start = 1;
    if (start >= rows.length) {
      errors.push({
        line: rows[0].number,
        message: "Add at least one student row under the header."
      });
      return emptyParse(errors);
    }

    var acceptedNames = {};
    for (var r = start; r < rows.length; r++) {
      var row = rows[r];
      var name = "";
      var gradeParsed = null;
      var waiverParsed = null;
      var choiceItems = [];
      var waiverNote = "";

      if (!lineHasSeparator(row.line)) {
        var loose = parseLooseLine(row.line);
        if (!loose) {
          errors.push({
            line: row.number,
            message: "Line " + row.number + ": This row is missing a name, grade, or PE waiver. Every student needs all three."
          });
          continue;
        }
        if (loose.badGrade) {
          errors.push({
            line: row.number,
            message: "Line " + row.number + ': Grade "' + loose.rawGrade + '" is not supported for ' + loose.name + ". Use 6, 7, or 8."
          });
          continue;
        }
        name = loose.name;
        gradeParsed = loose.grade;
        waiverParsed = loose.waiver;
        choiceItems = loose.choices;
        if (waiverParsed.assumed) {
          waiverNote = "No PE waiver was written for " + name + ", so this student still takes PE.";
        }
      } else {
        var cells = splitFields(row.line);
        name = cells.length > 0 ? String(cells[0] || "").trim() : "";
        var gradeCell = cells.length > 1 ? cells[1] : "";
        var waiverCell = cells.length > 2 ? cells[2] : "";
        if (!name || cells.length < 3 || String(gradeCell).trim() === "") {
          errors.push({
            line: row.number,
            message: "Line " + row.number + ": This row is missing a name, grade, or PE waiver. Every student needs all three."
          });
          continue;
        }
        gradeParsed = parseGrade(gradeCell);
        if (!String(waiverCell).trim()) {
          waiverParsed = { ok: true, waiver: false, blank: true };
          waiverNote = "Read a blank PE waiver for " + name + " as No.";
        } else {
          waiverParsed = parseWaiverStrict(waiverCell);
        }
        choiceItems = takeCourseFields(cells.slice(3), gradeParsed && gradeParsed.grade);
      }

      if (!name) {
        errors.push({
          line: row.number,
          message: "Line " + row.number + ": This row is missing a name, grade, or PE waiver. Every student needs all three."
        });
        continue;
      }

      var nameKey = name.toLowerCase();
      if (acceptedNames[nameKey]) {
        errors.push({
          line: row.number,
          message: "Line " + row.number + ': Duplicate student name "' + name + '" (first used on line ' + acceptedNames[nameKey] + ")."
        });
        continue;
      }

      if (!gradeParsed || !gradeParsed.ok) {
        errors.push({
          line: row.number,
          message: "Line " + row.number + ': Grade "' + String(lineHasSeparator(row.line) ? splitFields(row.line)[1] : "").trim() + '" is not supported for ' + name + ". Use 6, 7, or 8."
        });
        continue;
      }

      if (!waiverParsed || !waiverParsed.ok) {
        var waiverText = lineHasSeparator(row.line) ? splitFields(row.line)[2] : "";
        errors.push({
          line: row.number,
          message: "Line " + row.number + ': PE Waiver for ' + name + ' must be Yes or No, not "' + String(waiverText || "").trim() + '".'
        });
        continue;
      }

      var resolved = [];
      var pending = [];
      var rowNotes = [];
      var hard = false;
      if (waiverNote) rowNotes.push(waiverNote);
      for (var c = 0; c < choiceItems.length; c++) {
        var item = choiceItems[c];
        var match = item.match;
        if (!match || (match.ok && !match.course)) continue;
        if (match.kind === "ambiguous") {
          pending.push({ typed: item.typed, options: match.options.slice() });
          continue;
        }
        if (!match.ok) {
          hard = true;
          errors.push({
            line: row.number,
            message: match.kind === "ineligible"
              ? "Line " + row.number + ': "' + match.course + '" is not offered to grade ' + gradeParsed.grade + " for " + name + "."
              : "Line " + row.number + ': Unknown course "' + item.typed + '" for ' + name + ". Check the spelling against the course list."
          });
          continue;
        }
        if (resolved.indexOf(match.course) !== -1) {
          hard = true;
          errors.push({
            line: row.number,
            message: "Line " + row.number + ': "' + match.course + '" is listed more than once for ' + name + "."
          });
          continue;
        }
        resolved.push(match.course);
        if (match.note) rowNotes.push(match.note);
      }
      if (hard) continue;

      if (pending.length) {
        var question = {
          id: "line-" + row.number,
          line: row.number,
          name: name,
          grade: gradeParsed.grade,
          peWaiver: waiverParsed.waiver,
          resolved: resolved,
          pending: pending,
          notes: rowNotes
        };
        questions.push(question);
        for (var p = 0; p < pending.length; p++) {
          errors.push({
            line: row.number,
            questionId: question.id,
            message: ambiguousMessage(row.number, name, pending[p].typed, pending[p].options)
          });
        }
        acceptedNames[nameKey] = row.number;
        continue;
      }

      for (var n = 0; n < rowNotes.length; n++) {
        notes.push({ line: row.number, message: rowNotes[n] });
      }
      acceptedNames[nameKey] = row.number;
      students.push({
        name: name,
        grade: gradeParsed.grade,
        peWaiver: waiverParsed.waiver,
        rankings: resolved
      });
    }

    return { students: students, errors: errors, notes: notes, questions: questions };
  }

  function answerImportQuestion(question, course) {
    if (!question || !question.pending || !question.pending.length) {
      return { ok: false, error: "Nothing left to choose." };
    }
    var problem = question.pending[0];
    var options = problem.options || [];
    if (options.indexOf(course) === -1) {
      return { ok: false, error: "That is not one of the choices." };
    }
    var resolved = (question.resolved || []).slice();
    if (resolved.indexOf(course) !== -1) {
      return { ok: false, error: course + " is already one of this student's choices." };
    }
    resolved.push(course);
    var pending = question.pending.slice(1);
    var notes = (question.notes || []).slice();
    notes.push('Read "' + problem.typed + '" as ' + course + ".");
    var updated = {
      id: question.id,
      line: question.line,
      name: question.name,
      grade: question.grade,
      peWaiver: question.peWaiver,
      resolved: resolved,
      pending: pending,
      notes: notes
    };
    if (pending.length === 0) {
      return {
        ok: true,
        done: true,
        student: {
          name: question.name,
          grade: question.grade,
          peWaiver: question.peWaiver,
          rankings: resolved
        },
        notes: notes,
        question: updated
      };
    }
    return { ok: true, done: false, question: updated, notes: notes };
  }

  function formatImportReport(errors, importedCount) {
    var problems = errors || [];
    var count = importedCount || 0;
    var html = "";
    if (count > 0 && problems.length === 0) {
      html += '<div class="success"><strong>Import successful.</strong> ' + count +
        " student" + (count === 1 ? "" : "s") + " imported. No problems found.</div>";
    } else if (count > 0) {
      html += '<div class="success"><strong>' + count + " student" + (count === 1 ? "" : "s") +
        " imported.</strong> The rows listed below were skipped.</div>";
    }
    if (problems.length > 0) {
      var items = problems.map(function (problem) {
        return "<li>" + escapeHtml(problem.message) + "</li>";
      }).join("");
      html += '<div class="warning"><strong>Import problems (' + problems.length +
        "):</strong><ul>" + items + "</ul>Those rows were not scheduled. Fix them and try again. The importer does not guess course names.</div>";
    }
    return html;
  }

  function cloneSections(sections) {
    var copy = {};
    var courses = Object.keys(sections || {});
    for (var i = 0; i < courses.length; i++) {
      var course = courses[i];
      copy[course] = sections[course].map(function (section) {
        return {
          id: section.id,
          course: section.course,
          period: section.period,
          teacher: section.teacher,
          seats: section.seats,
          capacity: section.capacity,
          priority: section.priority || 0
        };
      });
    }
    return copy;
  }

  function findSection(sections, sectionId) {
    var courses = Object.keys(sections || {});
    for (var i = 0; i < courses.length; i++) {
      var list = sections[courses[i]];
      for (var s = 0; s < list.length; s++) {
        if (list[s].id === sectionId) return list[s];
      }
    }
    return null;
  }

  function releaseSeat(sections, item) {
    if (!item || !item.sectionId) return;
    var section = findSection(sections, item.sectionId);
    if (section && section.seats < section.capacity) section.seats += 1;
  }

  function takeSeat(sections, course, period, preferredSectionId) {
    var list = sections[course];
    if (!list) return null;
    var options = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].period === period && list[i].seats > 0 &&
          (!preferredSectionId || list[i].id === preferredSectionId)) options.push(list[i]);
    }
    if (options.length === 0) return null;
    options.sort(compareOpenSections);
    var chosen = options[0];
    chosen.seats -= 1;
    return { course: course, teacher: chosen.teacher, sectionId: chosen.id };
  }

  function commitSeats(live, draft) {
    var courses = Object.keys(live || {});
    for (var i = 0; i < courses.length; i++) {
      var course = courses[i];
      var byId = {};
      var draftList = draft[course] || [];
      for (var d = 0; d < draftList.length; d++) byId[draftList[d].id] = draftList[d];
      var liveList = live[course];
      for (var s = 0; s < liveList.length; s++) {
        if (byId[liveList[s].id]) liveList[s].seats = byId[liveList[s].id].seats;
      }
    }
  }

  function syncElectiveLists(result) {
    var placed = {};
    for (var period = 1; period <= getPeriodCount(); period++) {
      if (result.schedule[period]) placed[result.schedule[period].course] = true;
    }
    var received = [];
    var missed = [];
    var rankings = result.student.rankings || [];
    for (var i = 0; i < rankings.length; i++) {
      if (!rankings[i]) continue;
      if (placed[rankings[i]]) received.push({ course: rankings[i], rank: i + 1 });
      else missed.push({ course: rankings[i], rank: i + 1 });
    }
    result.receivedElectives = received;
    result.missedElectives = missed;
  }

  function readOverrideCourse(coursesByPeriod, period) {
    if (Array.isArray(coursesByPeriod)) return coursesByPeriod[period];
    if (!coursesByPeriod) return "";
    if (coursesByPeriod[period] != null) return coursesByPeriod[period];
    if (coursesByPeriod[String(period)] != null) return coursesByPeriod[String(period)];
    return "";
  }

  function applyManualOverride(result, coursesByPeriod, sections, options) {
    if (!result || !result.student) return { ok: false, error: "Choose a student first." };
    if (!sections) return { ok: false, error: "Generate a schedule before saving a manual change." };
    var settings = options || {};
    var allowRuleExceptions = settings.allowRuleExceptions === true;

    var courses = [];
    for (var period = 1; period <= getPeriodCount(); period++) {
      courses.push(String(readOverrideCourse(coursesByPeriod, period) || "").trim());
    }
    for (var p = 0; p < courses.length; p++) {
      if (!courses[p]) {
        return { ok: false, error: "Period " + (p + 1) + " is empty. Choose a class for every period." };
      }
    }

    var families = {};
    var duplicateFamilies = [];
    for (var f = 0; f < courses.length; f++) {
      var family = subjectFamily(courses[f]);
      if (families[family]) {
        if (duplicateFamilies.indexOf(family) === -1) duplicateFamilies.push(family);
        if (!allowRuleExceptions) {
          return {
            ok: false,
            error: "Duplicate schedule problem: " + courses[f] + " repeats the same subject as another period."
          };
        }
      }
      families[family] = true;
    }

    var needed = requiredFamilies(result.student);
    var missingRequired = [];
    for (var n = 0; n < needed.length; n++) {
      if (!families[needed[n]]) {
        missingRequired.push(needed[n]);
        if (!allowRuleExceptions) {
          return { ok: false, error: "Cannot remove required class: " + needed[n] + "." };
        }
      }
    }

    var draft = cloneSections(sections);
    for (var rel = 1; rel <= getPeriodCount(); rel++) releaseSeat(draft, result.schedule[rel]);

    var newSchedule = {};
    for (var place = 1; place <= getPeriodCount(); place++) {
      var course = courses[place - 1];
      if (!draft[course] || draft[course].length === 0) {
        return { ok: false, error: course + " is not on the master schedule." };
      }
      var offered = false;
      for (var s = 0; s < draft[course].length; s++) {
        if (draft[course][s].period === place) offered = true;
      }
      if (!offered) {
        return { ok: false, error: course + " is not offered in Period " + place + "." };
      }
      var preferredSectionId = readOverrideCourse(settings.sectionIdsByPeriod, place);
      var taken = takeSeat(draft, course, place, preferredSectionId);
      if (!taken) {
        return { ok: false, error: "No open seat in Period " + place + " for " + course + "." };
      }
      newSchedule[place] = taken;
    }

    commitSeats(sections, draft);
    result.schedule = newSchedule;
    result.manual = true;
    result.complete = true;
    result.status = "scheduled";
    result.notes = [];
    result.reasons = [];
    result.manualWarnings = [];
    if (duplicateFamilies.length) {
      result.manualWarnings.push("Duplicate subject families: " + duplicateFamilies.join(", ") + ".");
    }
    if (missingRequired.length) {
      result.manualWarnings.push("Required subjects not present: " + missingRequired.join(", ") + ".");
    }
    syncElectiveLists(result);
    return { ok: true, warnings: result.manualWarnings.slice() };
  }

  function copySchedule(schedule) {
    var copy = {};
    for (var period = 1; period <= getPeriodCount(); period++) {
      var item = schedule ? schedule[period] : null;
      copy[period] = item ? { course: item.course, teacher: item.teacher, sectionId: item.sectionId } : null;
    }
    return copy;
  }

  function scheduleHasCourse(schedule, course) {
    for (var period = 1; period <= getPeriodCount(); period++) {
      if (schedule[period] && schedule[period].course === course) return true;
    }
    return false;
  }

  function familiesUnique(schedule) {
    var seen = {};
    for (var period = 1; period <= getPeriodCount(); period++) {
      if (!schedule[period]) continue;
      var family = subjectFamily(schedule[period].course);
      if (seen[family]) return false;
      seen[family] = true;
    }
    return true;
  }

  function requiredPreserved(student, before, after) {
    var needed = requiredFamilies(student);
    for (var i = 0; i < needed.length; i++) {
      if (scheduleHasFamily(before, needed[i]) && !scheduleHasFamily(after, needed[i])) return false;
    }
    return true;
  }

  function seatsInBounds(sections) {
    var courses = Object.keys(sections || {});
    for (var i = 0; i < courses.length; i++) {
      var list = sections[courses[i]];
      for (var s = 0; s < list.length; s++) {
        if (list[s].seats < 0 || list[s].seats > list[s].capacity) return false;
      }
    }
    return true;
  }

  function findTeacherSection(sections, teacher, period) {
    var courses = Object.keys(sections || {});
    for (var i = 0; i < courses.length; i++) {
      var list = sections[courses[i]];
      for (var s = 0; s < list.length; s++) {
        if (list[s].teacher === teacher && Number(list[s].period) === Number(period)) return list[s];
      }
    }
    return null;
  }

  function openSeatsInPeriod(sections, course, period) {
    var list = sections && sections[course] ? sections[course] : [];
    var total = 0;
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].period) === Number(period)) total += list[i].seats;
    }
    return total;
  }

  function choiceBlockReason(course, takenCourses, sections, heldCourses, grade) {
    var taken = takenCourses || [];
    var held = {};
    for (var h = 0; h < (heldCourses || []).length; h++) held[heldCourses[h]] = true;
    if (grade != null && !isConfiguredRequest(course, null, grade)) return "Not offered to grade " + grade;
    var family = subjectFamily(course);
    for (var i = 0; i < taken.length; i++) {
      if (taken[i] === course) return "Already picked";
      if (subjectFamily(taken[i]) === family) return "Already have " + family;
    }
    if (sections && sections[course] && !held[course]) {
      var open = false;
      for (var s = 0; s < sections[course].length; s++) {
        if (sections[course][s].seats > 0) open = true;
      }
      if (!open) return "No seats left";
    }
    return "";
  }

  function periodBlockReason(course, period, student, proposed, sections, savedSchedule) {
    var others = [];
    for (var p = 1; p <= getPeriodCount(); p++) {
      if (p === Number(period)) continue;
      if (proposed && proposed[p]) others.push({ period: p, course: proposed[p] });
    }
    var family = subjectFamily(course);
    for (var i = 0; i < others.length; i++) {
      if (subjectFamily(others[i].course) === family) {
        return "Already have " + family + " in Period " + others[i].period;
      }
    }
    var present = {};
    present[family] = true;
    for (var o = 0; o < others.length; o++) present[subjectFamily(others[o].course)] = true;
    var needed = requiredFamilies(student || { peWaiver: false });
    for (var n = 0; n < needed.length; n++) {
      if (!present[needed[n]]) return "Can't drop " + needed[n];
    }
    var offered = false;
    var list = sections && sections[course] ? sections[course] : [];
    for (var s = 0; s < list.length; s++) {
      if (Number(list[s].period) === Number(period)) offered = true;
    }
    if (!offered) {
      var seenTeachers = {};
      for (var t = 0; t < list.length; t++) {
        var teacher = list[t].teacher;
        if (seenTeachers[teacher]) continue;
        seenTeachers[teacher] = true;
        var busy = findTeacherSection(sections, teacher, period);
        if (busy && busy.course !== course) {
          return teacher + " already teaches " + busy.course + " this period";
        }
      }
      return "Not offered in Period " + period;
    }
    if (savedSchedule && savedSchedule[period] && savedSchedule[period].course === course) return "";
    if (openSeatsInPeriod(sections, course, period) <= 0) return "No seats left";
    return "";
  }

  function periodOptions(period, student, proposed, sections, savedSchedule) {
    var courses = allScheduleOptions();
    var list = [];
    for (var i = 0; i < courses.length; i++) {
      var reason = periodBlockReason(courses[i], period, student, proposed, sections, savedSchedule);
      list.push({ course: courses[i], enabled: !reason, reason: reason });
    }
    return list;
  }

  function cloneResultForTrial(result) {
    return {
      student: result.student,
      schedule: copySchedule(result.schedule),
      notes: (result.notes || []).slice(),
      reasons: (result.reasons || []).slice(),
      receivedElectives: [],
      missedElectives: [],
      manual: !!result.manual,
      complete: result.complete !== false,
      status: result.status || "scheduled",
      flaggedForAdmin: !!result.flaggedForAdmin
    };
  }

  function replacedSchedule(schedule, period, course) {
    var copy = copySchedule(schedule);
    copy[period] = course ? { course: course, teacher: "", sectionId: "" } : null;
    return copy;
  }

  function canPlaceCourse(result, sections, period, course) {
    var schedule = result.schedule || {};
    if (schedule[period] && schedule[period].course === course) return false;
    for (var p = 1; p <= getPeriodCount(); p++) {
      if (p === Number(period)) continue;
      if (schedule[p] && subjectFamily(schedule[p].course) === subjectFamily(course)) return false;
    }
    var occupant = schedule[period];
    if (occupant && !requiredPreserved(result.student, schedule, replacedSchedule(schedule, period, course))) return false;
    var draft = cloneSections(sections);
    if (occupant) releaseSeat(draft, occupant);
    return openSeatsInPeriod(draft, course, period) > 0;
  }

  function finishAppliedSchedule(result, schedule) {
    var reasons = collectReasons(result.student, schedule);
    if (result.flaggedForAdmin) {
      var flagNote = "Flagged for an admin to review.";
      if (reasons.indexOf(flagNote) === -1) reasons.push(flagNote);
    }
    result.schedule = schedule;
    result.complete = reasons.length === 0;
    result.status = result.complete ? "scheduled" : "partial";
    result.notes = reasons;
    result.reasons = reasons.slice();
    result.manual = true;
    syncElectiveLists(result);
  }

  function applySuggestion(result, sections, suggestion) {
    if (!result || !result.schedule || !suggestion) return { ok: false, error: "No fix to apply." };
    if (suggestion.kind === "flag") {
      var draft = cloneSections(sections);
      var schedule = copySchedule(result.schedule);
      var clearPeriods = suggestion.clearPeriods || [];
      for (var i = 0; i < clearPeriods.length; i++) {
        var period = clearPeriods[i];
        if (!schedule[period]) continue;
        if (!requiredPreserved(result.student, schedule, replacedSchedule(schedule, period, null))) {
          return { ok: false, error: "Clearing that period would drop a required class." };
        }
      }
      for (var c = 0; c < clearPeriods.length; c++) {
        if (schedule[clearPeriods[c]]) releaseSeat(draft, schedule[clearPeriods[c]]);
        schedule[clearPeriods[c]] = null;
      }
      if (!familiesUnique(schedule) || !seatsInBounds(draft)) {
        return { ok: false, error: "That would break the schedule." };
      }
      commitSeats(sections, draft);
      result.flaggedForAdmin = true;
      finishAppliedSchedule(result, schedule);
      return { ok: true };
    }

    var draftSections = cloneSections(sections);
    var next = copySchedule(result.schedule);
    if (suggestion.kind === "place") {
      var occupant = next[suggestion.period];
      if (occupant) releaseSeat(draftSections, occupant);
      var taken = takeSeat(draftSections, suggestion.course, suggestion.period);
      if (!taken) return { ok: false, error: "That seat is gone." };
      next[suggestion.period] = taken;
    } else if (suggestion.kind === "swap") {
      var left = next[suggestion.period];
      var right = next[suggestion.otherPeriod];
      if (!left || !right) return { ok: false, error: "Nothing to swap." };
      releaseSeat(draftSections, left);
      releaseSeat(draftSections, right);
      var movedRight = takeSeat(draftSections, right.course, suggestion.period);
      var movedLeft = takeSeat(draftSections, left.course, suggestion.otherPeriod);
      if (!movedRight || !movedLeft) return { ok: false, error: "Those classes cannot swap." };
      next[suggestion.period] = movedRight;
      next[suggestion.otherPeriod] = movedLeft;
    } else {
      return { ok: false, error: "Unknown fix." };
    }
    if (!familiesUnique(next)) return { ok: false, error: "That would repeat a subject." };
    if (!requiredPreserved(result.student, result.schedule, next)) {
      return { ok: false, error: "That would drop a required class." };
    }
    if (!seatsInBounds(draftSections)) return { ok: false, error: "That would overfill a class." };
    commitSeats(sections, draftSections);
    finishAppliedSchedule(result, next);
    return { ok: true };
  }

  function proposalNeedsFixes(result, proposal, sections) {
    if (!proposal) return result.complete === false;
    for (var period = 1; period <= getPeriodCount(); period++) {
      var wanted = proposal[period] || "";
      var current = result.schedule[period] ? result.schedule[period].course : "";
      if (wanted === current) continue;
      if (!wanted) return true;
      if (periodBlockReason(wanted, period, result.student, proposal, sections, result.schedule)) return true;
    }
    return result.complete === false;
  }

  function suggestFixes(result, sections, proposal) {
    if (!result || !result.student || !result.schedule || !sections) return [];
    if (proposal && !proposalNeedsFixes(result, proposal, sections)) return [];
    if (!proposal && result.complete !== false) return [];

    var ideas = [];
    function add(suggestion) {
      if (ideas.length >= 3) return;
      for (var i = 0; i < ideas.length; i++) {
        if (ideas[i].id === suggestion.id || ideas[i].label === suggestion.label) return;
      }
      var trial = cloneResultForTrial(result);
      var draft = cloneSections(sections);
      var outcome = applySuggestion(trial, draft, suggestion);
      if (!outcome.ok) return;
      if (!familiesUnique(trial.schedule) || !seatsInBounds(draft)) return;
      if (suggestion.kind !== "flag" && !requiredPreserved(result.student, result.schedule, trial.schedule)) return;
      ideas.push({
        id: suggestion.id,
        kind: suggestion.kind,
        label: suggestion.label,
        period: suggestion.period,
        otherPeriod: suggestion.otherPeriod,
        course: suggestion.course,
        clearPeriods: suggestion.clearPeriods
      });
    }

    var rankings = result.student.rankings || [];
    for (var r = 0; r < rankings.length; r++) {
      var wanted = rankings[r];
      if (!wanted || scheduleHasCourse(result.schedule, wanted)) continue;
      for (var period = 1; period <= getPeriodCount(); period++) {
        if (!canPlaceCourse(result, sections, period, wanted)) continue;
        add({
          kind: "place",
          id: "choice-" + (r + 1) + "-" + period,
          period: period,
          course: wanted,
          label: "Give their #" + (r + 1) + " choice, " + wanted + ", instead"
        });
        break;
      }
    }

    var missing = requiredCoursesForGrade(result.student);
    for (var m = 0; m < missing.length; m++) {
      if (scheduleHasFamily(result.schedule, subjectFamily(missing[m]))) continue;
      for (var mp = 1; mp <= getPeriodCount(); mp++) {
        if (!canPlaceCourse(result, sections, mp, missing[m])) continue;
        add({
          kind: "place",
          id: "required-" + missing[m] + "-" + mp,
          period: mp,
          course: missing[m],
          label: "Move to " + missing[m] + " in Period " + mp + " (seats open)"
        });
      }
    }

    var backups = backupCourseList();
    for (var ep = 1; ep <= getPeriodCount(); ep++) {
      if (result.schedule[ep]) continue;
      for (var bi = 0; bi < backups.length; bi++) {
        if (!canPlaceCourse(result, sections, ep, backups[bi])) continue;
        add({
          kind: "place",
          id: "fill-" + ep + "-" + backups[bi],
          period: ep,
          course: backups[bi],
          label: "Put " + backups[bi] + " in Period " + ep + " (seats open)"
        });
      }
    }

    if (proposal) {
      for (var pp = 1; pp <= getPeriodCount(); pp++) {
        var asked = proposal[pp];
        if (!asked) continue;
        if (!periodBlockReason(asked, pp, result.student, proposal, sections, result.schedule)) continue;
        for (var qq = 1; qq <= getPeriodCount(); qq++) {
          if (qq === pp) continue;
          if (!canPlaceCourse(result, sections, qq, asked)) continue;
          add({
            kind: "place",
            id: "move-" + asked + "-" + qq,
            period: qq,
            course: asked,
            label: "Move to " + asked + " in Period " + qq + " (seats open)"
          });
        }
      }
      var holes = [];
      for (var hole = 1; hole <= getPeriodCount(); hole++) {
        if (!proposal[hole] && result.schedule[hole]) holes.push(hole);
      }
      for (var h = 0; h < holes.length; h++) {
        for (var b = 0; b < backups.length; b++) {
          if (!canPlaceCourse(result, sections, holes[h], backups[b])) continue;
          add({
            kind: "place",
            id: "fill-" + holes[h] + "-" + backups[b],
            period: holes[h],
            course: backups[b],
            label: "Put " + backups[b] + " in Period " + holes[h] + " (seats open)"
          });
        }
      }
    }

    for (var a = 1; a <= getPeriodCount(); a++) {
      for (var b = a + 1; b <= getPeriodCount(); b++) {
        if (!result.schedule[a] || !result.schedule[b]) continue;
        var protectedA = requiredFamilies(result.student).indexOf(subjectFamily(result.schedule[a].course)) !== -1;
        var protectedB = requiredFamilies(result.student).indexOf(subjectFamily(result.schedule[b].course)) !== -1;
        if (protectedA && protectedB) continue;
        add({
          kind: "swap",
          id: "swap-" + a + "-" + b,
          period: a,
          otherPeriod: b,
          label: "Swap Period " + a + " and Period " + b
        });
        a = getPeriodCount() + 1;
        break;
      }
    }

    var flag = null;
    var clearPeriods = [];
    if (proposal) {
      for (var c = 1; c <= getPeriodCount(); c++) {
        if (!proposal[c] && result.schedule[c]) clearPeriods.push(c);
      }
    }
    var flagSuggestion = {
      kind: "flag",
      id: "flag-admin",
      label: "Keep as partial and flag for admin",
      clearPeriods: clearPeriods
    };
    if (!result.flaggedForAdmin) {
      var trial = cloneResultForTrial(result);
      var draft = cloneSections(sections);
      if (applySuggestion(trial, draft, flagSuggestion).ok && familiesUnique(trial.schedule) && seatsInBounds(draft)) {
        flag = {
          id: "flag-admin",
          kind: "flag",
          label: "Keep as partial and flag for admin",
          clearPeriods: clearPeriods.slice()
        };
      }
    }

    var list = ideas.slice(0, flag ? 3 : 4);
    if (flag) list.push(flag);
    if (list.length > 4) list = list.slice(0, 4);
    return list;
  }

  function allScheduleOptions() {
    var options = getCoreClassBank().map(function (course) { return course.name; }).concat(getRequestCourses());
    return options.filter(function (course, index) { return options.indexOf(course) === index; });
  }

  function createScheduleHtml(result) {
    var student = result.student || { name: "Student", grade: "", rankings: [], peWaiver: false };
    var lunchAfter = getLunchAfterPeriod(student.grade);
    var rankings = Array.isArray(student.rankings) ? student.rankings : [];
    var rankingHtml = "";
    for (var i = 0; i < rankings.length; i++) {
      if (!rankings[i]) continue;
      rankingHtml += '<span class="pill">#' + (i + 1) + ": " + escapeHtml(rankings[i]) + "</span>";
    }

    var rows = "";
    for (var period = 1; period <= getPeriodCount(); period++) {
      var item = result.schedule ? result.schedule[period] : null;
      var course = item && item.course ? item.course : "Not scheduled";
      var teacher = item && item.teacher ? item.teacher : "—";
      rows += "<tr><td>Period " + period + "</td><td>" + escapeHtml(course) + "</td><td>" + escapeHtml(teacher) + "</td></tr>";
      if (period === lunchAfter) {
        rows += '<tr class="lunch-row"><td colspan="3">Lunch Break After Period ' + lunchAfter + "</td></tr>";
      }
    }

    var receivedList = result.receivedElectives || [];
    var received = receivedList.length
      ? receivedList.map(function (entry) {
          var good = entry.rank <= 2 || entry.rank === "Backup";
          return '<span class="' + (good ? "rank-good" : "rank-low") + '">' +
            escapeHtml(entry.course) + " (#" + escapeHtml(entry.rank) + ")</span>";
        }).join(", ")
      : "No requested courses placed";

    var missedList = result.missedElectives || [];
    var missed = missedList.length
      ? missedList.map(function (entry) {
          return escapeHtml(entry.course) + " (#" + escapeHtml(entry.rank) + ")";
        }).join(", ")
      : "None";

    var reasonText = (result.notes || []).map(escapeHtml).join(" ");
    var partial = result.complete === false
      ? '<div class="warning"><strong>Partial schedule:</strong> This student is not fully scheduled. ' + reasonText + "</div>"
      : "";
    var manualEdit = result.manual
      ? '<div class="warning"><strong>Manual schedule change:</strong> This edit updated the student schedule and section seat counts. It does not re-run or reconcile other students’ schedules; review related schedules, rosters, and exports.' +
        ((result.manualWarnings || []).length
          ? "<ul>" + result.manualWarnings.map(function (warning) { return "<li>" + escapeHtml(warning) + "</li>"; }).join("") + "</ul>"
          : "") +
        "</div>"
      : "";

    var titleExtra = (student.peWaiver ? " | PE Waiver Recorded" : "") +
      (result.manual ? " | Manually Edited" : "") +
      (result.complete === false ? " | Partial Schedule" : "") +
      (result.flaggedForAdmin ? " | Flagged for admin" : "");

    return '<div class="schedule-card">' +
      '<div class="schedule-title">' + escapeHtml(student.name) + " | Rising Grade " + escapeHtml(student.grade) + titleExtra + "</div>" +
      '<div style="padding:14px;">' +
      partial +
      manualEdit +
      '<div class="small"><strong>Original Ranked Requests:</strong><br>' + rankingHtml + "</div>" +
      "<table><tr><th>Time</th><th>Assigned Class</th><th>Teacher</th></tr>" + rows + "</table>" +
      '<p class="small"><strong>Requested Courses Received:</strong> ' + received +
      "<br><strong>Requested Courses Not Placed:</strong> " + missed + "</p>" +
      fixHtml(result) +
      "</div></div>";
  }

  function fixHtml(result) {
    var suggestions = result.suggestions || [];
    if (!suggestions.length) return "";
    var html = "<div class='note'><strong>Try a fix:</strong><br>";
    for (var i = 0; i < suggestions.length; i++) {
      html += "<button type='button' class='secondary fix-suggestion' data-result-index='" +
        escapeHtml(result._index) + "' data-fix-id='" + escapeHtml(suggestions[i].id) + "'>" +
        escapeHtml(suggestions[i].label) + "</button>";
    }
    return html + "</div>";
  }

  function createSummaryHtml(results, modeName, warnings) {
    var list = results || [];
    var firstChoice = 0;
    var anyElective = 0;
    var partialCount = 0;
    for (var i = 0; i < list.length; i++) {
      var result = list[i];
      if (result.complete === false) partialCount += 1;
      var received = result.receivedElectives || [];
      if (received.some(function (entry) { return entry.rank === 1; })) firstChoice += 1;
      if (received.length > 0) anyElective += 1;
    }
    var html = '<div class="grid grid-3">' +
      '<div class="stat"><strong>' + list.length + "</strong>Students Scheduled</div>" +
      '<div class="stat"><strong>' + firstChoice + "</strong>Received 1st Choice</div>" +
      '<div class="stat"><strong>' + anyElective + "</strong>Received Requested Course</div>" +
      "</div>" +
      '<div class="success"><strong>' + escapeHtml(modeName || "Schedules") +
      ":</strong> Core classes were placed first, then PE if required, then electives.</div>";
    if (partialCount > 0) {
      html += '<div class="warning"><strong>' + partialCount + " student" + (partialCount === 1 ? "" : "s") +
        "</strong> could not be fully scheduled. Each one is marked Partial Schedule, and the card explains why.</div>";
    }
    if (warnings && warnings.length > 0) {
      html += '<div class="note"><strong>Teacher names:</strong> ' + warnings.length +
        " section" + (warnings.length === 1 ? "" : "s") +
        " could not be offered at the usual time because that teacher was already teaching another class. No teacher is booked twice.</div>";
    }
    return html;
  }

  return {
    academicCompetitionCourses: academicCompetitionCourses,
    electiveCourses: electiveCourses,
    allRequestCourses: allRequestCourses,
      assistantTeachers: ASSISTANT_TEACHERS,
    getRequestCourses: getRequestCourses,
    isRequestAvailableForGrade: isRequestAvailableForGrade,
    getCoreClassBank: getCoreClassBank,
    setCoreClassBank: setCoreClassBank,
    getCustomCourses: getCustomCourses,
    setCustomCourses: setCustomCourses,
    getElectiveClassBank: getElectiveClassBank,
    setElectiveClassBank: setElectiveClassBank,
    getClassBankConfiguration: getClassBankConfiguration,
    getSchoolRules: getSchoolRules,
    getPeriodCount: getPeriodCount,
    setSchoolRules: setSchoolRules,
    createClassBankBackup: createClassBankBackup,
    parseClassBankBackup: parseClassBankBackup,
    restoreClassBankBackup: restoreClassBankBackup,
    setClassBanks: setClassBanks,
    SCHEDULE_DEFAULTS: SCHEDULE_DEFAULTS,
    defaultTeacherNames: defaultTeacherNames,
    buildMasterSchedule: buildMasterSchedule,
    generateSchedules: generateSchedules,
    scheduleSchool: scheduleSchool,
    validateSchool: validateSchool,
    buildMasterList: buildMasterList,
    buildStudentSchedule: buildStudentSchedule,
    createDemoStudents: createDemoStudents,
    parseStudentCsv: parseStudentCsv,
    answerImportQuestion: answerImportQuestion,
    searchCourses: searchCourses,
    formatImportReport: formatImportReport,
    applyManualOverride: applyManualOverride,
    createScheduleHtml: createScheduleHtml,
    createSummaryHtml: createSummaryHtml,
    escapeHtml: escapeHtml,
    allScheduleOptions: allScheduleOptions,
    subjectFamily: subjectFamily,
    isBackupEligible: isBackupEligible,
    isCompetitionCourse: isCompetitionCourse,
    requiredCoursesForGrade: requiredCoursesForGrade,
    getLunchAfterPeriod: getLunchAfterPeriod,
    classifyCourse: classifyCourse,
    choiceBlockReason: choiceBlockReason,
    periodBlockReason: periodBlockReason,
    periodOptions: periodOptions,
    suggestFixes: suggestFixes,
    applySuggestion: applySuggestion
  };
});
