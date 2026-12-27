/* ---------- v47: grading v2 (Claude's design, preview build) ----------
   An item is either recorded (a mark somebody types) or computed (adds up on its own).
   Those two words are never shown to the user.

   The official sheet:  Midterm 10 + Class work 20 + Practical 30 = Total Coursework 60,
   plus Final 40 = Total 100.
     Class work = quizzes (1-3) + project
     Practical  = attendance + portfolio + practical exam (1-2)
   Attendance is an IF/IFS ladder the doctor picks or writes.

   cfg.gr holds the structure. cfg.items stays the flat list every other screen reads
   (Grades, Access locks, upload marks, exports), so nothing else had to change shape. */
const GR_V2 = __GRADING_V2__;
const GR_DEMO = GR_V2 && /[?&]demo=/.test(location.search);

/* how the quiz part (and the exam part) can add up */
const GR_AGG = [
  ["avgAll", "Average of all", "All quizzes count the same"],
  ["avgBest2", "Average of best 2", "The weakest are dropped"],
  ["sumAll", "Add all", "Marks added, stops at the part"],
  ["sumBest2", "Add best 2", "Marks added, stops at the part"],
  ["split", "Q1 and Q2, plus Q3", "Average of the first two, plus the third"],
  ["best1", "Best one only", "Only the best quiz counts"],
  ["custom", "Something else…", "Choose how many count"],
];
const GR_READY = [
  ["full2", "Full after 2 sessions", "Half after 1"],
  ["equal", "Equal marks per session", "Every session counts the same"],
  ["lose", "Lose marks for absence", "One absence is free, two gives half"],
];
const GR_BASIS = [
  ["attended", "Sessions attended"],
  ["missed", "Sessions missed"],
  ["percent", "Percent attended"],
];
const GR_OPS = [
  [">=", "is at least"],
  ["<=", "is at most"],
  ["=", "is exactly"],
];
const grBasisName = (b) =>
  (GR_BASIS.find((x) => x[0] === b) || GR_BASIS[0])[1];
const grOpName = (o) => (GR_OPS.find((x) => x[0] === o) || GR_OPS[0])[1];
const grNum = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const grRound2 = (n) => (n == null ? null : Math.round(n * 100) / 100);
/* The official workbook rounds the total up to a whole number: ROUNDUP(coursework+final,0).
   Nothing else in the app rounds a mark. */
const grOfficial = (n) => (n == null ? null : Math.ceil(grRound2(n) - 1e-9));
const grFmt = (n) => {
  if (n == null || !Number.isFinite(+n)) return "—";
  const r = grRound2(+n);
  return String(Number.isInteger(r) ? r : r);
};
const grSessions = () => Math.max(1, teachWeeks().length);
const grClone = (x) => JSON.parse(JSON.stringify(x));

/* ---------- the structure ----------
   Every part names the item key it reads, so an existing course keeps its marks. */
function grDerive(items) {
  const it = Array.isArray(items) ? items : [],
    byKey = (k) => it.find((i) => i.k === k),
    byName = (re, skip) =>
      it.find((i) => re.test(String(i.n || "")) && !(skip && skip(i))),
    isExam = (i) =>
      /practical\s*exam/i.test(String(i.n || "")) ||
      /^exam\s*\d/i.test(String(i.n || "")) ||
      /^pe\d/i.test(String(i.k || "")),
    isQuiz = (i) =>
      /quiz/i.test(String(i.n || "")) || /^q\d/i.test(String(i.k || "")),
    isProj = (i) => /project/i.test(String(i.n || "")),
    isPf = (i) => /portfolio/i.test(String(i.n || "")),
    isAtt = (i) => i.t === "att" || /attendance/i.test(String(i.n || "")),
    mid = byKey("mid") || byName(/mid\s*-?\s*term/i),
    fin = byKey("fin") || byName(/final/i),
    cwItem = byKey("cw") || byName(/class\s*-?\s*work/i),
    prItem =
      byKey("pr") ||
      byName(/practical/i, (i) => /exam/i.test(String(i.n || ""))),
    att = it.find((i) => i.t === "att") || byName(/attendance/i),
    pf = byKey("pf") || byName(/portfolio/i),
    project = byKey("proj") || byName(/project/i),
    exams = it.filter((i) => i.t === "in" && (isExam(i) || i.k === "pe1" || i.k === "pe2")),
    quizzes = it.filter((i) => i.t === "in" && isQuiz(i));

  /* a class work / practical that is already computed tells us its parts */
  const srcOf = (i) =>
    i && (i.t === "grp" || i.t === "sum")
      ? (i.src || []).map((k) => it.find((x) => x.k === k)).filter(Boolean)
      : [];
  /* a computed item only points at its parts; the marks live in the typed leaves */
  const leavesOf = (arr) =>
    arr.flatMap((i) =>
      i.t === "grp" || i.t === "sum" ? leavesOf(srcOf(i)) : [i],
    );
  const cwSrc = srcOf(cwItem),
    prSrc = srcOf(prItem),
    cwLeaves = leavesOf(cwSrc),
    prLeaves = leavesOf(prSrc);
    cwQuizzes = cwLeaves.filter(isQuiz),
    cwProj = cwLeaves.find(isProj),
    prAtt = prLeaves.find(isAtt),
    prPf = prLeaves.find(isPf),
    prExams = prLeaves.filter(
      (i) => i.t === "in" && (isExam(i) || /exam/i.test(String(i.n || ""))),
    );

  const quizzesIn = cwQuizzes.length ? cwQuizzes : quizzes,
    projectIn = cwProj || project,
    examsIn = prExams.length ? prExams : exams,
    attIn = prAtt || att,
    pfIn = prPf || pf;

  const cwMax = grNum(cwItem && cwItem.max, 20) || 20,
    prMax = grNum(prItem && prItem.max, 30) || 30,
    projectMax = projectIn ? grNum(projectIn.max, 10) : quizzesIn.length ? Math.min(10, cwMax) : 0,
    quizPart = Math.max(0, grRound2(cwMax - projectMax));

  const m = {
    v: 2,
    mid: { k: mid ? mid.k : "mid", max: grNum(mid && mid.max, 10) || 10 },
    fin: { k: fin ? fin.k : "fin", max: grNum(fin && fin.max, 40) || 40 },
    cw: {
      k: cwItem ? cwItem.k : "cw",
      max: cwMax,
      mode: cwItem && cwItem.t === "in" ? "recorded" : "parts",
      quizPart,
      agg: grAggFromItem(cwItem, quizzesIn.length),
      custom: { n: 2, mode: "avg" },
      quizzes: quizzesIn.slice(0, 3).map((i, n) => ({
        k: i.k,
        n: i.n || "Quiz " + (n + 1),
        out: grNum(i.max, 10) || 10,
      })),
      project: { k: projectIn ? projectIn.k : "proj", max: projectMax },
    },
    pr: {
      k: prItem ? prItem.k : "pr",
      max: prMax,
      mode: prItem && prItem.t === "in" ? "recorded" : "parts",
      att: grAttFromItem(attIn, 5),
      portfolio: { k: pfIn ? pfIn.k : "pf", max: pfIn ? grNum(pfIn.max, 5) : 5 },
      examPart: 0,
      examAgg: "avg",
      exams: examsIn.slice(0, 2).map((i, n) => ({
        k: i.k,
        n: i.n || "Exam " + (n + 1),
        out: grNum(i.max, 10) || 10,
      })),
    },
    extra: [],
  };
  if (!m.cw.quizzes.length && m.cw.mode === "parts")
    m.cw.quizzes = [
      { k: "q1", n: "Quiz 1", out: 10 },
      { k: "q2", n: "Quiz 2", out: 10 },
      { k: "q3", n: "Quiz 3", out: 10 },
    ];
  if (m.cw.mode === "parts" && !m.cw.project.max && m.cw.quizzes.length)
    m.cw.project.max = Math.max(0, grRound2(m.cw.max - m.cw.quizPart));
  if (m.pr.mode === "parts" && !m.pr.exams.length)
    m.pr.exams = [{ k: "pe1", n: "Exam 1", out: 10 }];
  m.pr.examPart = Math.max(
    0,
    grRound2(m.pr.max - m.pr.att.max - m.pr.portfolio.max),
  );
  /* items that belong to no official column stay in the list, untouched */
  const used = new Set([
    m.mid.k, m.fin.k, m.cw.k, m.pr.k,
    ...m.cw.quizzes.map((q) => q.k), m.cw.project.k,
    m.pr.att.k, m.pr.portfolio.k, ...m.pr.exams.map((e) => e.k),
    "qz", "px", "cwk", "tot",
  ]);
  m.extra = it.filter((i) => !used.has(i.k)).map((i) => i.k);
  return m;
}

function grAggFromItem(i, count) {
  if (!i || i.t !== "grp") return "avgAll";
  const pr = i.preset || "custom";
  if (pr === "avg_all") return "avgAll";
  if (pr === "avg_high2") return "avgBest2";
  if (pr === "sum_all") return "sumAll";
  if (pr === "sum_high2") return "sumBest2";
  if (pr === "highest") return "best1";
  const top = grNum(i.top, 0);
  if (top === 2) return i.agg === "sum" ? "sumBest2" : "avgBest2";
  if (top === 1) return "best1";
  return "avgAll";
}

function grAttFromItem(i, fallbackMax) {
  const max = grNum(i && i.max, fallbackMax) || fallbackMax;
  if (i && i.t === "att" && i.mode === "bands" && (i.bandRules || []).length) {
    return {
      k: i.k,
      max,
      basis: i.bandBasis === "absent" ? "missed" : "attended",
      rules: i.bandRules.map((r) => ({
        basis: i.bandBasis === "absent" ? "missed" : "attended",
        op: r.op || ">=",
        n: grNum(r.n, 0),
        marks: grNum(r.grade, 0),
      })),
      elseMarks: 0,
      formula: "",
    };
  }
  /* A course set up before these screens keeps the attendance rule it already had,
     so its marks do not move when the app switches over:
       ratio (the default items) = attended / sessions x max  -> equal marks per session
       pen                       = max minus pen per absence  -> a ladder from the top
       none                      = attendance does not add a grade -> always 0 */
  if (i && i.t === "att" && i.mode === "none")
    return {
      k: i.k,
      max,
      basis: "attended",
      rules: [{ basis: "attended", op: ">=", n: 0, marks: 0 }],
      elseMarks: 0,
      formula: "",
    };
  if (i && i.t === "att" && i.mode === "pen") {
    const pen = grNum(i.pen, 1),
      steps = pen > 0 ? Math.min(12, Math.ceil(max / pen)) : 0,
      rules = [];
    for (let k = steps; k >= 0; k--)
      rules.push({
        basis: "missed",
        op: ">=",
        n: k,
        marks: Math.max(0, grRound2(max - k * pen)),
      });
    return { k: i.k, max, basis: "missed", rules, elseMarks: 0, formula: "" };
  }
  if (i && i.t === "att" && (!i.mode || i.mode === "ratio"))
    return {
      k: i.k,
      max,
      basis: "attended",
      perSession: true,
      rules: [],
      elseMarks: 0,
      formula: "",
    };
  return { k: i ? i.k : "att", max, ...grReadyRule("full2", max) };
}

/* ready-made ladders, filled with the part's own maximum */
function grReadyRule(id, max) {
  const full = grRound2(max),
    half = grRound2(max / 2),
    s = grSessions();
  if (id === "equal")
    return {
      basis: "attended",
      rules: [{ basis: "attended", op: ">=", n: 0, marks: 0 }],
      elseMarks: 0,
      perSession: true,
    };
  if (id === "lose")
    return {
      basis: "missed",
      rules: [
        { basis: "missed", op: ">=", n: 2, marks: half },
        { basis: "missed", op: "=", n: 1, marks: full },
        { basis: "missed", op: "=", n: 0, marks: full },
      ],
      elseMarks: 0,
    };
  return {
    basis: "attended",
    rules: [
      { basis: "attended", op: ">=", n: Math.min(2, s), marks: full },
      { basis: "attended", op: "=", n: 1, marks: half },
    ],
    elseMarks: 0,
  };
}

/* ---------- normalise whatever is saved ---------- */
let grModelKey = null,
  grModelItems = null,
  grModelCache = null;
function grModel() {
  const raw = (S.cfg && S.cfg.gr) || null,
    items = (S.cfg && S.cfg.items) || [];
  if (raw === grModelKey && items === grModelItems && grModelCache)
    return grModelCache;
  grModelKey = raw;
  grModelItems = items;
  const m = grClone(raw || grDerive(items));
  if (!m.mid) m.mid = { k: "mid", max: 10 };
  if (!m.fin) m.fin = { k: "fin", max: 40 };
  if (!m.cw) m.cw = grDerive(items).cw;
  if (!m.pr) m.pr = grDerive(items).pr;
  m.cw.quizzes = (m.cw.quizzes || []).slice(0, 3);
  m.pr.exams = (m.pr.exams || []).slice(0, 2);
  m.cw.custom = m.cw.custom || { n: 2, mode: "avg" };
  m.pr.att = m.pr.att || grAttFromItem(null, 5);
  m.pr.att.rules = m.pr.att.rules || [];
  if (!Array.isArray(m.extra)) m.extra = [];
  grModelCache = m;
  return m;
}
const grItems = () => (S.cfg && S.cfg.items) || [];
const grItem = (k) => grItems().find((i) => i.k === k);

/* ---------- the flat item list the rest of the app reads ---------- */
function grBuildItems(m, old) {
  const keep = new Map((old || []).map((i) => [i.k, i])),
    used = new Set(),
    uniq = (k) => {
      let key = k,
        n = 2;
      while (used.has(key) || (keep.has(key) && false)) key = k + n++;
      used.add(key);
      return key;
    },
    list = [],
    put = (item) => {
      used.add(item.k);
      list.push(item);
    },
    typed = (k, n, max) => {
      const prev = keep.get(k) || {};
      return { ...prev, k, n, t: "in", max: grRound2(max) };
    };

  put(typed(m.mid.k, "Midterm", m.mid.max));
  if (m.cw.mode === "recorded") {
    put(typed(m.cw.k, "Class work", m.cw.max));
  } else {
    for (const q of m.cw.quizzes) put(typed(q.k, q.n, q.out));
    if (m.cw.project.max > 0)
      put(typed(m.cw.project.k, "Project", m.cw.project.max));
    const qz = uniq("qz"),
      projKey = m.cw.project.max > 0 ? m.cw.project.k : "";
    put({
      ...(keep.get("qz") || {}),
      k: qz,
      n: "Quizzes",
      t: "grp",
      max: grRound2(m.cw.quizPart),
      src: m.cw.quizzes.map((q) => q.k),
      top: 0,
      agg: "sum",
      mul: 1,
      preset: "custom",
    });
    put({
      ...(keep.get(m.cw.k) || {}),
      k: m.cw.k,
      n: "Class work",
      t: "sum",
      max: grRound2(m.cw.max),
      src: [qz, projKey].filter(Boolean),
    });
  }
  if (m.pr.mode === "recorded") {
    put(typed(m.pr.k, "Practical", m.pr.max));
  } else {
    const attPrev = keep.get(m.pr.att.k) || {};
    put({
      ...attPrev,
      k: m.pr.att.k,
      n: attPrev.n && attPrev.n !== "Attendance" ? attPrev.n : "Attendance",
      t: "att",
      max: grRound2(m.pr.att.max),
      mode: m.pr.att.perSession ? "ratio" : "bands",
      bandBasis: m.pr.att.basis === "missed" ? "absent" : "attended",
      bandRules: m.pr.att.perSession
        ? []
        : m.pr.att.rules.map((r) => ({
            op: r.op,
            n: r.n,
            grade: r.marks,
          })),
    });
    if (m.pr.portfolio.max > 0)
      put(typed(m.pr.portfolio.k, "Portfolio", m.pr.portfolio.max));
    for (const e of m.pr.exams) put(typed(e.k, e.n, e.out));
    const px = uniq("px");
    put({
      ...(keep.get("px") || {}),
      k: px,
      n: "Exams",
      t: "grp",
      max: grRound2(m.pr.examPart),
      src: m.pr.exams.map((e) => e.k),
      top: 0,
      agg: "sum",
      mul: 1,
      preset: "custom",
    });
    put({
      ...(keep.get(m.pr.k) || {}),
      k: m.pr.k,
      n: "Practical",
      t: "sum",
      max: grRound2(m.pr.max),
      src: [m.pr.att.k, m.pr.portfolio.max > 0 ? m.pr.portfolio.k : "", px].filter(Boolean),
    });
  }
  const cwkMax = grRound2(m.mid.max + m.cw.max + m.pr.max);
  put({
    ...(keep.get("cwk") || {}),
    k: uniq("cwk"),
    n: "Total Coursework",
    t: "sum",
    max: cwkMax,
    src: [m.mid.k, m.cw.k, m.pr.k],
  });
  put(typed(m.fin.k, "Final", m.fin.max));
  put({
    ...(keep.get("tot") || {}),
    k: uniq("tot"),
    n: "Total",
    t: "sum",
    max: cwkMax + m.fin.max,
    src: ["cwk", m.fin.k],
  });
  /* anything the model does not use keeps its place at the end */
  for (const i of old || []) if (!used.has(i.k)) list.push(i);
  return list;
}

/* ---------- adding up ---------- */
const grMarkOf = (g, k) => {
  const v = g ? g[k] : undefined;
  if (v === "Abs") return { v: 0, entered: true, abs: true };
  if (v === undefined || v === null || v === "" || isNaN(+v))
    return { v: null, entered: false, abs: false };
  return { v: +v, entered: true, abs: false };
};

/* one quiz/exam part: marks are fractions of each one's own "Out of", then scaled to the
   marks that part is worth. */
function grAggregate(list, mode, custom, partMax) {
  const rows = list.map((x) => ({
      ...x,
      frac:
        x.entered && x.out > 0 ? Math.max(0, Math.min(1, x.v / x.out)) : null,
    })),
    entered = rows.filter((r) => r.frac != null),
    need = (m) =>
      m === "avgAll" || m === "sumAll" || m === "split"
        ? rows.length
        : m === "avgBest2" || m === "sumBest2"
          ? 2
          : m === "best1"
            ? 1
            : Math.min(rows.length, Math.max(1, grNum(custom && custom.n, 1))),
    sorted = entered.slice().sort((a, b) => b.frac - a.frac),
    use = (n) => sorted.slice(0, n),
    sum = (xs) => xs.reduce((a, b) => a + b.frac, 0),
    mean = (xs) => (xs.length ? sum(xs) / xs.length : null);
  if (partMax <= 0) return { value: 0, rows, used: new Set(), incomplete: false };
  const req = need(mode);
  if (entered.length < req || !entered.length)
    return { value: null, rows, used: new Set(), incomplete: true };
  let v = null,
    usedRows = [];
  if (mode === "avgAll") {
    v = mean(entered) * partMax;
    usedRows = entered;
  } else if (mode === "avgBest2" || mode === "best1") {
    usedRows = use(mode === "best1" ? 1 : 2);
    v = mean(usedRows) * partMax;
  } else if (mode === "sumAll") {
    v = Math.min(1, sum(entered)) * partMax;
    usedRows = entered;
  } else if (mode === "sumBest2") {
    usedRows = use(2);
    v = Math.min(1, sum(usedRows)) * partMax;
  } else if (mode === "split") {
    usedRows = entered;
    v = ((mean(rows.slice(0, 2)) + (rows[2] ? rows[2].frac : 0)) / 2) * partMax;
  } else {
    usedRows = use(req);
    v =
      (custom && custom.mode === "sum"
        ? Math.min(1, sum(usedRows))
        : mean(usedRows)) * partMax;
  }
  const used = new Set(usedRows.map((r) => r.k));
  return { value: grRound2(v), rows, used, incomplete: false };
}

function grAttBasis(s, basis, opt) {
  const sessions = grSessions(),
    attended =
      opt && opt.attOverride != null ? Math.max(0, Math.min(sessions, +opt.attOverride)) : attN(s),
    missed = opt && opt.attOverride != null ? sessions - attended : absN(s);
  if (basis === "missed") return missed;
  if (basis === "percent") return Math.round((attended / sessions) * 100);
  return attended;
}

function grAttEval(s, att, opt) {
  const sessions = grSessions(),
    attended = grAttBasis(s, "attended", opt),
    missed = grAttBasis(s, "missed", opt),
    percent = grAttBasis(s, "percent", opt),
    basis = { attended, missed, percent, sessions };
  if (att.perSession) {
    const per = grRound2(att.max / sessions);
    return {
      value: grRound2((attended / sessions) * att.max),
      line: null,
      lines: [],
      basis,
      text: "Each session attended gives " + per + " marks",
    };
  }
  const lines = (att.rules || []).map((r) => {
      const v = basis[r.basis] != null ? basis[r.basis] : attended,
        hit = r.op === ">=" ? v >= r.n : r.op === "<=" ? v <= r.n : v === r.n;
      return { ...r, v, hit };
    }),
    first = lines.find((l) => l.hit) || null;
  return {
    value: grRound2(first ? first.marks : grNum(att.elseMarks, 0)),
    line: first,
    lines,
    basis,
    text: grRuleLine(att),
  };
}

const grRuleText = (r) =>
  grBasisName(r.basis) +
  " " +
  grOpName(r.op) +
  " " +
  grNum(r.n) +
  ": " +
  grFmt(r.marks) +
  " marks";

function grRuleLine(att) {
  if (att.perSession) return "Each session attended counts the same";
  return (att.rules || []).map(grRuleText).join(" · ");
}

/* what students will get, grouped into ranges (0 / 1 / 2-4) */
function grAttTable(att, sessions) {
  const top = att.basis === "percent" ? 100 : sessions,
    step = att.basis === "percent" ? 1 : 1,
    rows = [];
  for (let v = 0; v <= top; v += step) {
    const fake = { rules: att.rules || [], elseMarks: att.elseMarks, max: att.max };
    let marks = 0;
    if (att.perSession) marks = grRound2((v / sessions) * att.max);
    else {
      const hit = (att.rules || []).find(
        (r) =>
          (r.op === ">=" ? v >= r.n : r.op === "<=" ? v <= r.n : v === r.n) &&
          (r.basis === att.basis || !r.basis),
      );
      marks = grRound2(hit ? hit.marks : grNum(att.elseMarks, 0));
    }
    const last = rows[rows.length - 1];
    if (last && last.marks === marks) last.to = v;
    else rows.push({ from: v, to: v, marks });
  }
  return rows;
}

/* ---------- the student's number ---------- */
function grCalc(s, opt) {
  if (!opt) gradeConfigCheck();
  if (!opt && gradeCalcCache.has(s._)) return gradeCalcCache.get(s._);
  const m = grModel(),
    g = s.g || {},
    out = { vals: {}, det: {} };
  const put = (k, v) => {
    out.vals[k] = v == null ? null : grRound2(v);
    return out.vals[k];
  };

  const midM = grMarkOf(g, m.mid.k);
  const mid = midM.entered ? Math.min(midM.v, m.mid.max) : null;
  put(m.mid.k, mid);
  out.det.mid = { value: mid, max: m.mid.max, mark: midM };

  let cw = null,
    cwDet = { max: m.cw.max, mode: m.cw.mode };
  if (m.cw.mode === "recorded") {
    const r = grMarkOf(g, m.cw.k);
    cw = r.entered ? Math.min(r.v, m.cw.max) : null;
    cwDet.recorded = r;
  } else {
    const quizzes = m.cw.quizzes.map((q) => ({
        k: q.k,
        n: q.n,
        out: q.out,
        ...grMarkOf(g, q.k),
      })),
      qa = grAggregate(quizzes, m.cw.agg, m.cw.custom, m.cw.quizPart),
      projM = m.cw.project.max > 0 ? grMarkOf(g, m.cw.project.k) : { v: 0, entered: true },
      proj = projM.entered ? Math.min(projM.v, m.cw.project.max) : null;
    /* the typed parts keep their own number too, so sorting or any screen that asks
       for one item still gets the mark somebody typed */
    for (const q of quizzes) put(q.k, q.entered ? q.v : null);
    put(m.cw.project.k, projM.entered ? projM.v : null);
    if (qa.value != null && proj != null) cw = grRound2(qa.value + proj);
    cwDet = {
      ...cwDet,
      quizzes: qa.rows.map((r) => ({
        k: r.k,
        n: r.n,
        out: r.out,
        mark: r.entered ? r.v : null,
        abs: r.abs,
        counts: qa.used.has(r.k),
        dropped: r.entered && !qa.used.has(r.k),
      })),
      quizValue: qa.value,
      quizPart: m.cw.quizPart,
      project: { k: m.cw.project.k, max: m.cw.project.max, mark: projM.entered ? projM.v : null },
      projectValue: proj,
      agg: m.cw.agg,
    };
  }
  put(m.cw.k, cw);
  if (cwDet.quizValue != null) put("qz", cwDet.quizValue);
  out.det.cw = { ...cwDet, value: cw };

  let pr = null,
    prDet = { max: m.pr.max, mode: m.pr.mode };
  if (m.pr.mode === "recorded") {
    const r = grMarkOf(g, m.pr.k);
    pr = r.entered ? Math.min(r.v, m.pr.max) : null;
    prDet.recorded = r;
  } else {
    const att = grAttEval(s, m.pr.att, opt),
      pfM = m.pr.portfolio.max > 0 ? grMarkOf(g, m.pr.portfolio.k) : { v: 0, entered: true },
      pf = pfM.entered ? Math.min(pfM.v, m.pr.portfolio.max) : null,
      exams = m.pr.exams.map((e) => ({
        k: e.k,
        n: e.n,
        out: e.out,
        ...grMarkOf(g, e.k),
      })),
      ea = grAggregate(exams, m.pr.examAgg === "sum" ? "sumAll" : "avgAll", null, m.pr.examPart);
    for (const e of exams) put(e.k, e.entered ? e.v : null);
    if (att.value != null && pf != null && ea.value != null)
      pr = grRound2(att.value + pf + ea.value);
    prDet = {
      ...prDet,
      att,
      portfolio: {
        k: m.pr.portfolio.k,
        max: m.pr.portfolio.max,
        mark: pfM.entered ? pfM.v : null,
      },
      portfolioValue: pf,
      exams: ea.rows.map((r) => ({
        k: r.k,
        n: r.n,
        out: r.out,
        mark: r.entered ? r.v : null,
        abs: r.abs,
        counts: ea.used.has(r.k),
      })),
      examValue: ea.value,
      examPart: m.pr.examPart,
    };
    put(m.pr.att.k, att.value);
    if (m.pr.portfolio.max > 0) put(m.pr.portfolio.k, pf);
    if (ea.value != null) put("px", ea.value);
  }
  put(m.pr.k, pr);
  out.det.pr = { ...prDet, value: pr };

  const cwk =
      mid != null && cw != null && pr != null ? grRound2(mid + cw + pr) : null,
    finM = grMarkOf(g, m.fin.k),
    fin = finM.entered ? Math.min(finM.v, m.fin.max) : null,
    tot = cwk != null && fin != null ? grRound2(cwk + fin) : null;
  put("cwk", cwk);
  put(m.fin.k, fin);
  put("tot", grOfficial(tot));
  out.det.cwk = { value: cwk, max: m.mid.max + m.cw.max + m.pr.max, mid, cw, pr };
  out.det.fin = { value: fin, max: m.fin.max, mark: finM };
  out.det.tot = {
    value: tot,
    shown: grOfficial(tot),
    max: m.mid.max + m.cw.max + m.pr.max + m.fin.max,
    raw: tot,
  };
  out.det.m = m;
  grExtraVals(s, m, out);
  if (s._ && !opt) gradeCalcCache.set(s._, out);
  return out;
}

/* Marks in a course that was set up the old way: an item no screen owns (an old
   "best 2 of the exams", an old total) keeps the number the old calculation gave it,
   so a column never goes blank on the switch-over. Items the screens do own are read
   from the new calculation, so the two can never disagree. */
function grExtraVals(s, m, out) {
  const it = grItems(),
    g = s.g || {},
    memo = {};
  const v = (k) => {
    if (out.vals[k] != null) return out.vals[k];
    if (k in memo) return memo[k];
    const i = it.find((x) => x.k === k);
    memo[k] = null;
    if (!i) return null;
    let r = null;
    if (i.t === "in") {
      const q = g[k];
      r = q === "Abs" ? 0 : q === undefined || q === "" || isNaN(+q) ? null : +q;
    } else if (i.t === "att") {
      r = grAttEval(s, grAttFromItem(i, grNum(i.max, 0) || 10)).value;
    } else if (i.t === "grp") {
      let xs = (i.src || [])
        .map(v)
        .filter((x) => x != null)
        .sort((a, b) => b - a);
      if (xs.length) {
        const pr = i.preset || "custom";
        if (pr === "highest") r = xs[0];
        else if (pr === "highest_half") r = xs[0] / 2;
        else if (pr === "avg_all") r = xs.reduce((a, b) => a + b, 0) / xs.length;
        else if (pr === "avg_high2")
          r = xs.slice(0, 2).reduce((a, b) => a + b, 0) / Math.min(2, xs.length);
        else if (pr === "sum_high2") r = xs.slice(0, 2).reduce((a, b) => a + b, 0);
        else if (pr === "sum_all") r = xs.reduce((a, b) => a + b, 0);
        else {
          if (i.top > 0) xs = xs.slice(0, i.top);
          r = xs.reduce((a, b) => a + b, 0);
          if (i.agg === "avg") r /= xs.length;
        }
        r *= Number.isFinite(+i.mul) ? +i.mul : 1;
      }
    } else if (i.t === "sum") {
      r = (i.src || []).reduce((a, k2) => a + (v(k2) || 0), 0);
    }
    memo[k] = r == null ? null : grRound2(r);
    return memo[k];
  };
  for (const k of m.extra || []) out.vals[k] = v(k);
}

/* the one-line summaries on the grading list */
function grCwSummary(m) {
  if (m.cw.mode === "recorded")
    return "One mark you type, out of " + grFmt(m.cw.max);
  const agg = GR_AGG.find((a) => a[0] === m.cw.agg) || GR_AGG[0],
    names = m.cw.quizzes.map((q) => q.n).join(", "),
    quiz =
      m.cw.agg === "custom"
        ? (m.cw.custom.mode === "sum" ? "Add" : "Average of") +
          " best " +
          grNum(m.cw.custom.n) +
          " of " +
          names
        : agg[1] + " of " + names;
  const bits = [quiz + " (" + grFmt(m.cw.quizPart) + ")"];
  if (m.cw.project.max > 0)
    bits.push("Project (" + grFmt(m.cw.project.max) + ")");
  return bits.join(" + ");
}
function grPrSummary(m) {
  if (m.pr.mode === "recorded")
    return "One mark you type, out of " + grFmt(m.pr.max);
  const bits = ["Attendance (" + grFmt(m.pr.att.max) + ")"];
  if (m.pr.portfolio.max > 0)
    bits.push("Portfolio (" + grFmt(m.pr.portfolio.max) + ")");
  const ex =
    m.pr.exams.length > 1
      ? (m.pr.examAgg === "sum" ? "Add all " : "Average of ") +
        m.pr.exams.map((e) => e.n).join(" + ")
      : m.pr.exams.map((e) => e.n).join("");
  bits.push(ex + " (" + grFmt(m.pr.examPart) + ")");
  return bits.join(" + ");
}

/* ---------- the Excel formula box ---------- */
function grParseFormula(text, max) {
  const src = String(text || "")
    .trim()
    .replace(/^=/, "");
  if (!src) throw new Error("Type a formula first.");
  let i = 0;
  const bad = (m) => {
      throw new Error(m);
    },
    ws = () => {
      while (i < src.length && /\s/.test(src[i])) i++;
    },
    eat = (t) => {
      ws();
      if (src.slice(i, i + t.length).toUpperCase() === t.toUpperCase()) {
        i += t.length;
        return true;
      }
      return false;
    },
    peekWord = () => {
      ws();
      const m = src.slice(i).match(/^[A-Za-z_]+/);
      return m ? m[0].toUpperCase() : "";
    },
    num = () => {
      ws();
      const m = src.slice(i).match(/^-?\d+(\.\d+)?/);
      if (!m) bad("Expected a number near: " + src.slice(i, i + 18));
      i += m[0].length;
      return +m[0];
    },
    basisOf = (w) => {
      const x = w.toUpperCase();
      if (/^(SESSIONS|ATTENDED|ATTENDANCE|PRESENT)$/.test(x)) return "attended";
      if (/^(MISSED|ABSENCES|ABSENT|MISSING)$/.test(x)) return "missed";
      if (/^(PERCENT|PERCENTAGE|%)$/.test(x)) return "percent";
      return null;
    },
    cond = () => {
      ws();
      const w = src.slice(i).match(/^[A-Za-z_%]+/);
      if (!w) bad("A condition must start with sessions, missed or percent.");
      const b = basisOf(w[0]);
      if (!b) bad('"' + w[0] + '" is not something the app can count. Use sessions, missed or percent.');
      i += w[0].length;
      ws();
      const op = src.slice(i).match(/^(>=|<=|<>|>|<|=)/);
      if (!op) bad("Add is at least, is at most or is exactly.");
      i += op[0].length;
      const o = op[0] === ">" ? ">=" : op[0] === "<" ? "<=" : op[0] === "=" ? "=" : op[0] === "<>" ? "=" : op[0];
      if (op[0] === ">" || op[0] === "<")
        bad("Use >= or <= so the rule has no gap.");
      const n = num();
      if (n < 0) bad("A condition cannot be below zero.");
      if (b === "percent" && n > 100) bad("Percent cannot be above 100.");
      return { basis: b, op: o, n };
    },
    val = () => {
      const n = num();
      if (n < 0) bad("Marks cannot be below zero.");
      if (n > max) bad("Marks cannot be above " + max + ".");
      return n;
    },
    expr = () => {
      ws();
      const w = peekWord();
      if (w === "IF") {
        i += 2;
        if (!eat("(")) bad("IF needs a ( after it.");
        const c = cond();
        if (!eat(",")) bad("IF needs a comma after its condition.");
        const a = val();
        if (!eat(",")) bad("IF needs the marks to give when it is true.");
        const b = expr();
        if (!eat(")")) bad("Close the IF with ).");
        return { rules: [{ ...c, marks: a }, ...b.rules], elseMarks: b.elseMarks };
      }
      if (w === "IFS") {
        i += 3;
        if (!eat("(")) bad("IFS needs a ( after it.");
        const rules = [];
        let els = 0;
        for (;;) {
          ws();
          if (peekWord() === "TRUE") {
            i += 4;
            if (!eat(",")) bad("TRUE needs a comma after it.");
            els = val();
            if (!eat(")")) bad("Close the IFS with ).");
            break;
          }
          const c = cond();
          if (!eat(",")) bad("Each IFS condition needs the marks to give after a comma.");
          rules.push({ ...c, marks: val() });
          ws();
          if (eat(")")) break;
          if (!eat(",")) bad("Put a comma between IFS lines.");
        }
        return { rules, elseMarks: els };
      }
      return { rules: [], elseMarks: val() };
    };
  const r = expr();
  ws();
  if (i < src.length) bad("Something after the formula was not understood: " + src.slice(i, i + 20));
  if (!r.rules.length && !r.elseMarks)
    bad("This formula gives every student the same mark.");
  return {
    basis: r.rules[0] ? r.rules[0].basis : "attended",
    rules: r.rules.slice(0, 4),
    elseMarks: r.elseMarks,
    formula: src,
  };
}

/* the ladder as a nested IF, for the doctor who wants to copy it into Excel */
function grFormulaOf(att) {
  if (att.perSession) return "=ROUND(sessions * " + grRound2(att.max / grSessions()) + ", 2)";
  const one = (r) =>
      'IF(' +
      (r.basis === "attended" ? "sessions" : r.basis === "missed" ? "missed" : "percent") +
      (r.op === ">=" ? ">=" : r.op === "<=" ? "<=" : "=") +
      grNum(r.n) +
      "," +
      grNum(r.marks) +
      ",",
    tail = grNum(att.elseMarks) + ")".repeat((att.rules || []).length);
  return "=" + (att.rules || []).map(one).join("") + tail;
}

/* the six official columns, in the order the university sheet uses them */
function grOfficialItems() {
  const m = grModel(),
    keys = [m.mid.k, m.cw.k, m.pr.k, "cwk", m.fin.k, "tot"];
  return keys.map(grItem).filter(Boolean);
}
