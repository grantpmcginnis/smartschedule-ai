"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const ss = require("./scheduler.js");
const oga = require("./schools/oga.js");
const template = require("./schools/template.js");
const drafts = require("./draft-provider.js");

function periodCourses(result) {
  const courses = [];
  const count = Object.keys(result.schedule).length;
  for (let period = 1; period <= count; period++) {
    const item = result.schedule[period];
    courses.push(item ? item.course + "@" + item.teacher : null);
  }
  return courses;
}

function assertNoConflicts(results, sections) {
  const busy = new Map();
  const used = {};
  for (const list of Object.values(sections)) {
    for (const section of list) {
      const key = section.teacher + "@" + section.period;
      assert.equal(busy.has(key), false, key + " is booked twice");
      busy.set(key, section.course);
      assert.ok(section.seats >= 0 && section.seats <= section.capacity);
      used[section.id] = 0;
    }
  }
  for (const result of results) {
    const periods = new Set();
    const families = new Set();
    for (const [period, item] of Object.entries(result.schedule)) {
      if (!item) continue;
      assert.equal(periods.has(period), false);
      periods.add(period);
      const section = Object.values(sections).flat().find(candidate => candidate.id === item.sectionId);
      assert.ok(section, item.sectionId);
      assert.equal(section.course, item.course);
      assert.equal(section.period, Number(period));
      const family = ss.subjectFamily(item.course);
      assert.equal(families.has(family), false, result.student.name + " repeats " + family);
      families.add(family);
      used[item.sectionId] += 1;
    }
  }
  for (const list of Object.values(sections)) {
    for (const section of list) {
      assert.equal(section.seats + used[section.id], section.capacity);
    }
  }
}

function harborSchool(overrides) {
  const grades = [6, 7, 8];
  const subjects = [
    { id: "Math", sectionsPerPeriod: 1, sectionsPerPeriodByGrade: { 6: 1, 7: 1, 8: 2 }, capacity: 18, required: true, waivable: false },
    { id: "ELA", sectionsPerPeriod: 1, capacity: 18, required: true, waivable: false },
    { id: "History", sectionsPerPeriod: 1, capacity: 16, required: true, waivable: false },
    { id: "Science", sectionsPerPeriod: 1, capacity: 18, required: true, waivable: false },
    { id: "PE", sectionsPerPeriod: 1, capacity: 22, required: true, waivable: true }
  ];
  const core = {};
  grades.forEach(grade => {
    core[grade] = {};
    subjects.forEach(subject => {
      core[grade][subject.id] = {
        primary: "Teacher Harbor " + grade + " " + subject.id,
        assistant: "Teacher Harbor " + grade + " " + subject.id + " B"
      };
    });
  });
  const school = {
    schoolName: "Harbor Middle",
    shortName: "HMS",
    periods: [1, 2, 3, 4, 5, 6],
    grades: grades,
    lunchByGrade: { 6: 3, 7: 4, 8: 4 },
    rooms: [{ id: "H1", name: "Harbor Room" }],
    caps: { core: 18, pe: 22 },
    coreSubjects: subjects,
    courses: [
      { id: "Harbor Band 1", displayName: "Harbor Band 1", level: 1, competition: false, prereq: "", offeredThisYear: true, gifted: false, placeholderTeacher: "Teacher Harbor Band" },
      { id: "Harbor Band 2", displayName: "Harbor Band 2", level: 2, competition: false, prereq: "Harbor Band 1", offeredThisYear: true, gifted: false, placeholderTeacher: "Teacher Harbor Band B" },
      { id: "Harbor Debate 1", displayName: "Harbor Debate 1", level: 1, competition: true, prereq: "", offeredThisYear: true, gifted: false, placeholderTeacher: "Teacher Harbor Debate" }
    ],
    academicCompetitionCourses: ["Harbor Debate 1"],
    electiveCourses: ["Harbor Band 1", "Harbor Band 2"],
    electiveSections: [
      { course: "Harbor Band 1", everyPeriod: true, capacity: 12, room: "H1" },
      { course: "Harbor Band 2", everyPeriod: true, capacity: 10 },
      { course: "Harbor Debate 1", everyPeriod: true, capacity: 14 }
    ],
    electiveAssignment: { maxRankedPicks: 1, fillers: { maxLevel: 1, allowCompetition: false } },
    peWaiver: { skipsPe: true, electiveSlotsWithPe: 1, electiveSlotsWhenWaived: 2 },
    requireGiftedElective: false,
    constraints: {
      oneClassPerPeriod: true,
      respectSectionCapacity: true,
      teacherNotDoubleBooked: true,
      oneClassPerSubject: true,
      advancedOnlyWhenRequested: true
    },
    placeholderTeachers: { core: core }
  };
  return Object.assign(school, overrides || {});
}

test("the loaded school file is valid and the blank template is not", () => {
  const ok = ss.validateSchool(oga);
  assert.equal(ok.ok, true, (ok.errors || []).join("\n"));
  assert.equal(oga.requireGiftedElective, false);
  assert.equal(oga.caps.core, 30);
  assert.deepEqual(oga.coreSubjects.map(subject => subject.id), ["Math", "ELA", "History", "Science", "PE"]);

  const blank = ss.validateSchool(template);
  assert.equal(blank.ok, false);
  assert.ok(blank.errors.some(error => error === "periods must be a list of 1 to 10 periods; got 0"));
});

test("validator errors name the field and the fix", () => {
  const empty = ss.validateSchool({ periods: [] });
  assert.equal(empty.ok, false);
  assert.equal(empty.errors[0], "periods must be a list of 1 to 10 periods; got 0");

  const lateLunch = Object.assign({}, oga, { lunchByGrade: { 6: 7, 7: 5, 8: 5 } });
  const lunch = ss.validateSchool(lateLunch);
  assert.equal(lunch.ok, false);
  assert.match(lunch.errors.join(" "), /lunchByGrade\.6/);
  assert.match(lunch.errors.join(" "), /got 7/);

  const badCap = Object.assign({}, oga, { caps: { core: 0, pe: 40 } });
  const caps = ss.validateSchool(badCap);
  assert.match(caps.errors.join(" "), /caps\.core/);

  const missingGift = Object.assign({}, oga, { requireGiftedElective: true });
  const gifted = ss.validateSchool(missingGift);
  assert.match(gifted.errors.join(" "), /requireGiftedElective/);
  assert.match(gifted.errors.join(" "), /gifted/);

  const badPrereq = Object.assign({}, oga, {
    courses: oga.courses.map(course => course.id === "Spanish 2"
      ? Object.assign({}, course, { prereq: "Spanish 9" })
      : course)
  });
  const prereq = ss.validateSchool(badPrereq);
  assert.match(prereq.errors.join(" "), /Spanish 2/);
  assert.match(prereq.errors.join(" "), /Spanish 9/);
});

test("the same engine schedules OGA from the school file and a second school with different rules", () => {
  const students = [];
  for (let i = 0; i < 12; i++) {
    students.push({
      name: "Compare Student " + i,
      grade: [6, 7, 8][i % 3],
      peWaiver: i % 4 === 0,
      rankings: oga.electiveCourses.slice(i % 5, (i % 5) + 3)
    });
  }
  const direct = ss.generateSchedules(students);
  const fromFile = ss.scheduleSchool(oga, students);
  assert.equal(fromFile.ok, true, (fromFile.errors || []).join("\n"));
  assert.deepEqual(fromFile.results.map(periodCourses), direct.results.map(periodCourses));
  assert.equal(ss.getPeriodCount(), 7);

  const harbor = harborSchool();
  const harborCheck = ss.validateSchool(harbor);
  assert.equal(harborCheck.ok, true, harborCheck.errors.join("\n"));
  const harborStudents = [
    {
      name: "Harbor Student A",
      grade: 6,
      peWaiver: true,
      rankings: ["Harbor Debate 1", "Harbor Band 1"]
    },
    {
      name: "Harbor Student B",
      grade: 8,
      peWaiver: false,
      rankings: ["Harbor Band 2"]
    },
    {
      name: "Harbor Student C",
      grade: 7,
      peWaiver: false,
      rankings: []
    }
  ];
  const scheduled = ss.scheduleSchool(harbor, harborStudents);
  assert.equal(scheduled.ok, true, (scheduled.errors || []).join("\n"));
  assert.equal(ss.getPeriodCount(), 7);
  assertNoConflicts(scheduled.results, scheduled.sections);

  assert.equal(scheduled.sections["6 Math"].length, 6);
  assert.ok(scheduled.sections["6 Math"].every(section => section.capacity === 18));
  assert.ok(scheduled.sections["6 Math"].every(section => section.teacher === "Teacher Harbor 6 Math"));
  assert.equal(scheduled.sections["8 Math"].length, 12);
  assert.equal(scheduled.sections["6 History"][0].capacity, 16);
  assert.equal(scheduled.sections["6 PE"][0].capacity, 22);
  assert.ok(scheduled.sections["Harbor Band 1"].every(section => section.room === "H1"));
  assert.equal(Object.keys(scheduled.results[0].schedule).length, 6);

  const waiver = scheduled.results.find(result => result.student.name === "Harbor Student A");
  const advanced = scheduled.results.find(result => result.student.name === "Harbor Student B");
  const filler = scheduled.results.find(result => result.student.name === "Harbor Student C");
  assert.equal(waiver.complete, true, (waiver.notes || []).join(" "));
  const debate = waiver.receivedElectives.find(entry => entry.course === "Harbor Debate 1");
  const band = waiver.receivedElectives.find(entry => entry.course === "Harbor Band 1");
  assert.equal(debate.rank, 1);
  assert.equal(band.rank, "Backup");
  assert.equal(waiver.missedElectives.some(entry => entry.course === "Harbor Band 1"), false);
  assert.equal(periodCourses(waiver).some(item => item && item.indexOf("PE") !== -1), false);

  assert.ok(periodCourses(advanced).some(item => item && item.indexOf("Harbor Band 2@") === 0));
  assert.equal(advanced.receivedElectives.some(entry => entry.rank === "Backup" && entry.course === "Harbor Band 2"), false);

  assert.equal(filler.complete, true, (filler.notes || []).join(" "));
  assert.ok(filler.receivedElectives.every(entry => entry.course === "Harbor Band 1"));
  assert.equal(filler.receivedElectives.some(entry => entry.course === "Harbor Debate 1"), false);
  assert.equal(ss.getSchoolRules().schoolName, "OGA");
});

test("a school can require a gifted elective without changing OGA", () => {
  const school = harborSchool({
    requireGiftedElective: true,
    courses: harborSchool().courses.concat([{
      id: "Harbor Seminar 1",
      displayName: "Harbor Seminar 1",
      level: 1,
      competition: false,
      prereq: "",
      offeredThisYear: true,
      gifted: true,
      filler: false,
      placeholderTeacher: "Teacher Harbor Seminar"
    }]),
    electiveCourses: ["Harbor Band 1", "Harbor Band 2", "Harbor Seminar 1"],
    electiveSections: harborSchool().electiveSections.concat([
      { course: "Harbor Seminar 1", everyPeriod: true, capacity: 12 }
    ])
  });
  const check = ss.validateSchool(school);
  assert.equal(check.ok, true, check.errors.join("\n"));
  const output = ss.scheduleSchool(school, [{
    name: "Harbor Seminar Kid",
    grade: 6,
    peWaiver: false,
    rankings: []
  }]);
  assert.equal(output.results[0].complete, true, (output.results[0].notes || []).join(" "));
  assert.ok(periodCourses(output.results[0]).some(item => item && item.indexOf("Harbor Seminar 1@") === 0));
  assert.equal(oga.requireGiftedElective, false);
});

test("the mock draft helper is off by default and bad proposals are rejected", () => {
  assert.equal(drafts.enabled, false);
  const student = {
    name: "Draft Kid",
    grade: 6,
    peWaiver: false,
    rankings: ["Spanish 1"]
  };
  const ruleRun = ss.generateSchedules([student]);
  assert.equal(ruleRun.draftRejections, undefined);

  const ignored = drafts.mockProvider({
    "Draft Kid": { 1: "Chess 3", 2: "Chess 3", 3: "6 Math", 4: "6 ELA", 5: "6 History", 6: "6 Science", 7: "6 PE" }
  });
  ignored.enabled = false;
  const stillRules = ss.generateSchedules([student], ss.defaultTeacherNames(), { draftProvider: ignored });
  assert.equal(stillRules.draftRejections, undefined);
  assert.deepEqual(periodCourses(stillRules.results[0]), periodCourses(ruleRun.results[0]));

  const bad = drafts.mockProvider({
    "Draft Kid": { 1: "Chess 3", 2: "Chess 2", 3: "6 Math", 4: "6 ELA", 5: "6 History", 6: "6 Science", 7: "6 PE" }
  });
  const rejected = ss.generateSchedules([student], ss.defaultTeacherNames(), { draftProvider: bad });
  assert.equal(rejected.draftRejections.length, 1);
  assert.match(rejected.draftRejections[0].reason, /Chess 3/);
  assert.match(rejected.draftRejections[0].reason, /rule list/);
  assert.deepEqual(periodCourses(rejected.results[0]), periodCourses(ruleRun.results[0]));
  assertNoConflicts(rejected.results, rejected.sections);
  assert.equal(periodCourses(rejected.results[0]).some(item => item && item.indexOf("Chess") !== -1), false);

  const placements = {};
  for (let period = 1; period <= 7; period++) {
    placements[period] = ruleRun.results[0].schedule[period].course;
  }
  const accepted = ss.generateSchedules([student], ss.defaultTeacherNames(), {
    draftProvider: drafts.mockProvider({ "Draft Kid": placements })
  });
  assert.deepEqual(accepted.draftRejections, []);
  assert.deepEqual(periodCourses(accepted.results[0]), periodCourses(ruleRun.results[0]));
  assertNoConflicts(accepted.results, accepted.sections);
});

test("the draft helper stub has no network call and no API key", () => {
  const files = [
    "draft-provider.js",
    "school-validate.js",
    "scheduler.js",
    "schools/oga.js",
    "schools/template.js",
    "school-data.js",
    "app.js",
    "index.html"
  ];
  const blob = files.map(file => fs.readFileSync(path.join(__dirname, file), "utf8")).join("\n");
  assert.equal(/fetch\s*\(/.test(blob), false);
  assert.equal(/XMLHttpRequest/.test(blob), false);
  assert.equal(/api[_-]?key/i.test(blob), false);
  assert.equal(/\bsk-[A-Za-z0-9]/.test(blob), false);
  assert.equal(/machine learning/i.test(blob), false);
  assert.equal(/\blearns\b/i.test(blob), false);
  assert.match(fs.readFileSync(path.join(__dirname, "draft-provider.js"), "utf8"), /server the school controls/);
  assert.match(fs.readFileSync(path.join(__dirname, "draft-provider.js"), "utf8"), /never receive real student/);
});
