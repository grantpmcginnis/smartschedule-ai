/*
 * BLANK SCHOOL FILE
 * =================
 * Copy this file, rename it, and fill in every field.
 * Do not load this file on the student page. It is a blank form.
 * Teacher names must be placeholders. Do not put real people here.
 *
 * Load order in the browser is a script tag, same as schools/oga.js.
 * Node tests can require() the file. validateSchool() in
 * school-validate.js checks the result and names any field that is still blank.
 *
 * Orlando Gifted Academy, a filled-in example, is schools/oga.js.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SCHOOL_TEMPLATE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  return {
    // Display name students and staff see.
    schoolName: "",
    // Short label, such as "OGA".
    shortName: "",
    // City and state. Optional. Shown on the side of the page for OGA.
    place: "",
    // Optional. Leave "" if the school has no mascot to show.
    mascot: "",

    // The day, in order, starting at 1, with no gaps.
    // Length is 1 to 10. Example: [1, 2, 3, 4, 5, 6, 7]
    // An empty list is rejected: "periods must be a list of 1 to 10 periods; got 0"
    periods: [],

    // Grade numbers this file schedules. Example: [6, 7, 8]
    grades: [],

    // Which period lunch follows, one entry per grade.
    // The number must be a period in `periods` and must not be the last period.
    // Example: { 6: 4, 7: 5, 8: 5 }
    lunchByGrade: {},

    // Optional. null if this school does not assign rooms.
    // Otherwise a list of { id, name }. Section plans may set room to an id.
    // Example: [{ id: "A1", name: "Room A1" }]
    rooms: null,

    // Default seat counts.
    // core: seats in one section of a core class (Math, ELA, History, Science).
    // pe: seats in one PE section.
    // Elective caps are not here. Each electiveSections entry has its own capacity,
    // because those class sizes differ.
    // Example: { core: 30, pe: 40 }
    caps: { core: 0, pe: 0 },

    // Required subjects. One object per subject.
    // id: short name used in section titles, such as "Math" -> "6 Math".
    // sectionsPerPeriod: how many sections of this subject meet in one period.
    //   1 uses only the primary teacher. 2 also uses the assistant, so two
    //   sections can meet at the same time.
    // sectionsPerPeriodByGrade: optional. Same idea, but a different count per grade.
    //   If you set it, include every grade. Example: { 6: 1, 7: 2, 8: 2 }
    // capacity: seats in one section. PE often differs from the other cores.
    // required: true if every student in that grade must take it.
    // waivable: true only for a subject a waiver can remove (PE at OGA).
    coreSubjects: [],

    // Electives the student may rank, plus any competition classes.
    // id: the course id the scheduler matches. Do not rename it later.
    // displayName: the name on the student page.
    // group: which group it belongs to. Must match a groups[].id if you show groups.
    // level: 0 if there is no level number, otherwise 1, 2, or 3.
    // competition: true if the class is placed only when the student asks for it.
    // prereq: another course id when the earlier level is known, or "".
    //   The scheduler records this. It does not look up last year's classes.
    // offeredThisYear: false hides the class from the student picker.
    //   The scheduler can still build a section for it.
    // gifted: true if this class counts toward requireGiftedElective.
    // filler: optional. false keeps a beginner class out of empty periods.
    //   Omit it to follow electiveAssignment.fillers.
    // placeholderTeacher: a fake name, not a real person.
    // description: leave "" until a real description is copied in.
    courses: [],

    // Course ids with competition: true, in the order you want them listed.
    academicCompetitionCourses: [],

    // Course ids with competition: false, in the order you want them listed.
    electiveCourses: [],

    // One row per elective that should have sections.
    // course: a courses[].id.
    // everyPeriod: true puts one section in every period. Do not also set periods.
    // periods: which periods it meets, such as [1, 3, 5]. Each number must be in `periods`.
    // capacity: seats in each of those sections.
    // room: optional rooms[].id. Omit it when rooms is null.
    electiveSections: [],

    // How ranked electives are placed.
    // maxRankedPicks: how many electives a student may list, favorite first. 1 to 10.
    // fillers.maxLevel: highest level that may fill an empty period.
    //   1 allows level 0 and level 1. Level 2 and 3 stay request-only.
    // fillers.allowCompetition: false keeps competition classes out of empty periods.
    electiveAssignment: {
      maxRankedPicks: 0,
      fillers: { maxLevel: 1, allowCompetition: false }
    },

    // PE waiver.
    // skipsPe: true removes PE when the student already has a waiver.
    // electiveSlotsWithPe: how many elective periods are left while the student takes PE.
    // electiveSlotsWhenWaived: how many elective periods are left when PE is removed.
    // approvalNote: who signs the waiver, or a note that the school has not said.
    peWaiver: {
      skipsPe: false,
      electiveSlotsWithPe: 0,
      electiveSlotsWhenWaived: 0,
      approvalNote: ""
    },

    // false until the school says every student must take a gifted elective.
    // If true, at least one course needs gifted: true. A schedule without one
    // is marked partial, and the rule list tries to place a gifted class first.
    requireGiftedElective: false,

    // These five stay true. The scheduler rejects a file that turns one off,
    // because a finished schedule cannot break them.
    // oneClassPerPeriod: a student has at most one class in a period.
    // respectSectionCapacity: a section never holds more students than its seats.
    // teacherNotDoubleBooked: a teacher never teaches two sections in one period.
    // oneClassPerSubject: a student does not repeat a subject.
    // advancedOnlyWhenRequested: level 2, level 3, and competition classes
    //   are placed only when the student asked for that course.
    constraints: {
      oneClassPerPeriod: true,
      respectSectionCapacity: true,
      teacherNotDoubleBooked: true,
      oneClassPerSubject: true,
      advancedOnlyWhenRequested: true
    },

    // Placeholder teachers for core classes. Not real people.
    // core[grade][subjectId] = { primary, assistant }.
    // assistant is required when that grade's section count is 2 or more.
    placeholderTeachers: { core: {} },

    // Plain-language rules shown on the student page. Optional for the scheduler.
    rules: [],

    // Facts that are still missing, shown to staff. Optional.
    missing: [],

    // Where a public fact came from. Optional. Do not invent one.
    sources: {},

    // Short labels for core subjects on the student page, such as ELA -> "language arts".
    subjectLabels: {},

    // Groups for the elective picker. id, label, and intro. Optional.
    groups: [],

    // Same shape the staff screen reads. periodCount should match periods.length.
    // lunchAfterPeriodByGrade should be the same object as lunchByGrade.
    schoolRules: {
      schoolName: "",
      displayName: "",
      academicYear: "",
      periodCount: 0,
      periods: [],
      bellTimes: null,
      lunchAfterPeriodByGrade: {}
    }
  };
});
