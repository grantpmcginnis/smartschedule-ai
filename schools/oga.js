/*
 * ORLANDO GIFTED ACADEMY — school file
 * =====================================
 * This is the first school file. The scheduler reads periods, lunch,
 * caps, core subjects, section counts, electives, and placement rules
 * from this file. Copy schools/template.js to add another school.
 *
 * Swap placeholder teacher names, classes, and class descriptions here.
 * Do not invent names or descriptions.
 *
 * WHAT IS REAL
 * - Course ids match scheduler.js. Do not rename an id or the scheduler
 *   will not recognize it.
 * - Public 2025-26 middle school languages, from
 *   https://orlandogiftedacademy.ocps.net/school-information-home
 *   Spanish I, French I, French II, Japanese I.
 *   Japanese is kept in this list but offeredThisYear is false, so students
 *   do not see it until that flag is turned back on.
 *
 * TEACHER NAMES
 * - Every teacher name is a placeholder such as "Teacher 6 Math A".
 *   They are not real people. scheduler.js reads these strings.
 *   Do not put a real name here.
 *
 * WHAT IS MISSING
 * - The 2024-2025 "OGA About Me" PDF. The live page returns 404 and the
 *   file is not in the Wayback Machine. There is no verified teacher roster
 *   and no class description to copy. Every description below is "".
 *
 * WHAT THE SCHEDULER READS FROM THIS FILE
 * - periods, grades, and lunchByGrade. Bell clock times are not here
 *   because we do not have them.
 * - caps for core and PE. Elective seat counts are on electiveSections.
 * - coreSubjects, including how many sections meet each period, per grade.
 * - courses, academicCompetitionCourses, and electiveCourses.
 * - electiveSections (which periods each elective meets, and how many seats).
 * - electiveAssignment (how many ranked picks, and which classes may fill a hole).
 * - peWaiver. requireGiftedElective stays false until the school confirms it.
 * - constraints the scheduler always keeps.
 * - placeholderTeachers.core for the two placeholder teachers on each core class.
 * - courses[].placeholderTeacher for elective teachers.
 * - rooms is null. Add a room list only when the school has one.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SCHOOL_CATALOG = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var missingDescription = "No class description on file yet.";

  // Clock times are not on file. Do not invent them.
  var periods = [1, 2, 3, 4, 5, 6, 7];
  var grades = [6, 7, 8];
  var lunchByGrade = { 6: 4, 7: 5, 8: 5 };

  // Core sections hold 30. PE sections hold 40.
  // Elective caps differ by course and live on electiveSections.
  var caps = { core: 30, pe: 40 };

  // No room list is on file. Leave this null until the school sends one.
  var rooms = null;

  // Two sections of each core meet in every period (a primary teacher and
  // an assistant). That is 2 per period for each grade. 7 periods × 2
  // sections × 30 seats = 420 seats per core subject per grade.
  function coreSubject(id, capacity, waivable) {
    return {
      id: id,
      sectionsPerPeriod: 2,
      sectionsPerPeriodByGrade: { 6: 2, 7: 2, 8: 2 },
      capacity: capacity,
      required: true,
      waivable: !!waivable
    };
  }

  var coreSubjects = [
    coreSubject("Math", caps.core, false),
    coreSubject("ELA", caps.core, false),
    coreSubject("History", caps.core, false),
    coreSubject("Science", caps.core, false),
    coreSubject("PE", caps.pe, true)
  ];

  // Students may rank 5 electives. Empty periods are filled with a beginner
  // class: level 1, or a course with no level number. Level 2, level 3, and
  // competition classes are never fillers.
  var electiveAssignment = {
    maxRankedPicks: 5,
    fillers: { maxLevel: 1, allowCompetition: false }
  };

  // These stay on. A school file cannot turn them off.
  var constraints = {
    oneClassPerPeriod: true,
    respectSectionCapacity: true,
    teacherNotDoubleBooked: true,
    oneClassPerSubject: true,
    advancedOnlyWhenRequested: true
  };

  var schoolRules = {
    schoolName: "OGA",
    displayName: "Orlando Gifted Academy",
    academicYear: "",
    periodCount: periods.length,
    periods: periods,
    bellTimes: null,
    lunchAfterPeriodByGrade: lunchByGrade
  };

  // A PE waiver removes PE and leaves that period for an elective.
  // Who signs the waiver is not confirmed.
  var peWaiver = {
    skipsPe: true,
    electiveSlotsWithPe: 2,
    electiveSlotsWhenWaived: 3,
    approvalNote: "Placeholder: the school has not confirmed who approves a PE waiver."
  };

  // Not confirmed. Leave this false. The scheduler does not enforce it.
  // Turn it on only after OGA says whether every student must take a gifted elective.
  var requireGiftedElective = false;

  var rules = [
    "A student has 7 periods.",
    "Math, language arts, history, and science are added automatically. Students do not pick those.",
    "Students take PE unless a PE waiver is already on file.",
    "With PE, 2 periods are left for electives. With a PE waiver, 3 periods are left.",
    "A student may list up to 5 electives, favorite first. Classes are placed in that order until the open elective periods are full.",
    "An empty period is filled with a beginner elective the student did not request. Level 2, level 3, and competition classes are never used as fillers.",
    "A student can take only one level of the same class.",
    "6th grade lunch is after period 4. 7th and 8th grade lunch is after period 5.",
    "Each core class and PE has two sample teachers in this demo, so two sections can meet at the same time. The name in the box is the first teacher."
  ];

  var missing = [
    "Real middle school teacher names, and which class each person teaches. The 2024-2025 Meet Our Teachers PDF is not online anymore.",
    "Class descriptions. Every description in this file is empty until a verified source is added.",
    "Whether Spanish 2 is offered. The public 2025-26 language list names Spanish I only.",
    "Which demo electives, besides Spanish I, French I, French II, and Japanese I, are really offered this year."
  ];

  var sources = {
    languages: "https://orlandogiftedacademy.ocps.net/school-information-home",
    teachersPdf: "OGA About Me 2024-2025.pdf (not retrievable)"
  };

  var subjectLabels = {
    Math: "math",
    ELA: "language arts",
    History: "history",
    Science: "science",
    PE: "PE"
  };

  // Placeholders only. The same label is one person, so two classes that share
  // a label cannot meet in the same period. Not real staff.
  var placeholderTeachers = {
    disclaimer: "Placeholder names, not real teachers. Replace a label here when the school sends a real roster.",
    core: {
      6: {
        Math: { primary: "Teacher 6 Math A", assistant: "Teacher 6 Math B" },
        ELA: { primary: "Teacher 6 ELA A", assistant: "Teacher 6 ELA B" },
        History: { primary: "Teacher 6 History A", assistant: "Teacher 6 History B" },
        Science: { primary: "Teacher 6 Science A", assistant: "Teacher 6 Science B" },
        PE: { primary: "Teacher 6 PE A", assistant: "Teacher 6 PE B" }
      },
      7: {
        Math: { primary: "Teacher 7 Math A", assistant: "Teacher 7 Math B" },
        ELA: { primary: "Teacher 7 ELA A", assistant: "Teacher 7 ELA B" },
        History: { primary: "Teacher 7 History A", assistant: "Teacher 7 History B" },
        Science: { primary: "Teacher 7 Science A", assistant: "Teacher 7 Science B" },
        PE: { primary: "Teacher 7 PE A", assistant: "Teacher 7 PE B" }
      },
      8: {
        Math: { primary: "Teacher 8 Math A", assistant: "Teacher 8 Math B" },
        ELA: { primary: "Teacher 8 ELA A", assistant: "Teacher 8 ELA B" },
        History: { primary: "Teacher 8 History A", assistant: "Teacher 8 History B" },
        Science: { primary: "Teacher 8 Science A", assistant: "Teacher 8 Science B" },
        PE: { primary: "Teacher 8 PE A", assistant: "Teacher 8 PE B" }
      }
    }
  };

  var groups = [
    {
      id: "Languages",
      label: "Languages",
      intro: "Spanish I, French I, and French II are offered this year. Japanese I is not offered this year."
    },
    {
      id: "Art and music",
      label: "Art and music",
      intro: "Art, photo, instrumental music, chorus, and theatre from the demo course list."
    },
    {
      id: "Technology",
      label: "Technology",
      intro: "Computer classes from the demo course list. FIRST Lego League is under Competitions."
    },
    {
      id: "Competitions",
      label: "Competitions",
      intro: "These are placed only if you request them. They are not used to fill an empty period."
    },
    {
      id: "Other",
      label: "Other",
      intro: "Writing, money skills, and the first Future Business Leaders class from the demo course list."
    }
  ];

  function course(id, displayName, group, level, competition, placeholderTeacher, publicStatus, publicNote, offeredThisYear) {
    return {
      id: id,
      displayName: displayName,
      group: group,
      level: level,
      competition: competition,
      // Leave this empty until a real description is copied in. Do not invent one.
      description: "",
      placeholderTeacher: placeholderTeacher,
      sampleTeacher: placeholderTeacher,
      publicStatus: publicStatus,
      publicNote: publicNote || "",
      offeredThisYear: offeredThisYear !== false
    };
  }

  var languageNote = "OGA's public school page lists this as a middle school language elective for 2025-26.";

  var courses = [
    course("Spanish 1", "Spanish I", "Languages", 1, false, "Teacher Spanish", "confirmed-language", languageNote),
    course("French 1", "French I", "Languages", 1, false, "Teacher French", "confirmed-language", languageNote),
    course("French 2", "French II", "Languages", 2, false, "Teacher French", "confirmed-language", languageNote),
    course(
      "Japanese 1",
      "Japanese I",
      "Languages",
      1,
      false,
      "Teacher Japanese",
      "not-offered",
      "In the course list, but not offered this year. Set offeredThisYear to true on this row to show it to students again.",
      false
    ),
    course(
      "Spanish 2",
      "Spanish 2",
      "Languages",
      2,
      false,
      "Teacher Spanish",
      "not-on-language-list",
      "The 2025-26 language list names Spanish I, not Spanish II. Spanish 2 is only in this demo's course list."
    ),

    course("M/J 2-D Studio Art 1", "2-D Studio Art 1", "Art and music", 1, false, "Teacher Art", "demo", ""),
    course("M/J 2-D Studio Art 2", "2-D Studio Art 2", "Art and music", 2, false, "Teacher Art", "demo", ""),
    course("M/J Creative Photography 1", "Creative Photography 1", "Art and music", 1, false, "Teacher Photo", "demo", ""),
    course("M/J Instrumental Ensemble", "Instrumental Ensemble", "Art and music", 0, false, "Teacher Instrumental", "demo", ""),
    course("M/J Chorus 1", "Chorus 1", "Art and music", 1, false, "Teacher Chorus", "demo", ""),
    course("M/J Chorus 2", "Chorus 2", "Art and music", 2, false, "Teacher Chorus", "demo", ""),
    course("M/J Chorus 3", "Chorus 3", "Art and music", 3, false, "Teacher Chorus", "demo", ""),
    course("M/J Theatre 1", "Theatre 1", "Art and music", 1, false, "Teacher Theatre", "demo", ""),
    course("Fundamentals of Visual & Perf Arts", "Fundamentals of Visual and Performing Arts", "Art and music", 0, false, "Teacher Arts Fundamentals", "demo", ""),

    course("Info & Comm Tech 1", "Info & Comm Tech 1", "Technology", 1, false, "Teacher Info", "demo", ""),
    course("Info & Comm Tech 2", "Info & Comm Tech 2", "Technology", 2, false, "Teacher Info", "demo", ""),
    course("Digital Information Technology", "Digital Information Technology", "Technology", 0, false, "Teacher Digital", "demo", ""),
    course("App Creators/Automation & Robotics", "App Creators and Robotics", "Technology", 0, false, "Teacher Apps", "demo", ""),

    course("Odyssey of the Mind 1", "Odyssey of the Mind 1", "Competitions", 1, true, "Teacher Odyssey", "demo", ""),
    course("Odyssey of the Mind 2", "Odyssey of the Mind 2", "Competitions", 2, true, "Teacher Odyssey", "demo", ""),
    course("Odyssey of the Mind 3", "Odyssey of the Mind 3", "Competitions", 3, true, "Teacher Odyssey", "demo", ""),
    course("FIRST Lego League Robotics 1", "FIRST Lego League Robotics 1", "Competitions", 1, true, "Teacher Robotics", "demo", ""),
    course("FIRST Lego League Robotics 2", "FIRST Lego League Robotics 2", "Competitions", 2, true, "Teacher Robotics", "demo", ""),
    course("FIRST Lego League Robotics 3", "FIRST Lego League Robotics 3", "Competitions", 3, true, "Teacher Robotics", "demo", ""),
    course("Science Olympiad 1", "Science Olympiad 1", "Competitions", 1, true, "Teacher Olympiad", "demo", ""),
    course("Science Olympiad 2", "Science Olympiad 2", "Competitions", 2, true, "Teacher Olympiad", "demo", ""),
    course("Science Olympiad 3", "Science Olympiad 3", "Competitions", 3, true, "Teacher Olympiad", "demo", ""),
    course("Chess 1", "Chess 1", "Competitions", 1, true, "Teacher Chess", "demo", ""),
    course("Chess 2", "Chess 2", "Competitions", 2, true, "Teacher Chess", "demo", ""),
    course("Chess 3", "Chess 3", "Competitions", 3, true, "Teacher Chess", "demo", ""),
    course("Quiz Bowl 1", "Quiz Bowl 1", "Competitions", 1, true, "Teacher Quiz", "demo", ""),
    course("Quiz Bowl 2", "Quiz Bowl 2", "Competitions", 2, true, "Teacher Quiz", "demo", ""),
    course("Quiz Bowl 3", "Quiz Bowl 3", "Competitions", 3, true, "Teacher Quiz", "demo", ""),
    course("Advanced Academics, Future Business Leaders of America 2", "Future Business Leaders of America 2", "Competitions", 2, true, "Teacher Leadership", "demo", ""),
    course("Advanced Academics, Future Business Leaders of America 3", "Future Business Leaders of America 3", "Competitions", 3, true, "Teacher Leadership", "demo", ""),
    course("M/J Speech-Debate 1", "Speech and Debate 1", "Competitions", 1, true, "Teacher Debate", "demo", ""),
    course("M/J Speech-Debate 2", "Speech and Debate 2", "Competitions", 2, true, "Teacher Debate", "demo", ""),
    course("M/J Speech-Debate 3", "Speech and Debate 3", "Competitions", 3, true, "Teacher Debate", "demo", ""),

    course("Advanced Academics, Future Business Leaders of America 1", "Future Business Leaders of America 1", "Other", 1, false, "Teacher Leadership", "demo", ""),
    course("M/J Creative Writing 1", "Creative Writing 1", "Other", 1, false, "Teacher Writing", "demo", ""),
    course("M/J Creative Writing 2", "Creative Writing 2", "Other", 2, false, "Teacher Writing", "demo", ""),
    course("M/J Creative Writing 3", "Creative Writing 3", "Other", 3, false, "Teacher Writing", "demo", ""),
    course("M/J Intro to Personal Financial Literacy", "Personal Financial Literacy", "Other", 0, false, "Teacher Finance", "demo", "")
  ];

  // Where the previous level is in this file, record it. The scheduler does
  // not look up last year's classes, so this is information, not a block.
  (function attachKnownPrereqs() {
    var ids = {};
    for (var i = 0; i < courses.length; i++) {
      ids[courses[i].id] = true;
      courses[i].prereq = "";
      courses[i].gifted = false;
    }
    for (var c = 0; c < courses.length; c++) {
      var course = courses[c];
      if (!course.level || course.level < 2) continue;
      var stem = String(course.id).replace(/ [123]$/, "");
      var priorId = stem + " " + (course.level - 1);
      if (ids[priorId]) course.prereq = priorId;
    }
  })();

  // Same split the scheduler already used, in the same order.
  var academicCompetitionCourses = [
    "Odyssey of the Mind 1",
    "Odyssey of the Mind 2",
    "Odyssey of the Mind 3",
    "FIRST Lego League Robotics 1",
    "FIRST Lego League Robotics 2",
    "FIRST Lego League Robotics 3",
    "Science Olympiad 1",
    "Science Olympiad 2",
    "Science Olympiad 3",
    "Chess 1",
    "Chess 2",
    "Chess 3",
    "Quiz Bowl 1",
    "Quiz Bowl 2",
    "Quiz Bowl 3",
    "Advanced Academics, Future Business Leaders of America 2",
    "Advanced Academics, Future Business Leaders of America 3",
    "M/J Speech-Debate 1",
    "M/J Speech-Debate 2",
    "M/J Speech-Debate 3"
  ];

  var electiveCourses = [
    "M/J 2-D Studio Art 1",
    "M/J 2-D Studio Art 2",
    "M/J Creative Photography 1",
    "M/J Instrumental Ensemble",
    "M/J Chorus 1",
    "M/J Chorus 2",
    "M/J Chorus 3",
    "M/J Theatre 1",
    "M/J Creative Writing 1",
    "M/J Creative Writing 2",
    "M/J Creative Writing 3",
    "Fundamentals of Visual & Perf Arts",
    "Info & Comm Tech 1",
    "Info & Comm Tech 2",
    "Digital Information Technology",
    "App Creators/Automation & Robotics",
    "French 1",
    "French 2",
    "Spanish 1",
    "Spanish 2",
    "Japanese 1",
    "Advanced Academics, Future Business Leaders of America 1",
    "M/J Intro to Personal Financial Literacy"
  ];

  function everyPeriod(courseId, capacity) {
    return { course: courseId, everyPeriod: true, capacity: capacity };
  }

  function somePeriods(courseId, periodList, capacity) {
    return { course: courseId, periods: periodList, capacity: capacity };
  }

  // One row per elective. everyPeriod means one section in each period of the
  // day, so a filler seat exists no matter which period is still open.
  // Order matches the section list the scheduler used before this file existed.
  var electiveSections = [
    everyPeriod("M/J Creative Photography 1", 24),
    everyPeriod("M/J Instrumental Ensemble", 24),
    everyPeriod("M/J Theatre 1", 24),
    everyPeriod("Fundamentals of Visual & Perf Arts", 24),
    everyPeriod("Digital Information Technology", 24),
    everyPeriod("App Creators/Automation & Robotics", 22),
    everyPeriod("Japanese 1", 20),
    everyPeriod("M/J Intro to Personal Financial Literacy", 24),
    somePeriods("M/J 2-D Studio Art 1", [1, 3, 4, 6, 7], 28),
    somePeriods("M/J 2-D Studio Art 2", [2, 5], 20),
    somePeriods("M/J Chorus 1", [1, 3, 5, 6, 7], 26),
    somePeriods("M/J Chorus 2", [2], 18),
    somePeriods("M/J Chorus 3", [4], 16),
    somePeriods("M/J Creative Writing 1", [1, 3, 4, 6, 7], 26),
    somePeriods("M/J Creative Writing 2", [2], 18),
    somePeriods("M/J Creative Writing 3", [5], 16),
    somePeriods("Info & Comm Tech 1", [1, 2, 4, 5, 7], 24),
    somePeriods("Info & Comm Tech 2", [3, 6], 18),
    somePeriods("French 1", [1, 3, 4, 5, 7], 24),
    somePeriods("French 2", [2, 6], 18),
    somePeriods("Spanish 1", [1, 2, 4, 5, 6], 28),
    somePeriods("Spanish 2", [3, 7], 20),
    somePeriods("Advanced Academics, Future Business Leaders of America 1", [1, 2, 4, 6, 7], 24),
    somePeriods("Advanced Academics, Future Business Leaders of America 2", [3], 16),
    somePeriods("Advanced Academics, Future Business Leaders of America 3", [5], 14),
    somePeriods("Odyssey of the Mind 1", [1, 5], 16),
    somePeriods("Odyssey of the Mind 2", [3], 12),
    somePeriods("Odyssey of the Mind 3", [7], 12),
    somePeriods("FIRST Lego League Robotics 1", [2, 6], 16),
    somePeriods("FIRST Lego League Robotics 2", [4], 12),
    somePeriods("FIRST Lego League Robotics 3", [7], 12),
    somePeriods("Science Olympiad 1", [1, 4], 16),
    somePeriods("Science Olympiad 2", [6], 12),
    somePeriods("Science Olympiad 3", [3], 12),
    somePeriods("Chess 1", [2, 5], 16),
    somePeriods("Chess 2", [7], 12),
    somePeriods("Chess 3", [4], 12),
    somePeriods("Quiz Bowl 1", [3, 6], 16),
    somePeriods("Quiz Bowl 2", [1], 12),
    somePeriods("Quiz Bowl 3", [5], 12),
    somePeriods("M/J Speech-Debate 1", [4, 7], 16),
    somePeriods("M/J Speech-Debate 2", [2], 12),
    somePeriods("M/J Speech-Debate 3", [6], 12)
  ];

  return {
    schoolName: "Orlando Gifted Academy",
    shortName: "OGA",
    place: "Winter Park, Florida",
    mascot: "Owlbert Einstein",
    missingDescription: missingDescription,
    periods: periods,
    grades: grades,
    lunchByGrade: lunchByGrade,
    rooms: rooms,
    caps: caps,
    coreSubjects: coreSubjects,
    academicCompetitionCourses: academicCompetitionCourses,
    electiveCourses: electiveCourses,
    electiveSections: electiveSections,
    electiveAssignment: electiveAssignment,
    constraints: constraints,
    schoolRules: schoolRules,
    peWaiver: peWaiver,
    requireGiftedElective: requireGiftedElective,
    rules: rules,
    missing: missing,
    sources: sources,
    subjectLabels: subjectLabels,
    placeholderTeachers: placeholderTeachers,
    sampleTeachers: placeholderTeachers,
    groups: groups,
    courses: courses
  };
});
