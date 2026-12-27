/* ---------- v47: the grading screens (Claude's design) ----------
   Screen 1 sits in Settings. Screens 2, 3, 3b and the student calculation open as
   full-height panels, like the rest of the app's dialogs. */
let GRD = null,
  GRP = "",
  GR_STUDENT = "",
  GR_WHATIF = null,
  GR_ERR = "",
  GR_TRY = {};

const grDraft = () => (GRD = GRD || grClone(grModel()));
const grCourse = () =>
  [S.cfg && S.cfg.course && S.cfg.course.code, S.cfg && S.cfg.course && S.cfg.course.name]
    .filter(Boolean)
    .join(" · ") || "This course";
const grMaxTotal = (m) => m.mid.max + m.cw.max + m.pr.max + m.fin.max;
const grPct = (v, max) => (max > 0 && v != null ? grRound2((v / max) * 100) : null);

function grPanel(kind, id) {
  GRP = kind;
  GR_ERR = "";
  GR_STUDENT = id || "";
  if (kind !== "student") GRD = grClone(grModel());
  if (kind === "cw") GR_TRY = { q1: 8, q2: 4, q3: 6, proj: 8 };
  if (kind === "pr") GR_TRY = { att: 3, pf: 4, e1: 5.25 };
  if (kind === "att") GR_TRY = {};
  if (kind === "student") GR_WHATIF = null;
  grPaint();
}
function grClose() {
  GRP = "";
  GRD = null;
  $("#modal").innerHTML = "";
}
function grPaint() {
  if (!GRP) return;
  const body =
    GRP === "cw"
      ? grCwScreen()
      : GRP === "pr"
        ? grPrScreen()
        : GRP === "att"
          ? grAttScreen()
          : GRP === "student"
            ? grStudentScreen()
            : GRP === "values"
              ? grValuesScreen()
              : grPickStudentScreen();
  $("#modal").innerHTML = `<div class="ov gr"><div class="card grpanel">${body}</div></div>`;
  const el = $("#modal .grbody");
  if (el && GR_SCROLL) el.scrollTop = GR_SCROLL;
}
let GR_SCROLL = 0;
function grKeepScroll() {
  const el = $("#modal .grbody");
  GR_SCROLL = el ? el.scrollTop : 0;
}
function grHead(title, sub) {
  return `<div class=grhead><button class=g onclick="grBack()">‹ Back</button><div class=grht><b>${esc(title)}</b><span class=m>${esc(sub || "")}</span></div></div>`;
}
function grBack() {
  grKeepScroll();
  if (GRP === "att") return grPanel("pr");
  if (GRP === "student") return grClose();
  grClose();
  render();
}

/* ---------- screen 1: the grading list, inside Settings ---------- */
function grSettingsCard() {
  const m = grModel(),
    admin = !!S.admin,
    row = (kind, name, max, summary) =>
      `<button class=grrow ${admin ? "" : "ro"} onclick="grPanel('${kind}')">
        <span class=grrowtop><b>${esc(name)}</b><span class=grpts>${grFmt(max)} ›</span></span>
        <span class=grsub>${esc(summary)}</span>
        <span class=grhint>${admin ? "Tap to change the rule." : "Only the admin can change this."}</span>
      </button>`;
  return `<div class=card><h3>Grading</h3><p class=m>${esc(grCourse())}</p>
${row("cw", "Class work", m.cw.max, grCwSummary(m))}
${row("pr", "Practical", m.pr.max, grPrSummary(m))}
<p class=m>Midterm (${grFmt(m.mid.max)}) and Final (${grFmt(m.fin.max)}): nothing to set up. You type the marks in Grades.</p>
<p class=m>Total Coursework ${grFmt(m.mid.max + m.cw.max + m.pr.max)} · Total ${grFmt(grMaxTotal(m))}</p>
<div class=row><button class=g onclick="grPanel('pick')">Check with a student</button>${admin ? `<button class=g onclick="grPanel('values')">Mark values</button>` : ""}</div></div>`;
}

/* ---------- mark values ---------- */
function grValuesScreen() {
  const m = grDraft(),
    v = (path, label, hint) =>
      `<label>${esc(label)}<input inputmode=decimal value="${grFmt(grNumAt(m, path))}" onchange="grSetNum('${path}',this.value)"><span class=m>${esc(hint || "")}</span></label>`;
  return `${grHead("Mark values", grCourse())}<div class=grbody>
<p class=m>The official sheet is Midterm 10 + Class work 20 + Practical 30 = Total Coursework 60, plus Final 40 = Total 100. Change them only if your course really is weighted differently.</p>
${v("mid.max", "Midterm", "Typed in Grades")}
${v("cw.max", "Class work", "Quizzes + project")}
${v("pr.max", "Practical", "Attendance + portfolio + exams")}
${v("fin.max", "Final", "Typed in Grades")}
<div class=grfoot><b>Total ${grFmt(m.mid.max + m.cw.max + m.pr.max + m.fin.max)}</b></div>
${grErrBox()}
<button class=wide onclick="grSaveDraft()">Save</button>
<p class=m>Changing a maximum does not change a mark that is already saved. A mark of 8 out of 10 stays 8.</p>
</div>`;
}
const grNumAt = (o, path) => {
  const p = path.split(".");
  let x = o;
  for (const k of p) x = x == null ? null : x[k];
  return x;
};

/* ---------- screen 2: class work ---------- */
function grCwScreen() {
  const m = grDraft(),
    cw = m.cw,
    quizzes = cw.quizzes,
    rows = quizzes.map((q, i) => ({
      k: q.k,
      n: q.n,
      out: q.out,
      v: GR_TRY["q" + (i + 1)],
      entered: GR_TRY["q" + (i + 1)] != null,
    })),
    agg = grAggregate(rows, cw.agg, cw.custom, cw.quizPart),
    proj = GR_TRY.proj,
    total = agg.value != null && proj != null ? grRound2(agg.value + proj) : null,
    pick = (id, name, note) => {
      const r =
        id === "custom"
          ? grAggregate(rows, "custom", cw.custom, cw.quizPart)
          : grAggregate(rows, id, cw.custom, cw.quizPart);
      return `<button class="grpickrow ${cw.agg === id ? "on" : ""}" onclick="grAgg('${id}')">
        <span class=grpickt><b>${esc(name)}</b><span class=m>${esc(note)}</span></span>
        <span class=grpickv>${r.value == null ? "—" : grFmt(r.value)}</span></button>`;
    };
  return `${grHead("Class work", grFmt(cw.max) + " marks · " + grCourse())}<div class=grbody>
<div class=grtwo>
  <label>Quizzes<span class=grstep><button class=g onclick="grSplit('quiz',-1)">−</button><input inputmode=decimal value="${grFmt(cw.quizPart)}" onchange="grSplitSet('quiz',this.value)"><button class=g onclick="grSplit('quiz',1)">+</button></span></label>
  <label>Project<span class=grstep><button class=g onclick="grSplit('proj',-1)">−</button><input inputmode=decimal value="${grFmt(cw.project.max)}" onchange="grSplitSet('proj',this.value)"><button class=g onclick="grSplit('proj',1)">+</button></span></label>
</div>
<div class=grline><span>Quizzes</span><span class=grstep><button class=g onclick="grQuizCount(-1)">−</button><b>${quizzes.length}</b><button class=g onclick="grQuizCount(1)">+</button></span></div>
<table class=grmini><tr><th>Name</th><th>Out of</th><th>Try a mark</th></tr>
${quizzes
  .map(
    (q, i) => `<tr><td><input value="${esc(q.n)}" onchange="grQuizSet(${i},'n',this.value)"></td>
<td><input inputmode=decimal value="${grFmt(q.out)}" onchange="grQuizSet(${i},'out',this.value)"></td>
<td><input inputmode=decimal placeholder="—" value="${GR_TRY["q" + (i + 1)] ?? ""}" onchange="grTry('q${i + 1}',this.value)"></td></tr>`,
  )
  .join("")}</table>
${cw.project.max > 0 ? `<div class=grline><span>Project mark to try</span><input class=grshort inputmode=decimal placeholder="—" value="${GR_TRY.proj ?? ""}" onchange="grTry('proj',this.value)"></div>` : ""}
<h4>How do quizzes count?</h4>
${GR_AGG.map(([id, name, note]) =>
  id === "custom"
    ? pick(id, name, note) +
      (cw.agg === "custom"
        ? `<div class=grline><span>Count the best</span><input class=grshort inputmode=decimal value="${grNum(cw.custom.n)}" onchange="grCustom('n',this.value)"><select onchange="grCustom('mode',this.value)"><option value="avg" ${cw.custom.mode === "avg" ? "selected" : ""}>average of them</option><option value="sum" ${cw.custom.mode === "sum" ? "selected" : ""}>added together</option></select></div>`
        : "")
    : pick(id, name, note),
).join("")}
<div class=grfoot>Quizzes ${grFmt(agg.value)} + Project ${grFmt(proj)}<span class=m>with the marks you tried</span></div>
<div class=grtotal>${grFmt(total)} <span>/ ${grFmt(cw.max)}</span></div>
${grErrBox()}
<button class=wide onclick="grSaveDraft()">Save</button>
<p class=m>Marks already entered are recalculated.</p>
</div>`;
}

/* ---------- screen 3: practical ---------- */
function grPrScreen() {
  const m = grDraft(),
    pr = m.pr,
    att = pr.att,
    examPart = grRound2(pr.max - att.max - pr.portfolio.max),
    table = grAttTable(att, grSessions()),
    attTry = GR_TRY.att == null ? null : GR_TRY.att,
    fake = { rules: att.rules, elseMarks: att.elseMarks, max: att.max, perSession: att.perSession },
    attMarks = grAttEval(
      { att: Object.fromEntries(rng(grSessions()).map((w) => [w, w <= attTry ? "P" : "A"])) },
      fake,
    ).value,
    rows = pr.exams.map((e, i) => ({
      k: e.k,
      n: e.n,
      out: e.out,
      v: GR_TRY["e" + (i + 1)],
      entered: GR_TRY["e" + (i + 1)] != null,
    })),
    ea = grAggregate(rows, pr.examAgg === "sum" ? "sumAll" : "avgAll", null, examPart),
    pf = GR_TRY.pf,
    total =
      attMarks != null && pf != null && ea.value != null
        ? grRound2(attMarks + pf + ea.value)
        : null;
  return `${grHead("Practical", grFmt(pr.max) + " marks · " + grCourse())}<div class=grbody>
<p class=m>Change attendance or portfolio. Exams get the rest.</p>
<div class=grtwo>
  <label>Attendance<span class=grstep><button class=g onclick="grPrPart('att',-1)">−</button><input inputmode=decimal value="${grFmt(att.max)}" onchange="grPrPartSet('att',this.value)"><button class=g onclick="grPrPart('att',1)">+</button></span></label>
  <label>Portfolio<span class=grstep><button class=g onclick="grPrPart('pf',-1)">−</button><input inputmode=decimal value="${grFmt(pr.portfolio.max)}" onchange="grPrPartSet('pf',this.value)"><button class=g onclick="grPrPart('pf',1)">+</button></span></label>
</div>
<div class=grline><span>Exams</span><span class=grstep><b>${grFmt(examPart)}</b></span></div>
<h4>Attendance</h4>
<div class=grrules>${att.perSession ? "<div>Each session attended gives " + grFmt(grRound2(att.max / grSessions())) + " marks</div>" : (att.rules || []).map((r) => `<div>${esc(grRuleText(r))}</div>`).join("")}<div>Otherwise: ${grFmt(att.elseMarks)} marks</div></div>
<div class=grladder>${table.map((t) => `<span>${t.from === t.to ? t.from : t.from + "–" + t.to}</span>`).join("")}<span class=grsublabel>sessions</span></div>
<div class=grladder>${table.map((t) => `<span>${grFmt(t.marks)}</span>`).join("")}<span class=grsublabel>marks</span></div>
<button class=g onclick="grPanel('att')">Change the rule</button>
<h4>Portfolio</h4>
<div class=grline><span>Marks</span><span class=grstep><button class=g onclick="grPrPart('pf',-1)">−</button><b>${grFmt(pr.portfolio.max)}</b><button class=g onclick="grPrPart('pf',1)">+</button></span></div>
<h4>Exams</h4>
<div class=grline><span>How many</span><span class=grstep><button class=g onclick="grExamCount(-1)">−</button><b>${pr.exams.length}</b><button class=g onclick="grExamCount(1)">+</button></span></div>
<table class=grmini><tr><th>Name</th><th>Out of</th><th>Try a mark</th></tr>
${pr.exams
  .map(
    (e, i) => `<tr><td><input value="${esc(e.n)}" onchange="grExamSet(${i},'n',this.value)"></td>
<td><input inputmode=decimal value="${grFmt(e.out)}" onchange="grExamSet(${i},'out',this.value)"></td>
<td><input inputmode=decimal placeholder="—" value="${GR_TRY["e" + (i + 1)] ?? ""}" onchange="grTry('e${i + 1}',this.value)"></td></tr>`,
  )
  .join("")}</table>
${pr.exams.length > 1 ? `<h4>How do exams count?</h4>
<button class="grpickrow ${pr.examAgg !== "sum" ? "on" : ""}" onclick="grExamAgg('avg')"><span class=grpickt><b>Average of all</b><span class=m>Each exam counts the same</span></span><span class=grpickv>${grAggregate(rows, "avgAll", null, examPart).value == null ? "—" : grFmt(grAggregate(rows, "avgAll", null, examPart).value)}</span></button>
<button class="grpickrow ${pr.examAgg === "sum" ? "on" : ""}" onclick="grExamAgg('sum')"><span class=grpickt><b>Add all</b><span class=m>Marks added, stops at the part</span></span><span class=grpickv>${grAggregate(rows, "sumAll", null, examPart).value == null ? "—" : grFmt(grAggregate(rows, "sumAll", null, examPart).value)}</span></button>`
    : `<p class=m>With one exam, its mark is scaled to ${grFmt(examPart)}.</p>`}
<div class=grline><span>Attendance mark to try</span><span class=grstep><button class=g onclick="grTry('att',-1)">−</button><b>${attTry == null ? "—" : attTry}</b><button class=g onclick="grTry('att',1)">+</button></span></div>
<div class=grfoot>Attendance ${grFmt(attMarks)} + Portfolio ${grFmt(pf)} + Exams ${grFmt(ea.value)}</div>
<div class=grtotal>${grFmt(total)} <span>/ ${grFmt(pr.max)}</span></div>
${grErrBox()}
<button class=wide onclick="grSaveDraft()">Save</button>
<p class=m>Marks already entered are recalculated.</p>
</div>`;
}

/* ---------- screen 3b: the attendance rule ---------- */
function grAttScreen() {
  const m = grDraft(),
    att = m.pr.att,
    max = att.max,
    sessions = grSessions(),
    table = grAttTable(att, sessions),
    ready = GR_READY.map(
      ([id, name, note]) =>
        `<button class="grpickrow ${(att.perSession ? "equal" : att.readyId) === id ? "on" : ""}" onclick="grReady('${id}')"><span class=grpickt><b>${esc(name)}</b><span class=m>${esc(note)}</span></span></button>`,
    ).join("");
  return `${grHead("Attendance rule", grFmt(max) + " marks · " + sessions + " sessions")}<div class=grbody>
<h4>Pick a rule</h4>
${ready}
<h4>My own conditions</h4>
<p class=m>Checked from the top. The first true line wins.</p>
${(att.rules || [])
  .map(
    (r, i) => `<div class=grrule>
<div class=grrulerow><span class=grrulel>${i ? "Or else, if" : "If"}</span>
<select onchange="grRule(${i},'basis',this.value)">${GR_BASIS.map(([v, n]) => `<option value="${v}" ${r.basis === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
<select onchange="grRule(${i},'op',this.value)">${GR_OPS.map(([v, n]) => `<option value="${v}" ${r.op === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
<div class=grrulerow><input class=grshort inputmode=decimal value="${grNum(r.n)}" onchange="grRule(${i},'n',this.value)">
<span>give</span><input class=grshort inputmode=decimal value="${grFmt(r.marks)}" onchange="grRule(${i},'marks',this.value)">
<span>marks</span><button class="g grdel" onclick="grRuleDel(${i})">Remove</button></div></div>`,
  )
  .join("")}
${(att.rules || []).length < 4 ? `<button class=g onclick="grRuleAdd()">+ Add a line</button>` : `<p class=m>Four lines is the limit. Anything harder goes in the formula box.</p>`}
<div class=grrule><span class=grrulel>Otherwise</span><span>give</span><input class=grshort inputmode=decimal value="${grFmt(att.elseMarks)}" onchange="grRuleElse(this.value)"><span>marks</span></div>
<details class=adv><summary>Write it as an Excel formula instead</summary>
<p class=m>Example: <code>=IF(sessions&gt;=2,5,IF(sessions=1,2.5,0))</code>. Use sessions, missed or percent.</p>
<textarea id=grformula rows=3 placeholder="${esc(grFormulaOf(att))}">${esc(att.formula || "")}</textarea>
<div class=row><button class=g onclick="grFormulaApply()">Use this formula</button><button class=g onclick="grFormulaCopy()">Show the nested IF</button></div>
<p class=m id=grformulanote>${esc(grFormulaOf(att))}</p>
</details>
<h4>What students will get</h4>
<div class=grladder>${table.map((t) => `<span>${t.from === t.to ? t.from : t.from + "–" + t.to}</span>`).join("")}<span class=grsublabel>${att.basis === "percent" ? "percent" : "sessions"}</span></div>
<div class=grladder>${table.map((t) => `<span>${grFmt(t.marks)}</span>`).join("")}<span class=grsublabel>marks</span></div>
${grErrBox()}
<button class=wide onclick="grSaveDraft()">Done</button>
</div>`;
}

/* ---------- screen 4: the student calculation ---------- */
function grStudentScreen() {
  const s = S.studs.find((x) => x._ === GR_STUDENT);
  if (!s) return `${grHead("Student calculation", "")}<div class=grbody><p class=m>That student is not in the loaded list.</p></div>`;
  const opt = GR_WHATIF == null ? null : { attOverride: GR_WHATIF },
    r = grCalc(s, opt),
    d = r.det,
    m = d.m,
    tot = d.tot,
    row = (label, value, max) =>
      `<div class=grcalcbox><span>${esc(label)}</span><b>${grFmt(value)}</b><span class=m>/${grFmt(max)}</span></div>`;
  const quizRows =
    m.cw.mode === "parts"
      ? d.cw.quizzes
          .map(
            (q) => `<div class=grcalcline><span>${esc(q.n)}</span><span class=m>${q.mark == null ? "not entered" : grFmt(q.mark) + "/" + grFmt(q.out)}</span><span class="grtag ${q.dropped ? "off" : q.mark == null ? "none" : ""}">${q.dropped ? "Dropped" : q.mark == null ? "Not entered" : "Counts"}</span></div>`,
          )
          .join("") +
        `<div class=grcalcline><span>Project</span><span class=m>${d.cw.project.mark == null ? "not entered" : grFmt(d.cw.project.mark) + "/" + grFmt(d.cw.project.max)}</span><span class="grtag ${d.cw.project.mark == null ? "none" : ""}">${d.cw.project.mark == null ? "Not entered" : "Counts"}</span></div>`
      : "";
  const att = d.pr.att || {},
    attLines = (att.lines || [])
      .map(
        (l) => `<div class="grcalcline ${l.hit ? "hit" : "miss"}"><span>${l.hit ? "✓ " : "· "}${esc(grRuleText(l))}</span><span class=m>${esc(grBasisName(l.basis))} = ${l.v}</span></div>`,
      )
      .join("");
  const examRows =
    m.pr.mode === "parts"
      ? d.pr.exams
          .map(
            (e) => `<div class=grcalcline><span>${esc(e.n)}</span><span class=m>${e.mark == null ? "not entered" : grFmt(e.mark) + "/" + grFmt(e.out)}</span><span class="grtag ${e.mark == null ? "none" : ""}">${e.mark == null ? "Not entered" : "Counts"}</span></div>`,
          )
          .join("")
      : "";
  return `${grHead("Student calculation", "From Grades · " + grCourse())}<div class=grbody>
<div class=grwho><div><b>${esc(s.nm || "Unnamed student")}</b><span class=m>${esc(s.sid || "No ID")} · attended ${attN(s)} of ${grSessions()}</span></div>
<div class=grbig><b>${tot.shown == null ? "—" : grFmt(tot.shown)}</b><span class=m>out of ${grFmt(tot.max)}</span></div></div>
<div class=grcalcrow>${row("Midterm", d.mid.value, m.mid.max)}${row("Class work", d.cw.value, m.cw.max)}${row("Practical", d.pr.value, m.pr.max)}${row("Final", d.fin.value, m.fin.max)}</div>
<div class=grcard><h4>Midterm</h4><div class=grcalcline><span>Typed mark</span><span class=m>${d.mid.value == null ? "not entered" : grFmt(d.mid.value) + "/" + grFmt(m.mid.max)}</span></div></div>
<div class=grcard><h4>Class work <span class=m>${grFmt(d.cw.value)} / ${grFmt(m.cw.max)}</span></h4>
${quizRows}
<div class=grcalcline><span><b>Quizzes ${grFmt(d.cw.quizValue)} + Project ${grFmt(d.cw.projectValue)}</b></span><span class=m>${esc((GR_AGG.find((a) => a[0] === m.cw.agg) || GR_AGG[0])[1])}</span></div>
<p class=m>Tap a quiz in Grades to change it: mark, absent, or clear.</p></div>
<div class=grcard><h4>Practical <span class=m>${grFmt(d.pr.value)} / ${grFmt(m.pr.max)}</span></h4>
<div class=grcalcline><span><b>Attendance</b></span><span class=m>${grFmt(d.pr.att.value)} / ${grFmt(m.pr.att.max)}</span></div>
<p class=m>Attended ${att.basis ? att.basis.attended : attN(s)} of ${grSessions()}${att.basis ? " · missed " + att.basis.missed : ""}</p>
${attLines || `<p class=m>${esc(att.text || "")}</p>`}
<div class=grline><span>Try other attendance</span><span class=grstep><button class=g onclick="grWhatIf(-1)">−</button><b>${GR_WHATIF == null ? att.basis.attended : GR_WHATIF}</b><button class=g onclick="grWhatIf(1)">+</button>${GR_WHATIF == null ? "" : '<button class=g onclick="grWhatIf(null)">Reset</button>'}</span></div>
${m.pr.portfolio.max > 0 ? `<div class=grcalcline><span>Portfolio</span><span class=m>${d.pr.portfolio.mark == null ? "not entered" : grFmt(d.pr.portfolio.mark) + "/" + grFmt(m.pr.portfolio.max)}</span></div>` : ""}
${examRows}
<div class=grcalcline><span><b>Attendance ${grFmt(d.pr.att.value)} + Portfolio ${grFmt(d.pr.portfolioValue)} + Exams ${grFmt(d.pr.examValue)}</b></span></div></div>
<div class=grcard><h4>Total Coursework <span class=m>${grFmt(d.cwk.value)} / ${grFmt(d.cwk.max)}</span></h4><div class=grcalcline><span>${grFmt(d.mid.value)} + ${grFmt(d.cw.value)} + ${grFmt(d.pr.value)}</span></div></div>
<div class=grcard><h4>Final <span class=m>${grFmt(d.fin.value)} / ${grFmt(m.fin.max)}</span></h4></div>
<div class=grcard><h4>Total <span class=m>${tot.shown == null ? "—" : grFmt(tot.shown)} / ${grFmt(tot.max)}</span></h4>
<div class=grcalcline><span>${grFmt(d.cwk.value)} + ${grFmt(d.fin.value)} = ${grFmt(tot.raw)}${tot.raw == null ? "" : ", shown as " + grFmt(tot.shown)}</span></div></div>
<p class=m>A mark that is not entered yet leaves the total empty instead of counting it as zero.</p>
</div>`;
}

/* ---------- picking a student ---------- */
function grPickStudentScreen() {
  const list = (S.gl ? LS(S.gl) : S.studs.slice()).filter((s) => !s.archived).sort(serialCmp).slice(0, 60);
  return `${grHead("Check with a student", grCourse())}<div class=grbody>
<p class=m>Open a student's calculation and see how the number was reached.</p>
${list.length ? list.map((s) => `<button class=grpickrow onclick="grPanel('student','${s._}')"><span class=grpickt><b>${esc(s.nm || "Unnamed")}</b><span class=m>${esc(s.sid || "")} · ${esc(labName(s.lab))}</span></span><span class=grpickv>${grFmt(grCalc(s).det.tot.shown)}</span></button>`).join("") : '<p class=m>No students are loaded on this screen. Open Grades first.</p>'}
</div>`;
}

/* ---------- draft edits ---------- */
const grErrBox = () => (GR_ERR ? `<p class=e>${esc(GR_ERR)}</p>` : "");
function grSetNum(path, v) {
  const m = grDraft(),
    n = +v;
  if (!Number.isFinite(n) || n < 0) {
    GR_ERR = "Enter a number of 0 or more.";
    return grPaint();
  }
  const p = path.split(".");
  let o = m;
  for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
  o[p[p.length - 1]] = n;
  if (path === "mid.max" || path === "cw.max" || path === "pr.max" || path === "fin.max")
    grRebalance();
  GR_ERR = "";
  grKeepScroll();
  grPaint();
}
/* keep the parts adding up to their column */
function grRebalance() {
  const m = grDraft(),
    cw = m.cw,
    pr = m.pr;
  if (cw.mode === "parts") {
    cw.project.max = Math.max(0, grRound2(cw.max - cw.quizPart));
    if (cw.project.max === 0 && cw.quizPart > cw.max) cw.quizPart = cw.max;
    if (cw.quizPart > cw.max) {
      cw.quizPart = cw.max;
      cw.project.max = 0;
    }
  }
  if (pr.mode === "parts") {
    if (pr.att.max + pr.portfolio.max > pr.max)
      pr.portfolio.max = Math.max(0, grRound2(pr.max - pr.att.max));
    pr.examPart = Math.max(0, grRound2(pr.max - pr.att.max - pr.portfolio.max));
  }
}
function grSplit(which, d) {
  const m = grDraft(),
    cw = m.cw;
  if (which === "quiz") cw.quizPart = Math.max(0, Math.min(cw.max, grRound2(cw.quizPart + d)));
  else cw.project.max = Math.max(0, Math.min(cw.max, grRound2(cw.project.max + d)));
  cw.quizPart = grRound2(cw.max - cw.project.max);
  grKeepScroll();
  grPaint();
}
function grSplitSet(which, v) {
  const m = grDraft(),
    cw = m.cw,
    n = Math.max(0, Math.min(cw.max, +v || 0));
  if (which === "quiz") cw.quizPart = grRound2(n);
  cw.project.max = grRound2(cw.max - cw.quizPart);
  grKeepScroll();
  grPaint();
}
function grQuizCount(d) {
  const m = grDraft(),
    qs = m.cw.quizzes;
  if (d > 0 && qs.length < 3) {
    const n = qs.length + 1,
      key = grFreeKey("q" + n);
    qs.push({ k: key, n: "Quiz " + n, out: 10 });
  } else if (d < 0 && qs.length > 1) qs.pop();
  grKeepScroll();
  grPaint();
}
function grExamCount(d) {
  const m = grDraft(),
    xs = m.pr.exams;
  if (d > 0 && xs.length < 2) {
    const n = xs.length + 1,
      key = grFreeKey("pe" + n);
    xs.push({ k: key, n: "Exam " + n, out: 10 });
  } else if (d < 0 && xs.length > 1) xs.pop();
  grRebalance();
  grKeepScroll();
  grPaint();
}
function grFreeKey(base) {
  const used = new Set(grItems().map((i) => i.k)),
    m = grDraft();
  [...m.cw.quizzes, ...m.pr.exams].forEach((x) => used.add(x.k));
  let k = base,
    n = 2;
  while (used.has(k)) k = base + n++;
  return k;
}
function grQuizSet(i, field, v) {
  const q = grDraft().cw.quizzes[i];
  if (!q) return;
  q[field] = field === "out" ? Math.max(0.5, +v || 10) : v || q.n;
  grKeepScroll();
  grPaint();
}
function grExamSet(i, field, v) {
  const e = grDraft().pr.exams[i];
  if (!e) return;
  e[field] = field === "out" ? Math.max(0.5, +v || 10) : v || e.n;
  grKeepScroll();
  grPaint();
}
function grTry(k, v) {
  GR_TRY[k] = v === "" || v == null ? null : +v;
  grKeepScroll();
  grPaint();
}
function grAgg(id) {
  grDraft().cw.agg = id;
  grKeepScroll();
  grPaint();
}
function grCustom(field, v) {
  const c = grDraft().cw.custom;
  c[field] = field === "n" ? Math.max(1, Math.min(3, +v || 1)) : v;
  grKeepScroll();
  grPaint();
}
function grExamAgg(v) {
  grDraft().pr.examAgg = v;
  grKeepScroll();
  grPaint();
}
function grPrPart(which, d) {
  const pr = grDraft().pr,
    key = which === "att" ? "att" : "portfolio",
    cur = which === "att" ? pr.att.max : pr.portfolio.max;
  const next = Math.max(0, Math.min(pr.max, grRound2(cur + d)));
  if (which === "att") pr.att.max = next;
  else pr.portfolio.max = next;
  grRebalance();
  grKeepScroll();
  grPaint();
}
function grPrPartSet(which, v) {
  const pr = grDraft().pr;
  const next = Math.max(0, Math.min(pr.max, +v || 0));
  if (which === "att") pr.att.max = grRound2(next);
  else pr.portfolio.max = grRound2(next);
  grRebalance();
  grKeepScroll();
  grPaint();
}
function grReady(id) {
  const att = grDraft().pr.att,
    made = grReadyRule(id, att.max);
  att.rules = made.rules;
  att.elseMarks = made.elseMarks;
  att.basis = made.basis;
  att.perSession = !!made.perSession;
  att.readyId = id;
  att.formula = "";
  grKeepScroll();
  grPaint();
}
function grRule(i, field, v) {
  const att = grDraft().pr.att,
    r = (att.rules || [])[i];
  if (!r) return;
  r[field] = field === "n" || field === "marks" ? Math.max(0, +v || 0) : v;
  att.readyId = "";
  grKeepScroll();
  grPaint();
}
function grRuleElse(v) {
  grDraft().pr.att.elseMarks = Math.max(0, +v || 0);
  grDraft().pr.att.readyId = "";
  grKeepScroll();
  grPaint();
}
function grRuleAdd() {
  const att = grDraft().pr.att;
  att.rules = (att.rules || []).concat([
    { basis: att.basis || "attended", op: ">=", n: 0, marks: 0 },
  ]);
  att.readyId = "";
  grKeepScroll();
  grPaint();
}
function grRuleDel(i) {
  const att = grDraft().pr.att;
  att.rules = (att.rules || []).filter((_, n) => n !== i);
  att.readyId = "";
  grKeepScroll();
  grPaint();
}
function grFormulaApply() {
  const att = grDraft().pr.att,
    text = $("#grformula")?.value || "";
  try {
    const parsed = grParseFormula(text, att.max);
    att.rules = parsed.rules;
    att.elseMarks = parsed.elseMarks;
    att.basis = parsed.basis;
    att.perSession = false;
    att.formula = parsed.formula;
    att.readyId = "";
    GR_ERR = "";
  } catch (e) {
    GR_ERR = e.message;
  }
  grKeepScroll();
  grPaint();
}
function grFormulaCopy() {
  const att = grDraft().pr.att,
    note = $("#grformulanote");
  if (note) note.textContent = grFormulaOf(att);
  grKeepScroll();
}

/* ---------- saving ---------- */
function grValidate(m) {
  const bad = [];
  if (!(m.cw.max > 0)) bad.push("Class work needs marks above zero.");
  if (!(m.pr.max > 0)) bad.push("Practical needs marks above zero.");
  if (m.cw.mode === "parts") {
    if (!m.cw.quizzes.length) bad.push("Add at least one quiz.");
    if (grRound2(m.cw.quizPart + m.cw.project.max) !== grRound2(m.cw.max))
      bad.push("Quizzes and Project must add up to the Class work marks.");
    if (m.cw.quizzes.some((q) => !(q.out > 0))) bad.push("Every quiz needs an Out of above zero.");
  }
  if (m.pr.mode === "parts") {
    if (!(m.pr.att.max > 0)) bad.push("Attendance needs marks above zero, or the Practical cannot be worked out.");
    if (m.pr.att.max + m.pr.portfolio.max > m.pr.max)
      bad.push("Attendance and Portfolio are more than the Practical marks.");
    if (!m.pr.exams.length) bad.push("Add at least one practical exam.");
    if (m.pr.exams.some((e) => !(e.out > 0))) bad.push("Every exam needs an Out of above zero.");
    const att = m.pr.att;
    if (!att.perSession) {
      if (!(att.rules || []).length) bad.push("Add at least one line to the attendance rule.");
      if ((att.rules || []).some((r) => r.marks > att.max))
        bad.push("An attendance line gives more than the attendance is worth (" + grFmt(att.max) + ").");
      if (grNum(att.elseMarks) > att.max)
        bad.push("The Otherwise line gives more than the attendance is worth.");
    }
  }
  return bad;
}
function grSaveDraft() {
  const m = grDraft(),
    bad = grValidate(m);
  if (bad.length) {
    GR_ERR = bad[0];
    grKeepScroll();
    return grPaint();
  }
  const items = grBuildItems(m, grItems()),
    map = {
      mid: [m.mid.k],
      cw: [m.cw.k],
      pr: [m.pr.k],
      fin: [m.fin.k],
    };
  m.v = 2;
  Cf()
    .update({ gr: m, items, map })
    .then(() => {
      GRD = null;
      GRP = "";
      GR_ERR = "";
      $("#modal").innerHTML = "";
      gradeConfigCheck();
      render();
    })
    .catch((e) => alert("Not saved: " + e.message));
}

/* what-if attendance on the calculation screen */
function grWhatIf(d) {
  const s = S.studs.find((x) => x._ === GR_STUDENT),
    cur = GR_WHATIF == null ? attN(s) : GR_WHATIF;
  GR_WHATIF = d == null ? null : Math.max(0, Math.min(grSessions(), cur + d));
  grKeepScroll();
  grPaint();
}

/* ---------- the old item editor, kept behind Advanced ---------- */
function grAdvancedItemsCard() {
  const T = { in: "Typed mark", att: "Attendance", grp: "Best-of / average", sum: "Total" },
    desc = (i) =>
      i.t === "att"
        ? "Attendance ladder"
        : i.t === "grp" || i.t === "sum"
          ? (i.t === "grp" ? "Combines " : "Adds ") +
            ((i.src || []).map((k) => (grItem(k) || {}).n || k).join(", ") || "nothing")
          : "One mark you type";
  return `<details class=adv><summary>Advanced: the item list behind these screens</summary>
<p class=m>The screens above keep this list in step. Open it only if you need something they do not offer.</p>
<div class=card><h3>Grading items</h3>${S.admin ? "" : "<p class=m>Only the admin can change the grading items.</p>"}${grItems()
    .map(
      (i) => `<div class=row><div style="flex:1"><b>${esc(i.n)}</b> <span class=m>${T[i.t] || i.t}, max ${esc(i.max)}<br>${esc(desc(i))}</span></div>${S.admin ? `<button class=g onclick="editItem('${i.k}')">Edit</button><button class=d onclick="delItem('${i.k}')">&#10005;</button>` : ""}</div>`,
    )
    .join("")}</div>
${S.admin ? `<div class=card><h3>Add a grading item</h3><p class=itemhint>Only for something the screens above do not cover: the grading screens rebuild this list from their own setup.</p>
<div class=guide-row><b>Typed mark</b><span>A mark you type for each student.</span><button onclick="editItem('','in')">+ Add typed mark</button></div>
<div class=guide-row><b>Total</b><span>Adds items together.</span><button onclick="editItem('','sum')">+ Add total</button></div></div>` : ""}</details>`;
}

const openStudentCalc = (id) => grPanel("student", id);

/* ---------- demo mode (preview build only) ----------
   ?demo=1 runs the real screens and the real engine on a fixed sample course,
   with no Firebase and nothing saved anywhere. */
function demoBoot() {
  if (/demo=default/.test(location.search)) return demoBootDefault();
  const items = [
      { k: "mid", n: "Midterm", t: "in", max: 10 },
      { k: "q1", n: "Quiz 1", t: "in", max: 10 },
      { k: "q2", n: "Quiz 2", t: "in", max: 10 },
      { k: "q3", n: "Quiz 3", t: "in", max: 10 },
      { k: "proj", n: "Project", t: "in", max: 10 },
      { k: "qz", n: "Quizzes", t: "grp", max: 10, src: ["q1", "q2", "q3"], top: 0, agg: "sum" },
      { k: "cw", n: "Class work", t: "sum", max: 20, src: ["qz", "proj"] },
      { k: "att", n: "Attendance", t: "att", max: 5, mode: "bands", bandBasis: "attended", bandRules: [{ op: ">=", n: 2, grade: 5 }, { op: "=", n: 1, grade: 2.5 }] },
      { k: "pf", n: "Portfolio", t: "in", max: 5 },
      { k: "pe1", n: "Exam 1", t: "in", max: 10 },
      { k: "px", n: "Exams", t: "grp", max: 20, src: ["pe1"], top: 0, agg: "sum" },
      { k: "pr", n: "Practical", t: "sum", max: 30, src: ["att", "pf", "px"] },
      { k: "cwk", n: "Total Coursework", t: "sum", max: 60, src: ["mid", "cw", "pr"] },
      { k: "fin", n: "Final", t: "in", max: 40 },
      { k: "tot", n: "Total", t: "sum", max: 100, src: ["cwk", "fin"] },
    ],
    studs = [
      { _: "d1", sn: 1, sid: "20230145", nm: "Sara Ahmed", lab: "lab1", att: { 1: "P", 2: "P", 3: "P", 4: "A" }, g: { mid: 6, q1: 8, q2: 4, q3: 6, proj: 8, pf: 4, pe1: 5.25, fin: 30 } },
      { _: "d2", sn: 2, sid: "20230146", nm: "Omar Khaled", lab: "lab1", att: { 1: "P", 2: "P", 3: "P", 4: "P" }, g: { mid: 9, q1: 10, q2: 9, q3: 7, proj: 10, pf: 5, pe1: 9, fin: 38 } },
      { _: "d3", sn: 3, sid: "20230147", nm: "Nour Hassan", lab: "lab1", att: { 1: "P", 2: "A", 3: "A", 4: "A" }, g: { mid: 4, q1: 5, q2: 3, q3: 6, proj: 6, pf: 2, pe1: 3, fin: 20 } },
      { _: "d4", sn: 4, sid: "20230148", nm: "Youssef Ali", lab: "lab1", att: { 1: "P", 2: "P", 3: "A" }, g: { mid: 7, proj: 7, pf: 3, pe1: 6, fin: 25 } },
      { _: "d5", sn: 5, sid: "20230149", nm: "Mariam Fathy", lab: "lab1", att: { 1: "P", 2: "P", 3: "P", 4: "P" }, g: { mid: 8, q1: 7, q2: 7, q3: 8, proj: 9, pf: 5, pe1: 8, fin: 35 } },
    ];
  S.cfg = {
    weeks: 4,
    items,
    admins: ["demo"],
    gradeLocks: {},
    weekLocks: {},
    attControl: {},
    locked: {},
    altLabLimit: 2,
    absenceWarn: 3,
    templateMode: "official",
    course: { code: "PPC101", name: "Medicinal Plants", sem: "FALL 2025-2026" },
  };
  S.cfg.gr = { ...grDerive(items), cw: { ...grDerive(items).cw, agg: "avgBest2" } };
  S.user = { uid: "demo", email: "demo@labtrack" };
  S.profile = { id: "demo", name: "Demo instructor", approved: true, status: "approved", role: "admin" };
  S.admin = true;
  S.labs = [{ id: "lab1", name: "Lab 1" }];
  S.lab = "lab1";
  S.tab = "set";
  S.studs = studs;
  primaryDocs = studs;
  gradeLookupDocs = studs;
  loadedLabs = true;
  loadedStudents = true;
  studentScope = "lab:" + S.lab;
  S.gl = S.lab;
  started = 1;
  weekSessionLoaded = true;
  weekSession = { week: 1 };
  S.aw = 1;
  UI_OPEN.set = "grading";
  render();
}
function demoDoc() {
  return {
    set: (o) => demoApply(o),
    update: (o) => demoApply(o),
    get: () => Promise.resolve({ exists: true, data: () => S.cfg }),
    onSnapshot: () => () => {},
  };
}
function demoApply(o) {
  for (const [k, v] of Object.entries(o || {})) S.cfg[k] = v;
  gradeConfigCheck();
  return Promise.resolve();
}

/* a course set up the old way: the app's default items, marks already entered, no cfg.gr */
function demoBootDefault() {
  const items = [
      { k: "att", n: "Attendance", t: "att", max: 10, mode: "ratio", pen: 1 },
      { k: "pe1", n: "Practical exam 1", t: "in", max: 10 },
      { k: "pe2", n: "Practical exam 2", t: "in", max: 10 },
      { k: "ex1", n: "Exam 1", t: "in", max: 10 },
      { k: "ex2", n: "Exam 2", t: "in", max: 10 },
      { k: "ex3", n: "Exam 3", t: "in", max: 10 },
      { k: "pf", n: "Portfolio", t: "in", max: 10 },
      { k: "fin", n: "Final grade", t: "in", max: 40 },
    ],
    studs = [
      { _: "o1", sn: 1, sid: "20229001", nm: "Hana Mostafa", lab: "lab1", att: { 1: "P", 2: "P", 3: "P", 4: "P", 5: "P", 6: "A" }, g: { att: 8, pe1: 7, pe2: 6, pf: 9, fin: 32 } },
      { _: "o2", sn: 2, sid: "20229002", nm: "Karim Adel", lab: "lab1", att: { 1: "P", 2: "A", 3: "A", 4: "P" }, g: { att: 5, pe1: 4, pf: 6, fin: 22 } },
      { _: "o3", sn: 3, sid: "20229003", nm: "Laila Samir", lab: "lab1", att: { 1: "P", 2: "P", 3: "P" }, g: { att: 9, pe1: 9, pf: 8, fin: 36 } },
    ];
  S.cfg = {
    weeks: 6,
    items,
    admins: ["demo"],
    gradeLocks: {},
    weekLocks: {},
    attControl: {},
    locked: {},
    altLabLimit: 2,
    absenceWarn: 3,
    course: { code: "PPC101", name: "Medicinal Plants" },
  };
  S.user = { uid: "demo", email: "demo@labtrack" };
  S.profile = { id: "demo", name: "Demo instructor", approved: true, status: "approved", role: "admin" };
  S.admin = true;
  S.labs = [{ id: "lab1", name: "Lab 1" }];
  S.lab = "lab1";
  S.tab = "set";
  S.studs = studs;
  primaryDocs = studs;
  gradeLookupDocs = studs;
  loadedLabs = true;
  loadedStudents = true;
  studentScope = "lab:" + S.lab;
  S.gl = S.lab;
  started = 1;
  weekSessionLoaded = true;
  weekSession = { week: 1 };
  S.aw = 1;
  UI_OPEN.set = "grading";
  render();
}
