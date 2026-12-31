/* ---------- v48: choose the columns of a grades export ----------
   The picker lists every field and every grading item this course actually has, so a
   course with two quizzes and a course with five both get the right list. The pick is
   remembered per course on this device, so the same shape exports in two taps next time.
   "Export simple grades" and the university template are untouched. */
const EX_STORE = "labtrack-export-columns:";
let EXSEL = null,
  EX_SCROLL = 0;

const exStoreKey = () =>
  EX_STORE + String((S.cfg && S.cfg.course && S.cfg.course.code) || "course");
const exWeeks = () => rng((S.cfg && S.cfg.weeks) || 0);

function exFields() {
  const items = (S.cfg && S.cfg.items) || [],
    have = new Set(items.map((i) => i.k)),
    list = [
      { g: "Student", id: "sn", h: "Serial", v: (s) => s.sn ?? "" },
      { g: "Student", id: "sid", h: "ID", v: (s) => s.sid ?? "" },
      { g: "Student", id: "nm", h: "Name", v: (s) => s.nm || "" },
      {
        g: "Student",
        id: "lab",
        h: "Lab",
        v: (s) => (S.labs.find((l) => l.id === s.lab) || {}).name || "",
      },
      { g: "Student", id: "lecture", h: "Lecture", v: (s) => s.lecture || "" },
      { g: "Student", id: "status", h: "Status", v: (s) => s.st || "" },
      { g: "Student", id: "note", h: "Note", v: (s) => s.note || "" },
      { g: "Attendance", id: "att", h: "Attended sessions", v: (s) => attN(s) },
      { g: "Attendance", id: "abs", h: "Absent sessions", v: (s) => absN(s) },
      { g: "Attendance", id: "alt", h: "Other-lab sessions", v: (s) => altN(s) },
      {
        g: "Attendance",
        id: "attpct",
        h: "Attendance %",
        v: (s) => {
          const t = teachWeeks().length;
          return t ? Math.round((attN(s) / t) * 100) : "";
        },
      },
      {
        g: "Attendance",
        id: "weeks",
        h: "Every week",
        sub: "One column per week",
        weeks: true,
      },
    ];
  for (const i of items)
    list.push({
      g: "Grading items",
      id: "k:" + i.k,
      h: i.n + (i.max ? " / " + i.max : ""),
      sub: i.t === "in" ? "A mark you type" : "Computed",
      v: (s, m, g) =>
        i.t === "in" ? (g[i.k] === "Abs" ? "Abs" : (g[i.k] ?? "")) : (m[i.k] ?? ""),
    });
  /* a course whose list has not been rebuilt by the grading screens yet still gets
     the official columns, so the Total is pickable */
  if (GR_V2) {
    const m = grModel(),
      cwk = m.mid.max + m.cw.max + m.pr.max,
      off = [
        ["mid", "Midterm", m.mid.max],
        ["cw", "Class work", m.cw.max],
        ["pr", "Practical", m.pr.max],
        ["cwk", "Total Coursework", cwk],
        ["fin", "Final", m.fin.max],
        ["tot", "Total", cwk + m.fin.max],
      ];
    for (const [k, h, max] of off)
      if (!have.has(k))
        list.push({
          g: "Totals",
          id: "k:" + k,
          h: h + " / " + max,
          sub: "Computed",
          v: (s, m2) => (m2[k] ?? ""),
        });
  }
  return list;
}

/* the columns "Export simple grades" already gives him, so the first file looks familiar */
function exDefaultIds() {
  const ids = ["sn", "sid", "nm", "lab"];
  if (GR_V2) for (const k of ["mid", "cw", "pr", "cwk", "fin", "tot"]) ids.push("k:" + k);
  else for (const i of (S.cfg && S.cfg.items) || []) ids.push("k:" + i.k);
  return ids;
}

function exSavedIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(exStoreKey()) || "null"),
      have = new Set(exFields().map((f) => f.id));
    if (Array.isArray(raw)) {
      const keep = raw.filter((id) => have.has(id));
      if (keep.length) return keep;
    }
  } catch (_) {}
  return exDefaultIds();
}

function exOutCols(sel) {
  const out = [];
  for (const f of exFields()) {
    if (!sel.has(f.id)) continue;
    if (f.weeks) for (const w of exWeeks()) out.push({ h: "Week " + w, v: (s) => exWeekVal(s, w) });
    else out.push({ h: f.h, v: f.v });
  }
  return out;
}

function exWeekVal(s, w) {
  if (isHoliday(w)) return "Holiday";
  const a = (s.att || {})[w];
  return a === "P"
    ? "Present"
    : a === "A"
      ? "Absent"
      : a === "X"
        ? "Attended in " + labName((s.alt || {})[w])
        : "";
}

/* ---------- the sheet ---------- */
function openExportColumns() {
  if (!S.cfg) return alert("The course is still loading. Try again in a moment.");
  EXSEL = new Set(exSavedIds());
  EX_SCROLL = 0;
  exPaint();
}
function exCancel() {
  EXSEL = null;
  $("#modal").innerHTML = "";
}
function exToggle(id) {
  EXSEL.has(id) ? EXSEL.delete(id) : EXSEL.add(id);
  exPaint();
}
function exGroup(g, on) {
  for (const f of exFields()) on ? EXSEL.add(f.id) : EXSEL.delete(f.id);
  exPaint();
}
function exAll(on) {
  for (const f of exFields()) on ? EXSEL.add(f.id) : EXSEL.delete(f.id);
  exPaint();
}
function exReset() {
  EXSEL = new Set(exDefaultIds());
  exPaint();
}
function exRow(f) {
  const on = EXSEL.has(f.id);
  return `<button class="exrow${on ? " on" : ""}" onclick="exToggle('${f.id}')" aria-pressed="${on}">
<span class=excheck>${on ? "✓" : ""}</span>
<span class=ext><b>${esc(f.h)}</b>${f.sub ? `<span class=m>${esc(f.sub)}</span>` : ""}</span></button>`;
}
function exPaint() {
  const fields = exFields(),
    groups = [...new Set(fields.map((f) => f.g))],
    body = $("#modal .exbody"),
    keep = body ? body.scrollTop : EX_SCROLL,
    out = exOutCols(EXSEL).length,
    course = (S.cfg && S.cfg.course && S.cfg.course.name) || "This course";
  $("#modal").innerHTML = `<div class="ov gr"><div class="card grpanel">
<div class=grhead><button class=g onclick="exCancel()">‹ Close</button><div class=grht><b>Choose columns</b><span class=m>${esc(course)}</span></div></div>
<div class="grbody exbody">
<p class=m>Tap the columns you want in the file. Your pick is remembered for this course.</p>
<div class=row><button class=g onclick="exAll(1)">Select all</button><button class=g onclick="exAll(0)">Clear</button><button class=g onclick="exReset()">Default columns</button></div>
${groups
  .map(
    (g) => `<div class=exgh><h4>${esc(g)}</h4><span><button class=g onclick="exGroup('${g}',1)">All</button><button class=g onclick="exGroup('${g}',0)">None</button></span></div>
${fields.filter((f) => f.g === g).map(exRow).join("")}`,
  )
  .join("")}
</div>
<div class=exfoot><button class=wide onclick="exRun()"${out ? "" : " disabled"}>${out ? `Export ${out} column${out === 1 ? "" : "s"}` : "Pick a column"}</button></div>
</div></div>`;
  const nb = $("#modal .exbody");
  if (nb) nb.scrollTop = keep;
}

/* ---------- the file ---------- */
async function exRun() {
  const sel = EXSEL,
    cols = exOutCols(sel);
  if (!cols.length) return alert("Pick at least one column first.");
  localStorage.setItem(exStoreKey(), JSON.stringify([...sel]));
  exCancel();
  await ensureLib("xlsx");
  let full;
  try {
    full = S.gl
      ? studentScope === "lab:" + S.gl
        ? LS(S.gl)
        : await db
            .collection("students")
            .where("lab", "==", S.gl)
            .get({ source: "server" })
            .then((q) => q.docs.map((d) => ({ _: d.id, ...d.data() })))
      : await allStudentsOnce({ fresh: true });
  } catch (e) {
    return alert("Could not load the students for this export: " + e.message);
  }
  const rows = [cols.map((c) => c.h)];
  [...full].sort(serialCmp).forEach((s) => {
    const m = calc(s),
      g = s.g || {};
    rows.push(cols.map((c) => c.v(s, m, g)));
  });
  const lab = S.gl ? (S.labs.find((l) => l.id === S.gl) || {}).name || "" : "";
  save(rows, "Grades" + (lab ? "_" + lab : ""));
}
