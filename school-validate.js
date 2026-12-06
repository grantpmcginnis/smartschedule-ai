/*
 * Checks a school file before the scheduler uses it.
 * Errors name the field and the fix, in plain English.
 * The browser and the Node tests both load this file. It does not
 * build schedules and it does not use the network.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SchoolValidate = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CONSTRAINTS = [
    "oneClassPerPeriod",
    "respectSectionCapacity",
    "teacherNotDoubleBooked",
    "oneClassPerSubject",
    "advancedOnlyWhenRequested"
  ];

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function wholeNumber(value) {
    return typeof value === "number" && Number.isInteger(value);
  }

  function validateSchool(data) {
    var errors = [];

    function fail(message) {
      errors.push(message);
    }

    if (!isPlainObject(data)) {
      return {
        ok: false,
        errors: ["The school file must be an object with periods, courses, and rules. Got " + (data == null ? "nothing" : typeof data) + "."]
      };
    }

    var periods = data.periods;
    if (!Array.isArray(periods)) {
      fail("periods must be a list of 1 to 10 periods; got " + (periods == null ? "nothing" : typeof periods) + ". Set periods to a list such as [1, 2, 3, 4, 5, 6, 7].");
    } else if (periods.length < 1 || periods.length > 10) {
      fail("periods must be a list of 1 to 10 periods; got " + periods.length);
    } else {
      var seenPeriod = {};
      var gap = false;
      for (var p = 0; p < periods.length; p++) {
        var period = periods[p];
        if (!wholeNumber(period) || period < 1 || period > 10) {
          fail("periods must be period numbers from 1 to 10; got " + String(period) + ". Remove that entry.");
          gap = true;
        } else if (seenPeriod[period]) {
          fail("periods lists period " + period + " twice. Remove the duplicate.");
          gap = true;
        } else if (period !== p + 1) {
          gap = true;
        }
        seenPeriod[period] = true;
      }
      if (gap && errors.length === 0) {
        fail("periods must be a list of 1 to 10 periods, numbered from 1 with no gaps; got " + periods.join(", ") + ". Use 1 through " + periods.length + " in order.");
      } else if (gap) {
        var badOrder = false;
        for (var n = 0; n < periods.length; n++) {
          if (periods[n] !== n + 1) badOrder = true;
        }
        if (badOrder && periods.every(function (item) { return wholeNumber(item) && item >= 1 && item <= 10; })) {
          fail("periods must be numbered from 1 with no gaps; got " + periods.join(", ") + ". Use 1 through " + periods.length + " in order.");
        }
      }
    }

    var periodCount = Array.isArray(periods) ? periods.length : 0;
    var lastPeriod = periodCount > 0 ? periods[periodCount - 1] : 0;

    var grades = data.grades;
    if (!Array.isArray(grades) || grades.length < 1) {
      fail("grades must be a list of grade numbers, such as [6, 7, 8]; got " + (Array.isArray(grades) ? grades.length : "nothing") + ".");
      grades = [];
    } else {
      var seenGrade = {};
      for (var g = 0; g < grades.length; g++) {
        if (!wholeNumber(grades[g]) || grades[g] < 1 || grades[g] > 12) {
          fail("grades must be whole numbers from 1 to 12; got " + String(grades[g]) + ". Use middle-school grades such as 6, 7, and 8.");
        } else if (seenGrade[grades[g]]) {
          fail("grades lists grade " + grades[g] + " twice. Keep each grade once.");
        }
        seenGrade[grades[g]] = true;
      }
    }

    var lunch = data.lunchByGrade || (data.schoolRules && data.schoolRules.lunchAfterPeriodByGrade);
    if (!isPlainObject(lunch)) {
      fail("lunchByGrade must say which period lunch follows for each grade; got nothing. Example: { 6: 4, 7: 5, 8: 5 }.");
    } else if (periodCount > 1) {
      for (var lg = 0; lg < grades.length; lg++) {
        var grade = grades[lg];
        var lunchPeriod = lunch[grade];
        if (!wholeNumber(lunchPeriod) || lunchPeriod < 1 || lunchPeriod >= lastPeriod) {
          fail("lunchByGrade." + grade + " must be a period before the last one; got " + String(lunchPeriod) + ". Lunch follows a class period, so use 1 through " + (lastPeriod - 1) + ".");
        }
      }
    }

    if (data.rooms != null) {
      if (!Array.isArray(data.rooms)) {
        fail("rooms must be a list of { id, name } or left empty; got " + typeof data.rooms + ". Leave rooms null if this school has no room list.");
      } else {
        var roomIds = {};
        for (var r = 0; r < data.rooms.length; r++) {
          var room = data.rooms[r];
          if (!isPlainObject(room) || !String(room.id || "").trim() || !String(room.name || "").trim()) {
            fail("rooms[" + r + "] needs an id and a name. Example: { id: \"A1\", name: \"Room A1\" }.");
          } else if (roomIds[room.id]) {
            fail("rooms lists id \"" + room.id + "\" twice. Keep one entry per room.");
          } else {
            roomIds[room.id] = true;
          }
        }
      }
    }

    var caps = data.caps;
    if (!isPlainObject(caps)) {
      fail("caps must set core and pe seat counts; got nothing. Example: { core: 30, pe: 40 }.");
    } else {
      if (!wholeNumber(caps.core) || caps.core < 1 || caps.core > 1000) {
        fail("caps.core must be a whole number of seats from 1 to 1000; got " + String(caps.core) + ". Set caps.core to the core class size, such as 30.");
      }
      if (!wholeNumber(caps.pe) || caps.pe < 1 || caps.pe > 1000) {
        fail("caps.pe must be a whole number of seats from 1 to 1000; got " + String(caps.pe) + ". Set caps.pe to the PE class size, such as 40.");
      }
    }

    var subjects = data.coreSubjects;
    if (!Array.isArray(subjects) || subjects.length < 1) {
      fail("coreSubjects must list each required subject; got " + (Array.isArray(subjects) ? subjects.length : "nothing") + ". Add Math, ELA, History, Science, and PE, each with a section count.");
      subjects = [];
    }
    var subjectIds = {};
    for (var s = 0; s < subjects.length; s++) {
      var subject = subjects[s] || {};
      var label = subject.id ? "coreSubjects." + subject.id : "coreSubjects[" + s + "]";
      if (!String(subject.id || "").trim()) {
        fail(label + " needs an id such as \"Math\".");
      } else if (subjectIds[subject.id]) {
        fail("coreSubjects lists " + subject.id + " twice. Keep one entry per subject.");
      }
      subjectIds[subject.id] = true;
      if (!wholeNumber(subject.sectionsPerPeriod) || subject.sectionsPerPeriod < 1 || subject.sectionsPerPeriod > 6) {
        fail(label + ".sectionsPerPeriod must be a whole number from 1 to 6; got " + String(subject.sectionsPerPeriod) + ". That is how many sections of " + (subject.id || "that subject") + " meet in one period.");
      }
      if (!wholeNumber(subject.capacity) || subject.capacity < 1 || subject.capacity > 1000) {
        fail(label + ".capacity must be a whole number of seats from 1 to 1000; got " + String(subject.capacity) + ".");
      }
      if (subject.sectionsPerPeriodByGrade != null) {
        if (!isPlainObject(subject.sectionsPerPeriodByGrade)) {
          fail(label + ".sectionsPerPeriodByGrade must be grade numbers mapped to section counts, such as { 6: 2, 7: 2, 8: 2 }.");
        } else {
          for (var sg = 0; sg < grades.length; sg++) {
            var perGrade = subject.sectionsPerPeriodByGrade[grades[sg]];
            if (perGrade == null) {
              fail(label + ".sectionsPerPeriodByGrade is missing grade " + grades[sg] + ". Add a section count for every grade, or remove sectionsPerPeriodByGrade and use sectionsPerPeriod for all grades.");
            } else if (!wholeNumber(perGrade) || perGrade < 1 || perGrade > 6) {
              fail(label + ".sectionsPerPeriodByGrade." + grades[sg] + " must be a whole number from 1 to 6; got " + String(perGrade) + ".");
            }
          }
        }
      }
    }

    var teachers = data.placeholderTeachers;
    if (!teachers || !isPlainObject(teachers.core)) {
      fail("placeholderTeachers.core must name a teacher for each grade and core subject. Use placeholder names, not real people.");
    } else {
      for (var tg = 0; tg < grades.length; tg++) {
        var gradeTeachers = teachers.core[grades[tg]];
        if (!isPlainObject(gradeTeachers)) {
          fail("placeholderTeachers.core." + grades[tg] + " is missing. Add a primary name for each core subject in that grade.");
          continue;
        }
        for (var ts = 0; ts < subjects.length; ts++) {
          var subjectId = subjects[ts].id;
          if (!subjectId) continue;
          var pair = gradeTeachers[subjectId];
          var count = subjects[ts].sectionsPerPeriod;
          var byGrade = subjects[ts].sectionsPerPeriodByGrade;
          if (byGrade && byGrade[grades[tg]] != null) count = byGrade[grades[tg]];
          if (!pair || !String(pair.primary || "").trim()) {
            fail("placeholderTeachers.core." + grades[tg] + "." + subjectId + ".primary must be a placeholder teacher name. The scheduler uses it on the first section.");
          }
          if (count >= 2 && (!pair || !String(pair.assistant || "").trim())) {
            fail("placeholderTeachers.core." + grades[tg] + "." + subjectId + ".assistant must be a second placeholder name, because sectionsPerPeriod is " + count + ". Use one name when sectionsPerPeriod is 1.");
          }
        }
      }
    }

    var courses = data.courses;
    var courseIds = {};
    if (!Array.isArray(courses)) {
      fail("courses must be a list of electives; got nothing. Add each elective with an id, a level, and offeredThisYear.");
      courses = [];
    }
    for (var c = 0; c < courses.length; c++) {
      var course = courses[c] || {};
      var courseLabel = course.id ? "courses." + course.id : "courses[" + c + "]";
      if (!String(course.id || "").trim()) {
        fail(courseLabel + " needs an id. That id is the name the scheduler matches.");
      } else if (courseIds[course.id]) {
        fail("courses lists \"" + course.id + "\" twice. Keep one id per course.");
      }
      courseIds[course.id] = true;
      if (!wholeNumber(course.level) || course.level < 0 || course.level > 3) {
        fail(courseLabel + ".level must be 0, 1, 2, or 3; got " + String(course.level) + ". Use 0 when the class has no level number.");
      }
      if (typeof course.competition !== "boolean") {
        fail(courseLabel + ".competition must be true or false. True means the class is placed only when a student requests it.");
      }
      if (typeof course.offeredThisYear !== "boolean") {
        fail(courseLabel + ".offeredThisYear must be true or false. False hides the class from the student picker.");
      }
      if (!String(course.placeholderTeacher || course.sampleTeacher || "").trim()) {
        fail(courseLabel + " needs placeholderTeacher. Use a placeholder name, not a real person.");
      }
      if (course.prereq != null && course.prereq !== "") {
        if (typeof course.prereq !== "string") {
          fail(courseLabel + ".prereq must be another course id, or \"\". Got " + typeof course.prereq + ".");
        } else if (course.prereq === course.id) {
          fail(courseLabel + ".prereq points at itself. Name the earlier level, or leave prereq as \"\".");
        }
      }
      if (course.gifted != null && typeof course.gifted !== "boolean") {
        fail(courseLabel + ".gifted must be true or false. Set true only if this class counts as the required gifted elective.");
      }
      if (course.filler != null && typeof course.filler !== "boolean") {
        fail(courseLabel + ".filler must be true or false. False keeps the class out of the filler list.");
      }
    }
    for (var pc = 0; pc < courses.length; pc++) {
      var prereq = courses[pc] && courses[pc].prereq;
      if (prereq && typeof prereq === "string" && !courseIds[prereq]) {
        fail("courses." + courses[pc].id + ".prereq must name another course id; got \"" + prereq + "\". Fix the prereq or leave it blank.");
      }
    }

    function checkIdList(fieldName, list, competitionFlag) {
      if (!Array.isArray(list)) {
        fail(fieldName + " must be a list of course ids; got nothing.");
        return;
      }
      var seen = {};
      for (var i = 0; i < list.length; i++) {
        var id = list[i];
        if (!courseIds[id]) {
          fail(fieldName + " includes \"" + id + "\", which is not a courses[].id. Add the course or remove the id.");
        } else if (seen[id]) {
          fail(fieldName + " lists \"" + id + "\" twice. Keep each course once.");
        } else if (competitionFlag === true && courses.filter(function (item) { return item.id === id; })[0].competition !== true) {
          fail(fieldName + " includes \"" + id + "\", but that course has competition set to false. Set competition to true or move the id to electiveCourses.");
        } else if (competitionFlag === false && courses.filter(function (item) { return item.id === id; })[0].competition !== false) {
          fail(fieldName + " includes \"" + id + "\", but that course is marked competition. Move it to academicCompetitionCourses.");
        }
        seen[id] = true;
      }
    }

    if (Array.isArray(data.academicCompetitionCourses) || Array.isArray(data.electiveCourses)) {
      checkIdList("academicCompetitionCourses", data.academicCompetitionCourses, true);
      checkIdList("electiveCourses", data.electiveCourses, false);
      if (Array.isArray(data.academicCompetitionCourses) && Array.isArray(data.electiveCourses) && Array.isArray(courses) && courses.length) {
        var listed = {};
        data.academicCompetitionCourses.forEach(function (id) { listed[id] = true; });
        data.electiveCourses.forEach(function (id) { listed[id] = true; });
        courses.forEach(function (course) {
          if (course.id && !listed[course.id]) {
            fail("courses." + course.id + " is missing from academicCompetitionCourses and electiveCourses. Add it to the list that matches its competition flag.");
          }
        });
      }
    }

    var sections = data.electiveSections;
    if (!Array.isArray(sections)) {
      fail("electiveSections must be a list of elective sections; got nothing. Add one entry per elective, with a course id, periods, and a seat count.");
      sections = [];
    }
    var sectionCourses = {};
    var knownRooms = {};
    if (Array.isArray(data.rooms)) {
      data.rooms.forEach(function (room) { if (room && room.id) knownRooms[room.id] = true; });
    }
    for (var es = 0; es < sections.length; es++) {
      var plan = sections[es] || {};
      var planLabel = "electiveSections[" + es + "]";
      if (!courseIds[plan.course]) {
        fail(planLabel + ".course must match a courses[].id; got \"" + String(plan.course == null ? "" : plan.course) + "\". Add the course or fix the name.");
      } else if (sectionCourses[plan.course]) {
        fail("electiveSections lists " + plan.course + " more than once. Keep one section plan per course.");
      }
      sectionCourses[plan.course] = true;
      if (!wholeNumber(plan.capacity) || plan.capacity < 1 || plan.capacity > 1000) {
        fail(planLabel + ".capacity must be a whole number of seats from 1 to 1000; got " + String(plan.capacity) + ". That is the class cap for " + (plan.course || "that elective") + ".");
      }
      if (plan.everyPeriod === true) {
        if (plan.periods != null) {
          fail(planLabel + " sets everyPeriod and also lists periods. Use everyPeriod for a section in each period, or list periods, not both.");
        }
      } else if (!Array.isArray(plan.periods) || plan.periods.length < 1) {
        fail(planLabel + " needs periods, a list of period numbers, or everyPeriod: true. Say when " + (plan.course || "the class") + " meets.");
      } else if (Array.isArray(periods)) {
        var seenMeet = {};
        for (var mp = 0; mp < plan.periods.length; mp++) {
          if (periods.indexOf(plan.periods[mp]) === -1) {
            fail(planLabel + ".periods includes " + plan.periods[mp] + ", which is not in periods. Use one of: " + periods.join(", ") + ".");
          } else if (seenMeet[plan.periods[mp]]) {
            fail(planLabel + ".periods lists period " + plan.periods[mp] + " twice. Keep each meeting once.");
          }
          seenMeet[plan.periods[mp]] = true;
        }
      }
      if (plan.room != null && plan.room !== "") {
        if (!Array.isArray(data.rooms)) {
          fail(planLabel + ".room is \"" + plan.room + "\", but rooms is empty. Add that room to rooms, or remove room from the section.");
        } else if (!knownRooms[plan.room]) {
          fail(planLabel + ".room must match a rooms[].id; got \"" + plan.room + "\". Add the room or fix the id.");
        }
      }
    }

    var assignment = data.electiveAssignment;
    if (!isPlainObject(assignment)) {
      fail("electiveAssignment must set maxRankedPicks and fillers; got nothing. Example: { maxRankedPicks: 5, fillers: { maxLevel: 1, allowCompetition: false } }.");
    } else {
      if (!wholeNumber(assignment.maxRankedPicks) || assignment.maxRankedPicks < 1 || assignment.maxRankedPicks > 10) {
        fail("electiveAssignment.maxRankedPicks must be a whole number from 1 to 10; got " + String(assignment.maxRankedPicks) + ". This is how many electives a student may rank.");
      }
      var fillers = assignment.fillers;
      if (!isPlainObject(fillers)) {
        fail("electiveAssignment.fillers must say which classes may fill an empty period; got nothing. Use { maxLevel: 1, allowCompetition: false } so only beginner classes fill holes.");
      } else {
        if (!wholeNumber(fillers.maxLevel) || fillers.maxLevel < 0 || fillers.maxLevel > 3) {
          fail("electiveAssignment.fillers.maxLevel must be 0, 1, 2, or 3; got " + String(fillers.maxLevel) + ". Use 1 so level 2 and level 3 are never fillers.");
        }
        if (typeof fillers.allowCompetition !== "boolean") {
          fail("electiveAssignment.fillers.allowCompetition must be true or false. False keeps competition classes out of empty periods.");
        }
      }
    }

    var waiver = data.peWaiver;
    if (!isPlainObject(waiver)) {
      fail("peWaiver must describe the waiver rule; got nothing. Set skipsPe to true or false, and set how many elective periods a student has with and without PE.");
    } else {
      if (typeof waiver.skipsPe !== "boolean") {
        fail("peWaiver.skipsPe must be true or false; got " + String(waiver.skipsPe) + ". Set true if a waiver removes PE.");
      }
      if (!wholeNumber(waiver.electiveSlotsWithPe) || waiver.electiveSlotsWithPe < 0 || waiver.electiveSlotsWithPe > 10) {
        fail("peWaiver.electiveSlotsWithPe must be a whole number from 0 to 10; got " + String(waiver.electiveSlotsWithPe) + ". That is how many elective periods a student has while taking PE.");
      }
      if (!wholeNumber(waiver.electiveSlotsWhenWaived) || waiver.electiveSlotsWhenWaived < 0 || waiver.electiveSlotsWhenWaived > 10) {
        fail("peWaiver.electiveSlotsWhenWaived must be a whole number from 0 to 10; got " + String(waiver.electiveSlotsWhenWaived) + ". That is how many elective periods replace PE.");
      }
    }

    if (typeof data.requireGiftedElective !== "boolean") {
      fail("requireGiftedElective must be true or false; got " + String(data.requireGiftedElective) + ". Use false until the school requires a gifted elective.");
    } else if (data.requireGiftedElective === true) {
      var giftedCount = courses.filter(function (course) { return course && course.gifted === true; }).length;
      if (!giftedCount) {
        fail("requireGiftedElective is true, but no course has gifted set to true. Mark at least one course as gifted, or set requireGiftedElective to false.");
      }
    }

    var constraints = data.constraints;
    if (!isPlainObject(constraints)) {
      fail("constraints must list the rules that always stay on; got nothing. Set oneClassPerPeriod, respectSectionCapacity, teacherNotDoubleBooked, oneClassPerSubject, and advancedOnlyWhenRequested to true.");
    } else {
      for (var k = 0; k < CONSTRAINTS.length; k++) {
        var key = CONSTRAINTS[k];
        if (constraints[key] !== true) {
          fail("constraints." + key + " must be true. The scheduler will not build a schedule that breaks it. Set constraints." + key + " to true.");
        }
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  return { validateSchool: validateSchool };
});
