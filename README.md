# SmartSchedule AI

SmartSchedule is a small demo that builds fictional middle school schedules for Orlando Gifted Academy. It is one web page plus a scheduler file. All student names in the demo are made up. Schedules stay in the browser. There is no server and no real student data.

The word "AI" is only the project name. The scheduler is a list of rules in a school file. It does not train on student records.

## Files

- `index.html` — the page. It has the forms, the course list, and the buttons. It does not decide who gets which seat.
- `schools/oga.js` — Orlando Gifted Academy. Periods, lunch, caps, courses, and placement rules live here. This is the school the page loads.
- `schools/template.js` — a blank school file. Copy it for another school. Comments in that file explain every field.
- `school-validate.js` — checks a school file and names what to fix.
- `school-data.js` — loads `schools/oga.js` so older script tags keep working.
- `scheduler.js` — the scheduling rules. It reads the school file it is given. The page loads this file. The tests load it too, with Node.
- `draft-provider.js` — an optional draft helper. The copy in this repo is a stub for tests. It is off on the student page.
- `scheduler.test.js` — checks the rules with fake students.
- `README.md` — this file.

## Run the tests

From this folder, run:

```bash
node --test
```

You need Node.js. You do not need to install packages.

## Open the page

Open `index.html` in a browser.

1. **Add a Student** is the normal way. Type a name, choose a grade, and pick up to five electives. The elective boxes filter the real course list as you type, so you pick a name instead of spelling it. Added students show in a list. Edit or Remove changes that list. **Make schedules for these students** builds the schedules.
2. **Paste a List** is for many students at once. You can type in normal words. `Demo Student 7th no span one art 1` is enough. Commas, tabs, and extra spaces are fine, and a header row is optional.
3. **Generate 10 Student Schedules** builds the same ten demo students every time.
4. **Save Manual Schedule Override** edits one student after a schedule exists.

Refreshing the page clears the results.

## How a schedule is built

The program is greedy. It makes one choice at a time and does not go back to reshuffle earlier students.

1. Build the master schedule. That is the school's list of sections: which course meets in which period, with which teacher, and how many seats are left.
2. Sort the students. 8th grade goes first, then 7th, then 6th. Inside a grade, names go A to Z.
3. For each student, place Math, ELA, History, and Science. Each of those is that student's own grade.
4. Place PE, unless the student has a PE waiver.
5. Place the student's requested electives in rank order, into periods that are still open.
6. If a period is still empty, fill it with a backup elective.

A backup is a beginner class: level 1, or a course with no level number. Backups are never level 2, level 3, or an application-only competition course (Chess, Quiz Bowl, Robotics, and the other courses in the competition list).

If a required class or a period still cannot be filled, that student is marked **Partial schedule**. The card says why. The page still shows the student.

## Rules that always stay in place

- A student has at most one class in a period.
- A finished schedule has all 7 periods filled.
- A normal student gets 4 core classes and PE. A student with a PE waiver gets 4 core classes and no PE.
- A section never holds more students than its seat count.
- A teacher never teaches two sections in the same period.
- Level 2, level 3, and competition courses are placed only when the student asked for that exact course.

Class sizes for Orlando Gifted Academy are in `schools/oga.js` under `caps` and `coreSubjects`. Each core subject has two teachers and one section every period (30 seats each, 420 seats per grade). PE is 40 seats per section (560 seats per grade). The name you type on the page is the first teacher. The second teacher is a fictional partner listed in `assistantTeachers`, so two sections of the same subject can meet at the same time.

Elective seat counts are on `electiveSections` in the same file, because those classes are smaller than core classes. A student may rank `electiveAssignment.maxRankedPicks` electives (5 at this school). `requireGiftedElective` is false until the school says every student must take a gifted elective.

## Another school

Copy `schools/template.js`, fill in the periods, lunch, rooms (or leave rooms empty), caps, core subjects, section counts, electives, and the PE waiver rule, and pass that object to `scheduleSchool`. The same rule list builds the schedule. It does not keep using Orlando Gifted Academy's numbers once you hand it a different file.

`validateSchool` runs when a school file loads. A broken file is rejected with a plain-English note that names the field, such as "periods must be a list of 1 to 10 periods; got 0".

## Optional draft helper

`draftSchedule(schoolData, requests)` can suggest placements. The rule list checks every suggestion. If a suggestion breaks a rule, it is thrown out and the rule list fills that schedule instead. The finished schedule cannot contain a conflict.

The helper shipped here is a deterministic stub used by tests. It is off unless a test turns it on. The student page does not call it. It does not use the network and it has no API key.

A real draft helper would have to run on a server the school controls. It must never receive real student names or records. Do not put that helper in this browser page.

Elective sections are smaller, about 12 to 28 seats. Competition courses are the smaller ones.

## Adding students

Use the form when you are typing one student at a time. The course boxes only accept a course from the list. If you already picked Spanish, Spanish 2 is greyed out and the menu says why. A class with no seats left is greyed out too.

Use the paste box when you already have a list. It is forgiving:

- Capital letters, spaces, and punctuation do not have to match. `span one`, `Span 1`, and `span I` all mean Spanish 1.
- Short names work when they are clear: `FLL 1`, `robotics 2`, `info tech 1`, `photo 1`, `art 1`, `debate 1`.
- Grades can look like `7`, `7th`, `seventh`, or `grade 7`.
- PE waiver can be yes, yeah, yep, true, 1, or waived. No, nope, false, 0, blank, or an empty waiver means the student still takes PE.
- A small typo can still match. The page tells you what it did, for example: Read "span one" as Spanish 1.
- If a name could be two courses, such as Quiz Bowl with no level, the page does not guess. It shows **Did you mean…?** with a button for each course. Click the right one and that student is added. You do not have to paste the list again.

A missing name, a grade that is not 6, 7, or 8, or a course that is not close to anything on the list is reported and skipped. Duplicate names are reported too. Student names are escaped before they are shown, so a name cannot turn into HTML.

## Manual override

After schedules exist, the override form can change one student. It still blocks:

- two classes from the same subject
- deleting a required class (Math, ELA, History, Science, and PE unless that student has a waiver)
- putting a student into a section that is already full, or into a period where that course does not meet

A 6th grader may be moved into a 7th or 8th grade section when a seat is open. Saving gives back the old seat and takes the new one.

In the manual editor, a class that would repeat a subject, fill a full section, book a teacher who is already teaching, or drop Math, ELA, History, Science, or PE is greyed out. The menu gives a short reason.

If a student still cannot be fully scheduled, or a save would break a rule, the page shows two to four fixes. Each button is already checked against the rules. One click applies it. Examples: move a class to a period with open seats, give the student a later choice that fits, swap two periods, or keep the schedule partial and flag it for an admin.

## What this demo does not do

- It does not look up last year's classes. If a student asks for Spanish 2, the program can place it. It does not know whether that student already took Spanish 1.
- It does not collect applications for competition courses. A requested competition course is placed when a seat is open.
- It does not move earlier students out of the way. If the school is over full, later students are marked partial instead of breaking the rules above.
- It does not store anything. There are no accounts, no database, and no real student records.
<h1>DYLAN STUFF</h1>
Keep the public preview separate from the school program. Use the Replit preview for demonstrations with fake data. Give each school an installable or portable copy that runs on its own computer; don’t use a public URL for real student files.

Keep school setup separate from student records. Save courses, sections, teachers, periods, and rules in a school file such as `schools/oga.js`. Copy `schools/template.js` for the next school. Import student data only when scheduling, and keep the generated schedule as a local file. If student history isn’t needed, don’t retain the roster after the session.

The optional draft helper is not part of the student page. A real one would have to run on a server the school controls, and it must never receive real student names or records. The rule list still checks every suggestion. The stub in this repo does not use the network.

Make saved setup recoverable. A named configuration file with backup and restore is safer than relying only on browser storage, which can be cleared. A local database such as SQLite is another option if the school needs schedule history; it doesn’t have to be cloud-hosted.

Make the privacy claim verifiable. The school version should have no analytics, cloud calls, remote fonts, or external services during use. Test its network activity and document the results before promising that student information stays on school grounds.

Validate the 2,000-student target with realistic schedules. The current demo’s seat limits won’t support that. Test using realistic sections and capacities, show clear warnings for students who can’t be placed, and avoid loading all 2,000 detailed schedules into the page at once.

Treat Skyward as file compatibility. Use the school’s required import/export templates to map columns and generate the correct output file. A live Skyward connection isn’t necessary for this workflow.
