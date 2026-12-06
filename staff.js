/*
 * Staff tools. Students do not see this block.
 * School rules, class banks, request files, and the master list.
 */
(function () {
  "use strict";

  var importedStudents = [];
  var pendingQuestions = [];

  function esc(value) {
    return SmartSchedule.escapeHtml(value);
  }

  function setStatus(id, text) {
    var node = document.getElementById(id);
    if (node) node.textContent = text || "";
  }

  function lunchSelect(id, selected, periodCount) {
    var select = document.getElementById(id);
    if (!select) return;
    var html = "";
    for (var period = 1; period < periodCount; period++) {
      html += "<option value='" + period + "'" + (Number(selected) === period ? " selected" : "") + ">After period " + period + "</option>";
    }
    select.innerHTML = html;
  }

  function fillSchoolRules() {
    var rules = SmartSchedule.getSchoolRules();
    document.getElementById("schoolName").value = rules.schoolName || "";
    document.getElementById("academicYear").value = rules.academicYear || "";
    document.getElementById("schoolPeriodCount").value = String(rules.periodCount || 7);
    lunchSelect("lunchAfterGrade6", rules.lunchAfterPeriodByGrade[6], rules.periodCount);
    lunchSelect("lunchAfterGrade7", rules.lunchAfterPeriodByGrade[7], rules.periodCount);
    lunchSelect("lunchAfterGrade8", rules.lunchAfterPeriodByGrade[8], rules.periodCount);
  }

  function readSchoolRules() {
    return {
      schoolName: document.getElementById("schoolName").value,
      academicYear: document.getElementById("academicYear").value,
      periodCount: Number(document.getElementById("schoolPeriodCount").value),
      lunchAfterPeriodByGrade: {
        6: Number(document.getElementById("lunchAfterGrade6").value),
        7: Number(document.getElementById("lunchAfterGrade7").value),
        8: Number(document.getElementById("lunchAfterGrade8").value)
      }
    };
  }

  function renderCoreBank() {
    var rows = SmartSchedule.getCoreClassBank().map(function (course) {
      return "<tr data-core-id='" + esc(course.id) + "'><td>" + esc(course.name) + "</td><td><input data-field='primaryTeacher' aria-label='Placeholder teacher for " +
        esc(course.name) + "' value='" + esc(course.primaryTeacher) + "'></td><td>" + esc(course.periods.join(", ")) + "</td><td>" + course.capacity + "</td></tr>";
    }).join("");
    document.getElementById("coreBankTable").innerHTML = "<table><thead><tr><th>Class</th><th>Placeholder teacher</th><th>Periods</th><th>Seats</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }

  function renderElectiveBank() {
    var rows = SmartSchedule.getElectiveClassBank().map(function (course) {
      var hidden = course.name === "Japanese 1" ? "Hidden from student picks" : "Shown to students";
      return "<tr data-elective-id='" + esc(course.id) + "'><td>" + esc(course.name) + "</td><td>" + hidden + "</td><td><input data-field='teacher' aria-label='Placeholder teacher for " +
        esc(course.name) + "' value='" + esc(course.teacher) + "'></td><td>" + esc(course.periods.join(", ")) + "</td><td>" + course.capacity + "</td></tr>";
    }).join("");
    document.getElementById("electiveBankTable").innerHTML = "<table><thead><tr><th>Class</th><th>Student list</th><th>Placeholder teacher</th><th>Periods</th><th>Seats</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }

  function saveCoreBank() {
    var current = SmartSchedule.getCoreClassBank();
    var next = current.map(function (course) {
      var row = document.querySelector("[data-core-id='" + course.id + "']");
      var input = row ? row.querySelector("[data-field='primaryTeacher']") : null;
      var copy = Object.assign({}, course, { periods: course.periods.slice() });
      if (input && input.value.trim()) copy.primaryTeacher = input.value.trim();
      return copy;
    });
    var outcome = SmartSchedule.setCoreClassBank(next);
    setStatus("coreBankMessage", outcome.ok ? "Core classes saved." : outcome.error);
  }

  function saveElectiveBank() {
    var current = SmartSchedule.getElectiveClassBank();
    var next = current.map(function (course) {
      var row = document.querySelector("[data-elective-id='" + course.id + "']");
      var input = row ? row.querySelector("[data-field='teacher']") : null;
      var copy = Object.assign({}, course, { periods: course.periods.slice(), grades: course.grades.slice() });
      if (input && input.value.trim()) copy.teacher = input.value.trim();
      return copy;
    });
    var outcome = SmartSchedule.setElectiveClassBank(next);
    setStatus("electiveBankMessage", outcome.ok ? "Electives saved." : outcome.error);
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function exportSetup() {
    var backup = SmartSchedule.createClassBankBackup(SmartSchedule.getClassBankConfiguration());
    download("school-setup.json", JSON.stringify(backup, null, 2), "application/json");
    setStatus("setupBackupMessage", "Setup file downloaded. It has no student names.");
  }

  function restoreSetup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var outcome = SmartSchedule.restoreClassBankBackup(String(reader.result || ""));
      setStatus("setupBackupMessage", outcome.ok ? "Setup restored." : outcome.error);
      if (outcome.ok) {
        fillSchoolRules();
        renderCoreBank();
        renderElectiveBank();
      }
    };
    reader.readAsText(file);
  }

  function downloadTemplate() {
    download(
      "course-requests.csv",
      "Name,Grade,PE Waiver,Choice 1,Choice 2,Choice 3,Choice 4,Choice 5\nDemo Student 1,6,No,Spanish 1,French 1\n",
      "text/csv"
    );
  }

  function showQuestions(questions) {
    pendingQuestions = questions || [];
    var box = document.getElementById("importQuestions");
    box.innerHTML = pendingQuestions.map(function (question) {
      if (!question.pending.length) return "";
      var problem = question.pending[0];
      var buttons = problem.options.map(function (course) {
        return "<button type='button' class='btn btn-secondary' data-answer-question='" + esc(question.id) + "' data-course='" + esc(course) + "'>" + esc(course) + "</button>";
      }).join("");
      return "<div class='msg msg-note'><strong>Did you mean…?</strong><p>" + esc(question.name) + " wrote \"" + esc(problem.typed) + "\".</p>" + buttons + "</div>";
    }).join("");
  }

  function importFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed = SmartSchedule.parseStudentCsv(String(reader.result || ""));
      importedStudents = parsed.students || [];
      var hard = (parsed.errors || []).filter(function (error) { return !error.questionId; });
      document.getElementById("importMessage").innerHTML = hard.length ? SmartSchedule.formatImportReport(hard, importedStudents.length) : "";
      showQuestions(parsed.questions || []);
      setStatus("importFileStatus", importedStudents.length + " student" + (importedStudents.length === 1 ? "" : "s") + " ready. Up to 2,000 students per import session.");
    };
    reader.readAsText(file);
  }

  function scheduleStudents(students, label) {
    var names = SmartSchedule.defaultTeacherNames();
    SmartSchedule.getCoreClassBank().forEach(function (course) {
      if (names[course.grade]) names[course.grade][course.subject] = course.primaryTeacher;
    });
    var output = SmartSchedule.generateSchedules(students, names);
    window.StaffRun = { results: output.results, sections: output.sections, warnings: output.warnings || [] };
    document.getElementById("summaryOutput").textContent = label + ": " + output.results.length + " schedules.";
    renderMasterList();
  }

  function renderMasterList() {
    var run = window.StaffRun;
    var container = document.getElementById("masterScheduleOutput");
    if (!run || !run.results || !run.results.length) {
      container.innerHTML = "<div class='master-empty'>Make schedules to build the master list.</div>";
      return;
    }
    var periods = SmartSchedule.buildMasterList(run.results, run.sections || {});
    var html = "<div class='master-period-tabs' role='tablist' aria-label='Schedule periods'>";
    periods.forEach(function (periodData, index) {
      html += "<button type='button' role='tab' data-master-tab='" + periodData.period + "' aria-selected='" + (index === 0 ? "true" : "false") + "'>Period " + periodData.period + "</button>";
    });
    html += "</div>";
    periods.forEach(function (periodData, index) {
      html += "<div class='master-period-panel' data-master-panel='" + periodData.period + "'" + (index === 0 ? "" : " hidden") + ">";
      periodData.sections.forEach(function (section) {
        html += "<article class='master-section-card'><div class='master-section-heading'><strong>" + esc(section.course) + "</strong><div class='master-section-meta'>" +
          esc(section.teacher || "Placeholder teacher") + " · " + section.students.length + " / " + section.capacity + " seats</div>" +
          "<button type='button' class='master-move-here' data-drop-period='" + periodData.period + "' data-drop-section='" + esc(section.id) + "' hidden>Move here</button></div><ul>";
        section.students.forEach(function (student) {
          html += "<li><button type='button' class='master-student-chip' data-result-index='" + Number(student.resultIndex) +
            "' data-source-period='" + periodData.period + "'>" + esc(student.name) + "</button></li>";
        });
        html += "</ul></article>";
      });
      html += "</div>";
    });
    container.innerHTML = html;
    bindMasterList(container);
  }

  var pendingMove = null;

  function bindMasterList(container) {
    container.querySelectorAll("[data-master-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var period = tab.getAttribute("data-master-tab");
        container.querySelectorAll("[data-master-tab]").forEach(function (other) {
          other.setAttribute("aria-selected", other === tab ? "true" : "false");
        });
        container.querySelectorAll("[data-master-panel]").forEach(function (panel) {
          panel.hidden = panel.getAttribute("data-master-panel") !== period;
        });
      });
    });
    container.querySelectorAll(".master-student-chip").forEach(function (button) {
      button.addEventListener("click", function () {
        pendingMove = {
          resultIndex: Number(button.getAttribute("data-result-index")),
          sourcePeriod: Number(button.getAttribute("data-source-period"))
        };
        container.querySelectorAll(".master-move-here").forEach(function (move) {
          var same = Number(move.getAttribute("data-drop-period")) === pendingMove.sourcePeriod;
          move.hidden = !same;
        });
        setStatus("masterEditMessage", "Selected a student in period " + pendingMove.sourcePeriod + ". Choose Move here in that same period.");
      });
    });
    container.querySelectorAll(".master-move-here").forEach(function (button) {
      button.addEventListener("click", function () {
        moveStudent(pendingMove, Number(button.getAttribute("data-drop-period")), button.getAttribute("data-drop-section"));
      });
    });
  }

  function moveStudent(move, targetPeriod, targetSectionId) {
    if (!move) return;
    if (move.sourcePeriod !== targetPeriod) {
      setStatus("masterEditMessage", "Moves must stay within the same period.");
      return;
    }
    var run = window.StaffRun;
    var result = run.results[move.resultIndex];
    var coursesByPeriod = {};
    var sectionIdsByPeriod = {};
    for (var period = 1; period <= SmartSchedule.getPeriodCount(); period++) {
      var assignment = result.schedule[period];
      if (!assignment) {
        setStatus("masterEditMessage", "This schedule is missing a period, so it was not moved.");
        return;
      }
      coursesByPeriod[period] = assignment.course;
      sectionIdsByPeriod[period] = assignment.sectionId;
    }
    var target = null;
    Object.keys(run.sections).some(function (course) {
      target = run.sections[course].find(function (section) { return section.id === targetSectionId; }) || null;
      return Boolean(target);
    });
    if (!target) return;
    coursesByPeriod[targetPeriod] = target.course;
    sectionIdsByPeriod[targetPeriod] = target.id;
    var outcome = SmartSchedule.applyManualOverride(result, coursesByPeriod, run.sections, {
      allowRuleExceptions: true,
      sectionIdsByPeriod: sectionIdsByPeriod
    });
    pendingMove = null;
    if (!outcome.ok) {
      setStatus("masterEditMessage", outcome.error);
      return;
    }
    setStatus("masterEditMessage", "Manual changes update schedule data. Seats were updated.");
    renderMasterList();
  }

  document.getElementById("schoolPeriodCount").addEventListener("change", function () {
    var count = Number(document.getElementById("schoolPeriodCount").value);
    lunchSelect("lunchAfterGrade6", 4, count);
    lunchSelect("lunchAfterGrade7", 5, count);
    lunchSelect("lunchAfterGrade8", 5, count);
  });
  document.getElementById("saveSchoolRulesButton").addEventListener("click", function () {
    var outcome = SmartSchedule.setSchoolRules(readSchoolRules());
    setStatus("schoolRulesMessage", outcome.ok ? "School rules saved." : outcome.error);
    if (outcome.ok) fillSchoolRules();
  });
  document.getElementById("saveCoreBankButton").addEventListener("click", saveCoreBank);
  document.getElementById("saveElectiveBankButton").addEventListener("click", saveElectiveBank);
  document.getElementById("exportSetupBackupButton").addEventListener("click", exportSetup);
  document.getElementById("restoreSetupBackupFile").addEventListener("change", function (event) {
    restoreSetup(event.target.files && event.target.files[0]);
    event.target.value = "";
  });
  document.getElementById("downloadStudentCsvTemplate").addEventListener("click", downloadTemplate);
  document.getElementById("studentRequestCsv").addEventListener("change", function (event) {
    importFile(event.target.files && event.target.files[0]);
    event.target.value = "";
  });
  document.getElementById("scheduleImportedButton").addEventListener("click", function () {
    if (!importedStudents.length) {
      setStatus("importFileStatus", "Add a request file first.");
      return;
    }
    scheduleStudents(importedStudents, "Imported students");
  });
  document.getElementById("runPracticeButton").addEventListener("click", function () {
    scheduleStudents(SmartSchedule.createDemoStudents(), "10 made-up students");
  });
  document.getElementById("importQuestions").addEventListener("click", function (event) {
    var button = event.target.closest("[data-answer-question]");
    if (!button) return;
    var id = button.getAttribute("data-answer-question");
    var course = button.getAttribute("data-course");
    var index = -1;
    for (var i = 0; i < pendingQuestions.length; i++) {
      if (pendingQuestions[i].id === id) index = i;
    }
    if (index < 0) return;
    var outcome = SmartSchedule.answerImportQuestion(pendingQuestions[index], course);
    if (!outcome.ok) {
      setStatus("importFileStatus", outcome.error);
      return;
    }
    if (!outcome.done) {
      pendingQuestions[index] = outcome.question;
      showQuestions(pendingQuestions);
      return;
    }
    pendingQuestions.splice(index, 1);
    importedStudents.push(outcome.student);
    showQuestions(pendingQuestions);
    setStatus("importFileStatus", importedStudents.length + " students ready. Nothing was guessed.");
  });

  fillSchoolRules();
  renderCoreBank();
  renderElectiveBank();
})();
