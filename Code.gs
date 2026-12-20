const SchoolDB_ = (() => {
  // 공통 자료형. 값 미입력은 null, 실제 0점은 0으로 유지한다.
  const VERSION = "1.2.0";
  const SYSTEMS = {
    ABCDE: "A~E",
    ABCDEI: "A~E · 미도달(I)",
    ABC: "A~C",
    ABCI: "A~C · 미도달(I)",
    P: "이수형 P",
    PF: "이수형 P/F",
  };
  const RANKS = { 5: "5등급", 9: "9등급", 0: "미산출" };
  const RULE = {
    digits: 0,
    unit: 0.1,
    equal: false,
    verified: false,
    weighted: false,
    score: "raw",
    small: "확인",
    threshold: 5,
    totalDigits: 2,
    note: "",
  };
  const num = (v) =>
    v == null || String(v).trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v);
  const clean = (v) =>
    String(v ?? "")
      .normalize("NFKC")
      .replace(/\s+/g, "")
      .trim();
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const round = (x, d = 0) =>
    Math.round((x + Number.EPSILON * Math.max(1, Math.abs(x)) * 5) * 10 ** d) / 10 ** d;
  const isPass = (p) => p.system.startsWith("P");
  const edges = (p) =>
    isPass(p) ? [] : Array.from(p.system.slice(0, -1), (x, i) => x + "/" + p.system[i + 1]);
  const written = (p) => p.items.filter((e) => e.type === "지필");
  const practice = (p) => p.items.filter((e) => e.type === "수행");
  const sameWeights = (p) =>
    practice(p).every((e, i, a) => Math.abs(e.weight / e.max - a[0].weight / a[0].max) < 1e-9);
  function units(p, mode) {
    const a = practice(p);
    return mode === "each" || !a.length
      ? a
      : [
          {
            id: "sum",
            name: "전체영역",
            weight: sum(a.map((e) => e.weight)),
            max: sum(a.map((e) => e.max)),
            base: a.some((e) => e.base == null) ? null : sum(a.map((e) => e.base)),
            type: "수행",
          },
        ];
  }
  // 2026-12-12에 제공된 입력과 결과 1건만 대조한다. 규칙 검증과 별개다.
  function matchesNeis(p, mode, values = {}, limits = []) {
    const exams = written(p),
      tasks = practice(p);
    const eq = (x, y) => Array.isArray(x) && x.length === y.length && y.every((v, i) => v === x[i]);
    return (
      p.method === "추정" &&
      mode === "sum" &&
      p.system === "ABCDE" &&
      p.rule.unit === 0.1 &&
      p.rule.digits === 0 &&
      exams.length === 2 &&
      tasks.length === 2 &&
      exams.every((e) => e.weight === 30 && e.max === 100) &&
      tasks.every((e) => e.weight === 20 && e.max === 100) &&
      eq(values[exams[0].id], [79.2, 63.8, 48.4, 33]) &&
      eq(values[exams[1].id], [68.4, 53.8, 39.2, 24.6]) &&
      eq(values.sum, [181, 161.1, 141.1, 121.2]) &&
      eq(limits, [80, 68, 55, 42])
    );
  }
  function emptyPlan(year = 2026, term = 2, grade = 2) {
    return {
      year,
      term,
      grade,
      subject: "",
      category: "",
      system: "ABCDE",
      method: "추정",
      rank: "5",
      rule: { ...RULE },
      fixed: [],
      items: [
        { type: "지필", name: "1차 정기시험", weight: 30, id: "w1", max: 100, base: 0 },
        { type: "지필", name: "2차 정기시험", weight: 30, id: "w2", max: 100, base: 0 },
        ...[1, 2].map((i) => ({
          type: "수행",
          name: "수행평가 " + i,
          weight: 20,
          max: 100,
          base: null,
          id: "p" + i,
        })),
      ],
    };
  }
  function planKey(p) {
    return [p.year, p.term, p.grade, clean(p.subject)].join("|");
  }
  function ruleIssues(r) {
    const a = [];
    if (
      ![0, 1, 2].includes(r.digits) ||
      ![0, 1, 2, 3, 4].includes(r.totalDigits) ||
      ![0.1, 1].includes(r.unit) ||
      !["raw", "total"].includes(r.score)
    )
      a.push("산출 자릿수와 입력 단위를 확인하세요.");
    if (
      !["확인", "산출", "미산출"].includes(r.small) ||
      !Number.isInteger(r.threshold) ||
      r.threshold < 0
    )
      a.push("소인수 기준을 확인하세요.");
    if ((r.verified || r.weighted) && !clean(r.note)) a.push("검증 근거를 입력하세요.");
    return a;
  }
  function planIssues(p, allowTeacherInput = false) {
    let a = [];
    if (
      !clean(p.subject) ||
      !Number.isInteger(p.year) ||
      p.year < 2000 ||
      p.year > 2200 ||
      ![1, 2].includes(p.term) ||
      ![1, 2, 3].includes(p.grade)
    )
      a.push("학년도·학기·학년과 과목명을 확인하세요.");
    if (
      !Object.keys(SYSTEMS).includes(p.system) ||
      !["고정", "추정"].includes(p.method) ||
      !Object.keys(RANKS).includes(p.rank)
    )
      return [...a, "성취도·분할 방식·석차 유형을 확인하세요."];
    if (isPass(p) && p.rank !== "0") a.push("이수형은 석차 미산출을 선택하세요.");
    if (!isPass(p) && p.method === "고정" && p.fixed.length !== edges(p).length)
      a.push("활성 수준에 맞는 고정 경계 수를 확인하세요.");
    if (!isPass(p) && p.method === "고정")
      a.push(
        ...cutIssues(p, [{ id: "fixed", name: "고정 경계", max: 100, base: 0 }], { fixed: p.fixed }),
      );
    if (!isPass(p) && (!p.items.length || Math.abs(sum(p.items.map((e) => e.weight)) - 100) > 1e-7))
      a.push("평가 반영비율의 합을 100%로 맞추세요.");
    if (written(p).length > 2) a.push("정기시험은 두 개까지 등록합니다.");
    if (
      new Set(p.items.map((e) => e.id)).size !== p.items.length ||
      new Set(p.items.map((e) => clean(e.name))).size !== p.items.length
    )
      a.push("평가 ID와 이름은 서로 달라야 합니다.");
    p.items.forEach((e, i) => {
      const tag = e.name || "평가 " + (i + 1);
      if (
        !clean(e.name) ||
        !["지필", "수행"].includes(e.type) ||
        !/^[a-zA-Z]\w{0,39}$/.test(e.id) ||
        ["sum", "fixed", "constructor", "prototype", "toString"].includes(e.id)
      )
        a.push(tag + "의 이름·종류·ID를 확인하세요.");
      if (!(e.max > 0 && e.max <= 100000 && e.weight > 0 && e.weight <= 100))
        a.push(tag + "의 만점·비율을 확인하세요.");
      if (e.type === "수행" && e.base == null && !allowTeacherInput && !isPass(p) && p.method === "추정")
        a.push(tag + " 기본점수를 입력하세요.");
      if (e.base != null && (e.base < 0 || e.base > e.max))
        a.push(tag + "의 기본점수가 범위를 벗어났습니다.");
    });
    return a.concat(ruleIssues(p.rule));
  }
  function cutIssues(p, rows, values, grid = false) {
    const a = [];
    for (const e of rows) {
      // 수행평가는 합계와 개별 영역 모두 같은 점수를 허용한다. 지필·고정은 시트의 설정을 따른다.
      const allowEqual = e.type === "수행" || p.rule.equal;
      let prev = null;
      for (const [j, label] of edges(p).entries()) {
        const v = num(values[e.id]?.[j]);
        let msg = "";
        if (v == null) msg = "미입력";
        else if (v < (e.base ?? 0) || v > e.max) msg = "허용 범위 " + (e.base ?? 0) + "~" + e.max + "점";
        else if (grid && Math.abs(v / p.rule.unit - Math.round(v / p.rule.unit)) > 1e-6)
          msg = p.rule.unit + "점 단위";
        else if (prev != null && (v > prev || (!allowEqual && v === prev)))
          msg = allowEqual
            ? "앞 경계(" + prev + "점)와 같거나 낮게 입력하세요."
            : "앞 경계보다 낮아야 합니다";
        if (msg) a.push(e.name + " " + label + " · " + msg);
        prev = v;
      }
    }
    return a;
  }
  function fixedValues(p) {
    return p.system.startsWith("ABC") && p.system.includes("D")
      ? [90, 80, 70, 60, ...(p.system.endsWith("I") ? [40] : [])]
      : [80, 60, ...(p.system.endsWith("I") ? [40] : [])];
  }

  const ruleLabels = {
    rounding: "학기말 분할점수 반올림",
    precision: "환산총점 정밀도",
    judgment: "성취도 판정 기준",
    ranking: "석차 산출 규칙",
    combined: "차등 가중치 전체영역 합산",
    minimum: "최소 성취수준",
  };
  function ruleConditions(p, mode, key, order = []) {
    const r = p.rule;
    const base = {
      course: planKey(p),
      version: String(p.ruleVersion || "1"),
      system: p.system,
      reference: p.standardId || "",
      revision: p.standardRevision || "",
    };
    const items = p.items
      .map((e) => [e.id, e.type, e.max, e.weight])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (key === "rounding" || key === "combined")
      return {
        ...base,
        items,
        method: p.method,
        mode,
        digits: r.digits,
        unit: r.unit,
        equal: r.equal,
        formula: "weighted-sum-half-up",
      };
    if (key === "precision")
      return { ...base, items, totalDigits: r.totalDigits, formula: "sum-before-round" };
    if (key === "judgment")
      return {
        ...base,
        method: p.method,
        score: r.score,
        totalDigits: r.totalDigits,
        digits: r.digits,
        comparison: "gte",
        fixed: p.method === "고정" ? p.fixed : null,
      };
    if (key === "ranking")
      return {
        ...base,
        rank: p.rank,
        threshold: r.threshold,
        small: r.small,
        totalDigits: r.totalDigits,
        order: [...order],
        formula: "cumulative-midrank",
      };
    return { ...base, score: r.score, totalDigits: r.totalDigits };
  }

  // 분할점수의 두 입력 방식은 독립적으로 확인한다.
  const proofSlots = [
    "rounding",
    "roundingEach",
    "precision",
    "judgment",
    "ranking",
    "combined",
    "minimum",
  ];
  const proofKind = (slot) => (slot === "roundingEach" ? "rounding" : slot);
  function slotAllowed(p, slot) {
    if (!proofSlots.includes(slot) || isPass(p)) return false;
    if (slot === "combined") return p.method === "추정" && !sameWeights(p);
    if (proofKind(slot) === "rounding")
      return p.method === "추정" && (slot === "rounding" || practice(p).length > 0);
    return slot !== "ranking" || p.rank !== "0";
  }
  function validateOrder(p, order) {
    return (
      Array.isArray(order) &&
      order.length <= p.items.length &&
      new Set(order).size === order.length &&
      order.every((id) => p.items.some((e) => e.id === id))
    );
  }
  function isoProofDay(x) {
    return (
      typeof x === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(x) &&
      Number.isFinite(Date.parse(x)) &&
      new Date(x).toISOString().slice(0, 10) === x
    );
  }
  function proofShape(p, slot, data, mode, order) {
    if (
      !slotAllowed(p, slot) ||
      !data ||
      data.confirmed !== true ||
      data.slot !== slot ||
      !isoProofDay(data.date) ||
      typeof data.source !== "string" ||
      !clean(data.source) ||
      data.source.length > 360 ||
      typeof p.ruleVersion !== "string" ||
      !clean(p.ruleVersion)
    )
      return false;
    if (
      slot === "minimum" &&
      (!Number.isFinite(data.limit) ||
        data.limit <= 0 ||
        data.limit > 100 ||
        !["raw", "total"].includes(data.score) ||
        data.comparison !== "lt")
    )
      return false;
    if (slot === "ranking" && !validateOrder(p, order)) return false;
    const k = proofKind(slot);
    if (
      (k === "rounding" && mode !== (slot === "rounding" ? "sum" : "each")) ||
      (slot === "combined" && mode !== "sum")
    )
      return false;
    return true;
  }
  // 관리자 공통 DB v3. 기본설정과 아래 다섯 표가 논리 시트 여섯 개를 구성한다.
  const SCHEMA = 3;
  const HEAD = {
    학년별교육과정: ["학년도", "학년", "입학년도", "교육과정"],
    개설과목: [
      "과목 키",
      "학년도",
      "학기",
      "학년",
      "과목",
      "교과분류",
      "분할 방식",
      "성취도",
      "석차",
      "고정 경계(쉼표)",
      "원본 위치",
      "원본 내용",
      "확인 사항",
      "관리자 조치",
      "확인 근거",
      "배포",
      "과목기준ID",
      "학교 계획 확인일",
      "학교 확인 지문",
    ],
    평가영역: [
      "과목 키",
      "영역 ID",
      "구분",
      "평가명",
      "만점",
      "반영비율",
      "기본점수",
      "시기",
      "단계(횟수)",
    ],
    과목기준DB: [
      "과목기준ID",
      "교육과정",
      "공식 과목명",
      "공식 과목코드",
      "교과",
      "과목 유형",
      "성취도 체계",
      "석차등급 산출 유형",
      "시작 학년도",
      "시작 학기",
      "종료 학년도",
      "종료 학기",
      "공식 출처",
      "예외 근거",
      "공식 기준 확인일",
      "공식 확인 지문",
    ],
    산출규칙: [
      "과목 키",
      "경계 소수 자릿수",
      "수행 단위",
      "동일 경계 허용",
      "판정 기준",
      "환산총점 자릿수",
      "소인수 이하",
      "소인수 처리",
      "경계 규칙 검증",
      "가중치 차등 합산 검증",
      "검증 근거",
      "규칙 버전",
      "반올림 근거(전체)",
      "반올림 근거(영역별)",
      "정밀도 근거",
      "성취도 근거",
      "석차 근거",
      "차등 합산 근거",
      "최소 성취수준 근거",
    ],
  };
  const decisions = ["미확인", "원본 확인", "직접 수정", "공식 기준 적용"];
  const yes = (v) => (v ? "예" : "아니오");
  const stringRow = (a) => a.map((v) => (v == null ? "" : String(v)));
  const localDate = (v) =>
    typeof v === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  const validStamp = (v) =>
    typeof v === "string" &&
    localDate(v.slice(0, 10)) &&
    /^.{10} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v);
  const exactFields = (value, keys) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(value, k));
  function canonicalDB(v) {
    return JSON.stringify(v, (k, x) =>
      x && typeof x === "object" && !Array.isArray(x)
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((n) => [n, x[n]]),
          )
        : x,
    );
  }
  // 한국어를 포함하는 UTF-8 입력에 대해 Apps Script와 브라우저에서 같은 SHA-256을 쓴다.
  function dbDigest(v) {
    const s = canonicalDB(v);
    if (typeof Utilities !== "undefined" && s.length > 4096)
      return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
        .map((x) => (x & 255).toString(16).padStart(2, "0"))
        .join("");
    const h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const bytes =
      typeof TextEncoder !== "undefined"
        ? new TextEncoder().encode(s)
        : Uint8Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0));
    const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64),
      dv = new DataView(padded.buffer);
    padded.set(bytes);
    padded[bytes.length] = 128;
    dv.setUint32(padded.length - 4, bytes.length * 8);
    const r = (x, n) => (x >>> n) | (x << (32 - n)),
      w = new Int32Array(64);
    for (let o = 0; o < padded.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const u = w[i - 15],
          v = w[i - 2];
        w[i] =
          w[i - 16] + (r(u, 7) ^ r(u, 18) ^ (u >>> 3)) + w[i - 7] + (r(v, 17) ^ r(v, 19) ^ (v >>> 10));
      }
      let [a, b, c, d, e, f, g, z] = h;
      for (let i = 0; i < 64; i++) {
        const u = z + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + k[i] + w[i];
        const v = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
        z = g;
        g = f;
        f = e;
        e = (d + u) | 0;
        d = c;
        c = b;
        b = a;
        a = (u + v) | 0;
      }
      [a, b, c, d, e, f, g, z].forEach((v, i) => (h[i] = (h[i] + v) | 0));
    }
    return h.map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
  }
  function tablesFromPlans(plans, year, term) {
    const t = Object.fromEntries(Object.keys(HEAD).map((n) => [n, []]));
    for (const p of plans) {
      const key = planKey(p),
        cohort = p.year - p.grade + 1,
        r = p.rule;
      const type = p.curriculum || (cohort >= 2025 ? "2022 개정" : "2015 개정");
      if (!t.학년별교육과정.some((row) => +row[0] === p.year && +row[1] === p.grade))
        t.학년별교육과정.push(stringRow([p.year, p.grade, cohort, type]));
      t.개설과목.push(
        stringRow([
          key,
          p.year,
          p.term,
          p.grade,
          p.subject,
          p.category,
          p.method,
          p.system,
          p.rank,
          p.fixed.join(","),
          p.location,
          p.origin,
          p.warning,
          p.decision || "미확인",
          p.reason,
          p.publish === false ? "제외" : "적용",
          p.standardId || "",
          "",
          "",
        ]),
      );
      for (const e of p.items)
        t.평가영역.push(
          stringRow([key, e.id, e.type, e.name, e.max, e.weight, e.base, e.period, e.times]),
        );
      t.산출규칙.push(
        stringRow([
          key,
          r.digits,
          r.unit,
          yes(r.equal),
          r.score,
          r.totalDigits,
          r.threshold,
          r.small,
          yes(r.verified),
          yes(r.weighted),
          r.note,
          p.ruleVersion || "1",
          ...Array(7).fill(""),
        ]),
      );
    }
    return { year, term, tables: t };
  }
  function normalizeDraft(raw) {
    if (!exactFields(raw, ["year", "term", "tables"]) || !exactFields(raw.tables, Object.keys(HEAD)))
      throw Error("공통 DB의 필수 표 또는 항목이 다릅니다.");
    if (
      !["string", "number"].includes(typeof raw.year) ||
      !["string", "number"].includes(typeof raw.term)
    )
      throw Error("학년도 또는 학기 자료 형식 오류");
    const d = tablesFromPlans([], num(raw.year), num(raw.term));
    if (!Number.isInteger(d.year) || d.year < 2000 || d.year > 2200 || ![1, 2].includes(d.term))
      throw Error("적용 학년도와 학기를 확인하세요.");
    let size = 0;
    for (const [name, heads] of Object.entries(HEAD)) {
      const rows = raw.tables[name];
      if (!Array.isArray(rows) || rows.length > 10000)
        throw Error(name + " 시트의 행 형식을 확인하세요.");
      d.tables[name] = rows
        .map((row, i) => {
          if (
            !Array.isArray(row) ||
            row.length !== heads.length ||
            row.some(
              (v) =>
                !["number", "string"].includes(typeof v) ||
                String(v).length > 15000 ||
                /^\s*=|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(String(v)),
            )
          )
            throw Error(name + " " + (i + 2) + "행의 열 수나 입력 형식이 맞지 않습니다.");
          const data = stringRow(row).map((v) => v.trim());
          size += data.join("").length;
          if (size > 2500000) throw Error("편집 자료 용량이 너무 큽니다. 과도한 설명을 줄이세요.");
          return data;
        })
        .filter((row) => row.some((v) => v));
    }
    return d;
  }
  function validPeriod(y, t) {
    return /^(20\d\d|21\d\d|2200)$/.test(y) && /^[12]$/.test(t);
  }
  const validRef = (id) => /^[a-zA-Z0-9가-힣][a-zA-Z0-9가-힣_.-]{0,63}$/.test(id);
  const periodNumber = (y, t) => +y * 2 + Number(t) - 1;
  function applicableStandard(r, course, y, t) {
    if (!r || !course || course[3] !== r[1]) return false;
    // 학년별 교육과정이 잘못 연결된 경우에도 배포용 대조 후보의 대상 학년을 벗어나지 않는다.
    if (r[0].startsWith("C2022-") && (+course[2] < 2025 || r[1] !== "2022 개정")) return false;
    if (r[0].startsWith("C2015-") && (+course[1] !== 3 || +y !== 2026 || r[1] !== "2015 개정"))
      return false;
    const value = periodNumber(y, t);
    return value >= periodNumber(r[8], r[9]) && (!r[10] || value <= periodNumber(r[10], r[11]));
  }
  function referenceIssues(r) {
    const issues = [];
    if (
      !validRef(r[0]) ||
      !r[1] ||
      !(r[2] || r[3]) ||
      !r[5] ||
      !Object.keys(SYSTEMS).includes(r[6]) ||
      !Object.keys(RANKS).includes(r[7])
    )
      issues.push("과목기준ID, 교육과정, 공식 명칭 또는 코드, 유형, 성취도, 석차를 확인하세요.");
    if (!clean(r[12])) issues.push("공식 출처를 입력하세요.");
    if (
      !validPeriod(r[8], r[9]) ||
      ((r[10] || r[11]) &&
        (!validPeriod(r[10], r[11]) || periodNumber(r[8], r[9]) > periodNumber(r[10], r[11])))
    )
      issues.push("시작과 종료 학년도 및 학기를 확인하세요.");
    if (r[6].startsWith("P") && r[7] !== "0") issues.push("이수형 기준의 석차 유형을 확인하세요.");
    return issues;
  }
  const officialHash = (r) => dbDigest(r.slice(0, 14));
  const requiresReview = (r) => !!r && r[12].startsWith("재대조 필요");
  const officialConfirmed = (r) =>
    !!(
      r &&
      !requiresReview(r) &&
      localDate(r[14]) &&
      r[15] === officialHash(r) &&
      !referenceIssues(r).length
    );
  // 저장된 확인은 항목별 산식, 적용 범위, 해당 공식 기준, 근거, 확인일과 묶는다.
  function buildEvidence(p, slot, request, date) {
    const source = typeof request.source === "string" ? request.source.trim() : "";
    const mode = slot === "roundingEach" ? "each" : "sum";
    const order = slot === "ranking" ? request.order : [];
    if (
      !isoProofDay(date) ||
      !slotAllowed(p, slot) ||
      !clean(source) ||
      source.length > 360 ||
      /[\u0000-\u001f]/.test(source) ||
      !p.standardRevision ||
      !validateOrder(p, order)
    )
      throw Error("규칙, 확인 근거, 적용 조건을 확인하세요.");
    const conditions = ruleConditions(p, mode, proofKind(slot), order);
    const data = { slot, source, date, confirmed: true, conditions };
    if (slot === "minimum")
      Object.assign(data, { score: request.score, limit: request.limit, comparison: "lt" });
    if (!proofShape(p, slot, data, mode, order))
      throw Error("최소 성취수준은 점수 종류와 0점 초과 100점 이하의 검증된 기준이 필요합니다.");
    return { ...data, seal: dbDigest(data) };
  }
  function decodeEvidence(p, slot, raw) {
    try {
      const data = JSON.parse(raw);
      const actual = buildEvidence(
        p,
        slot,
        { source: data.source, order: data.conditions?.order, score: data.score, limit: data.limit },
        data.date,
      );
      return canonicalDB(actual) === canonicalDB(data) ? actual : null;
    } catch {
      return null;
    }
  }
  function readDraft(input) {
    const d = normalizeDraft(input),
      t = d.tables;
    const errors = [],
      keys = new Set(t.개설과목.map((r) => r[0]));
    const refs = new Map(),
      courses = new Map(),
      rules = new Map(),
      items = new Map();
    if (keys.size !== t.개설과목.length) errors.push("중복된 과목 키가 있습니다.");
    for (const r of t.학년별교육과정) {
      const k = r[0] + "|" + r[1];
      if (
        courses.has(k) ||
        !validPeriod(r[0], "1") ||
        !["1", "2", "3"].includes(r[1]) ||
        +r[2] !== +r[0] - Number(r[1]) + 1 ||
        !r[3]
      )
        errors.push("학년별 교육과정 중복 또는 적용 학년 오류");
      courses.set(k, r);
    }
    for (const r of t.과목기준DB) {
      if (!validRef(r[0]) || refs.has(r[0])) errors.push("과목기준ID 중복 또는 형식 오류");
      refs.set(r[0], r);
    }
    for (const r of t.산출규칙) {
      if (!keys.has(r[0]) || rules.has(r[0])) errors.push("산출규칙의 중복 또는 연결 오류");
      rules.set(r[0], r);
    }
    for (const r of t.평가영역) {
      if (!keys.has(r[0])) errors.push("평가영역의 연결 오류");
      if (!items.has(r[0])) items.set(r[0], []);
      items.get(r[0]).push(r);
    }
    const plans = t.개설과목.map((row) => {
      const [
        key,
        y,
        term,
        grade,
        subject,
        category,
        method,
        system,
        rank,
        fixed,
        location,
        origin,
        warning,
        decision,
        reason,
        publish,
        standardId,
        schoolDate,
        schoolSeal,
      ] = row;
      const rule = rules.get(key),
        course = courses.get(y + "|" + grade),
        ref = refs.get(standardId);
      const p = {
        year: num(y),
        term: num(term),
        grade: num(grade),
        subject,
        category,
        method,
        system,
        rank,
        fixed: fixed ? fixed.split(",").map(num) : [],
        location,
        origin,
        warning,
        decision,
        reason,
        publish: publish !== "제외",
        standardId,
        curriculum: course?.[3] || "",
      };
      const areas = items.get(key) || [];
      p.items = areas.map(([, id, type, name, max, weight, base, period, times]) => ({
        id,
        type,
        name,
        max: num(max),
        weight: num(weight),
        base: num(base),
        period,
        times,
      }));
      p.official = ref || Array(16).fill("");
      p.source = ref?.[12] || "";
      p.rule = rule
        ? {
            digits: num(rule[1]),
            unit: num(rule[2]),
            equal: rule[3] === "예",
            score: rule[4],
            totalDigits: num(rule[5]),
            threshold: num(rule[6]),
            small: rule[7],
            verified: rule[8] === "예",
            weighted: rule[9] === "예",
            note: rule[10],
          }
        : { ...RULE };
      p.ruleVersion = rule?.[11] || "";
      const structural = planIssues(p, true);
      if (
        key !== planKey(p) ||
        subject.includes("|") ||
        !validPeriod(y, term) ||
        !["1", "2", "3"].includes(grade)
      )
        errors.push("개설과목 키와 학기·과목명을 확인하세요.");
      if (!rule) errors.push(key + " · 연결된 산출규칙 행이 없습니다.");
      else if (!rule[11] || [3, 8, 9].some((i) => !["예", "아니오"].includes(rule[i])))
        structural.push("산출규칙 값과 버전을 확인하세요.");
      if (!["제외", "적용"].includes(publish)) errors.push(key + " · 배포 여부가 잘못되었습니다.");
      if (!decisions.includes(decision)) structural.push("관리자 조치 선택 필요");
      if (!course) errors.push(key + " · 해당 학년의 교육과정이 없습니다.");
      if (standardId && !ref) structural.push("과목기준ID 연결 오류 · " + standardId);
      if (areas.some((r) => r[6] !== "" && num(r[6]) === null)) structural.push("기본점수 형식 확인");
      if (areas.length > 128) structural.push("평가영역 개수를 확인하세요.");
      if (!category) structural.push("교과분류 확인");
      const checks = structural.slice();
      const fingerprint = dbDigest([row.slice(0, 15), course || [], areas, rule?.slice(0, 12) || []]);
      const schoolOK = localDate(schoolDate) && schoolSeal === fingerprint;
      if (!decisions.slice(1).includes(decision)) checks.push("관리자 조치 미선택");
      if (!reason) checks.push("확인 근거 미입력");
      if (!schoolOK) checks.push("학교 평가계획 확인 필요");
      const valid = officialConfirmed(ref);
      const inScope = applicableStandard(ref, course, y, term);
      const diff = [];
      if (ref) {
        if (ref[2] && clean(ref[2]) !== clean(subject)) diff.push("과목명");
        if (ref[5] !== category) diff.push("유형");
        if (ref[6] !== system) diff.push("성취도");
        if (ref[7] !== rank) diff.push("석차");
      }
      const allowed = decision === "직접 수정" && !!reason && !!ref?.[13];
      if (!ref) checks.push("공식 과목기준 연결 필요");
      else {
        if (!valid)
          checks.push(requiresReview(ref) ? "체육 석차 표기 재대조 필요" : "공식 자료 확인 필요");
        if (!inScope) checks.push("교육과정 또는 유효 적용 시기 불일치");
        if (diff.length && !allowed) checks.push("공식 기준 불일치 · " + diff.join(", "));
      }
      p.standardRevision = valid ? ref[15] : "";
      p.evidence = {};
      p.badEvidence = [];
      proofSlots.forEach((slot, i) => {
        const raw = rule?.[12 + i];
        if (!raw) return;
        const item = decodeEvidence(p, slot, raw);
        if (item) p.evidence[slot] = item;
        else p.badEvidence.push(slot);
      });
      p.structural = structural;
      p.fingerprint = fingerprint;
      p.schoolDate = schoolOK ? schoolDate : "";
      p.officialDate = valid ? ref[14] : "";
      p.checks = checks;
      p.review = !ref
        ? "연결 전"
        : !valid
          ? "공식 기준 확인 전"
          : !inScope
            ? "적용 범위 불일치"
            : diff.length && !allowed
              ? "불일치"
              : !schoolOK
                ? "학교 계획 확인 전"
                : checks.length
                  ? "확인 필요"
                  : diff.length
                    ? "예외 적용"
                    : "일치";
      return p;
    });
    const active = plans.filter((p) => p.publish);
    const current = active.some((p) => p.year === d.year && p.term === d.term);
    return {
      plans,
      active,
      errors,
      current,
      blocking: errors.length + active.filter((p) => p.checks.length).length + (current ? 0 : 1),
    };
  }
  function carryConfirmations(before, proposed) {
    const d = normalizeDraft(proposed),
      old = readDraft(before),
      prev = new Map(old.plans.map((p) => [planKey(p), p]));
    const refs = new Map(before.tables.과목기준DB.map((r) => [r[0], r]));
    for (const row of d.tables.과목기준DB) {
      const r = refs.get(row[0]);
      const same = r && officialConfirmed(r) && officialHash(r) === officialHash(row);
      row[14] = same ? r[14] : "";
      row[15] = same ? r[15] : "";
    }
    // 저장 요청에 포함된 임의의 승인 필드는 무시한다. 서버가 기존 기록만 승계한다.
    for (const r of d.tables.산출규칙) r.fill("", 12);
    const check = readDraft(d);
    if (check.errors.length) throw Error(check.errors[0]);
    d.tables.개설과목.forEach((r, i) => {
      const previous = prev.get(r[0]),
        ok = previous && previous.schoolDate && previous.fingerprint === check.plans[i].fingerprint;
      r[17] = ok ? previous.schoolDate : "";
      r[18] = ok ? previous.fingerprint : "";
      const plan = check.plans[i],
        rule = d.tables.산출규칙.find((q) => q[0] === r[0]);
      if (previous && rule)
        for (const [slot, proof] of Object.entries(previous.evidence)) {
          const raw = canonicalDB(proof);
          if (decodeEvidence(plan, slot, raw)) rule[12 + proofSlots.indexOf(slot)] = raw;
        }
    });
    return d;
  }
  function requireVerified(draft) {
    const report = readDraft(draft);
    if (report.plans.some((p) => p.badEvidence.length))
      throw Error("산출규칙 근거가 달라졌습니다. 편집본을 저장하고 다시 확인하세요.");
    if (report.blocking)
      throw Error(
        report.errors[0] ||
          (!report.current
            ? "현재 학년도·학기 적용 과목이 없습니다."
            : "공식 기준과 학교 계획의 확인 및 오류 해소가 필요합니다."),
      );
    return report;
  }
  function snapshotOf(raw, id, date, time) {
    const draft = normalizeDraft(raw),
      v = requireVerified(draft);
    if (v.active.some((p) => Object.values(p.evidence).some((e) => e.date > date)))
      throw Error("통합 검증 이후의 규칙 확인입니다.");
    const schoolDates = [...new Set(v.active.map((p) => p.schoolDate))].sort(),
      officialDates = [...new Set(v.active.map((p) => p.officialDate))].sort();
    if (
      !localDate(date) ||
      !validStamp(time) ||
      date > time.slice(0, 10) ||
      schoolDates.at(-1) > date ||
      officialDates.at(-1) > date
    )
      throw Error("확인일 또는 적용 시각이 잘못되었습니다.");
    const snapshot = { id, date, applied: time, schoolDates, officialDates, draft };
    return { ...snapshot, digest: dbDigest(snapshot) };
  }
  function publishVersion(history, snapshot) {
    return [snapshot, ...history.filter((s) => s.id !== snapshot.id)].slice(0, 6);
  }
  function checkHistory(versions) {
    if (
      !Array.isArray(versions) ||
      versions.length > 6 ||
      new Set(versions.map((s) => s?.id)).size !== versions.length
    )
      throw Error("적용본 이력을 확인하세요.");
    return versions.map((s) => {
      if (
        !exactFields(s, ["id", "date", "applied", "schoolDates", "officialDates", "draft", "digest"]) ||
        !/^\d{8}-\d{6}-[a-f0-9]{6,12}$/.test(s.id)
      )
        throw Error("지원하지 않는 적용본 형식입니다.");
      const rebuilt = snapshotOf(s.draft, s.id, s.date, s.applied);
      if (canonicalDB(s) !== canonicalDB(rebuilt)) throw Error("적용본 무결성 검사에 실패했습니다.");
      return rebuilt;
    });
  }
  function publishedConfig(versions, year, term) {
    const s = versions[0];
    if (!s) return { id: "미적용", verified: false, year, term, plans: [], date: "" };
    const report = requireVerified(s.draft);
    const byCourse = {};
    const plans = report.active.map((p) => {
      const { year, term, grade, subject, category, method, system, rank, fixed, ruleVersion, rule } = p;
      const { digits, unit, equal, score, totalDigits, threshold, small } = rule;
      const evidence = {};
      for (const [slot, entry] of Object.entries(p.evidence)) {
        const { seal, ...publicEvidence } = entry;
        evidence[slot] = { ...publicEvidence, publicationId: s.id };
      }
      byCourse[planKey(p)] = { publicationId: s.id, ruleVersion, standardId: p.standardId, evidence };
      return {
        year,
        term,
        grade,
        subject,
        category,
        method,
        system,
        rank,
        fixed,
        ruleVersion,
        standardId: p.standardId,
        standardRevision: p.standardRevision,
        rule: { digits, unit, equal, score, totalDigits, threshold, small },
        items: p.items.map(({ id, type, name, max, weight, base }) => ({
          id,
          type,
          name,
          max,
          weight,
          base,
        })),
      };
    });
    return {
      id: s.id,
      date: s.date,
      applied: s.applied,
      year: s.draft.year,
      term: s.draft.term,
      plans,
      verified: true,
      schoolSettings: { byCourse },
    };
  }
  function verifyDraftForRecovery(draft) {
    const v = readDraft(draft);
    if (v.errors.length) throw Error(v.errors[0]);
    if (v.plans.length === 0 || !v.current) throw Error("복구할 학기의 과목이 없습니다.");
    v.plans.forEach((p, i) => {
      const r = draft.tables.개설과목[i];
      if (
        p.badEvidence.length ||
        p.structural.length ||
        !p.standardId ||
        !p.ruleVersion ||
        ((r[17] || r[18]) && !p.schoolDate)
      )
        throw Error("학교 평가계획의 필수값, 영역 비율, 기준 연결과 확인일을 확인하세요.");
      const ref = p.official;
      if (!applicableStandard(ref, [p.year, p.grade, p.year - p.grade + 1, p.curriculum], p.year, p.term))
        throw Error("공식 과목 기준의 적용 범위가 다릅니다.");
    });
    for (const r of draft.tables.과목기준DB)
      if (referenceIssues(r).length || ((r[14] || r[15]) && !officialConfirmed(r)))
        throw Error("공식 과목기준의 필수값이나 확인 기록을 확인하세요.");
  }
  function backupPayload(state) {
    const data = {
      schema: SCHEMA,
      draft: normalizeDraft(state.draft),
      validation: state.validation || null,
      activatedAt: state.activatedAt || state.versions[0]?.applied || "",
      versions: state.versions,
    };
    return { ...data, digest: dbDigest(data) };
  }
  function validateBackup(raw) {
    if (
      !exactFields(raw, ["schema", "draft", "versions", "validation", "activatedAt", "digest"]) ||
      raw.schema !== SCHEMA
    )
      throw Error("지원하는 공통 DB 백업 v3만 열 수 있습니다.");
    const { digest, ...rest } = raw;
    if (dbDigest(rest) !== digest) throw Error("백업 검사값이 일치하지 않습니다.");
    const draft = normalizeDraft(raw.draft),
      versions = checkHistory(raw.versions);
    verifyDraftForRecovery(draft);
    if (
      versions.length
        ? !validStamp(raw.activatedAt) || raw.activatedAt < versions[0].applied
        : raw.activatedAt !== ""
    )
      throw Error("백업의 교사용 적용 시각이 올바르지 않습니다.");
    const v = raw.validation;
    if (v !== null) {
      if (!exactFields(v, ["date", "digest"]) || !localDate(v.date) || v.digest !== dbDigest(draft))
        throw Error("통합 검증일과 편집본의 연결을 확인하세요.");
      requireVerified(draft);
    }
    return { draft, versions, validation: v };
  }
  // 복구할 백업에 들어 있지 않은 기존 과목과 그 종속 행을 함께 보존한다.
  function mergePreserved(old, incoming) {
    const d = copy(incoming),
      t = d.tables,
      prev = old.tables;
    const keys = new Set(t.개설과목.map((r) => r[0])),
      retained = prev.개설과목.filter((r) => !keys.has(r[0]));
    const keep = new Set(retained.map((r) => r[0]));
    for (const name of ["개설과목", "평가영역", "산출규칙"])
      t[name].push(...prev[name].filter((r) => keep.has(r[0])));
    for (const r of prev.학년별교육과정) {
      const a = t.학년별교육과정.find((q) => q[0] === r[0] && q[1] === r[1]);
      if (!a) t.학년별교육과정.push(r);
      else if (a[3] !== r[3] && retained.some((q) => q[1] === r[0] && q[3] === r[1]))
        throw Error("기존 학기 교육과정과 충돌합니다.");
    }
    for (const r of prev.과목기준DB) {
      const a = t.과목기준DB.find((q) => q[0] === r[0]);
      if (!a) t.과목기준DB.push(r);
      else if (officialHash(a) !== officialHash(r) && retained.some((q) => q[16] === r[0]))
        throw Error("기존 학기에서 사용 중인 과목기준ID와 충돌합니다.");
    }
    const state = readDraft(d);
    if (state.errors.length) throw Error(state.errors[0]);
    return d;
  }
  function recoveryPreview(state, raw) {
    const incoming = validateBackup(raw),
      draft = mergePreserved(state.draft, incoming.draft);
    let versions = state.versions;
    if (incoming.versions.length) {
      const [now, ...older] = incoming.versions,
        seen = new Set([now.id]);
      versions = [now];
      for (const s of [...state.versions.slice(0, 1), ...older, ...state.versions.slice(1)]) {
        if (seen.has(s.id)) {
          if (versions.find((x) => x.id === s.id)?.digest !== s.digest)
            throw Error("서로 다른 적용본이 동일한 ID를 사용합니다.");
          continue;
        }
        if (versions.length < 6) {
          seen.add(s.id);
          versions.push(s);
        }
      }
    }
    const validation = incoming.validation?.digest === dbDigest(draft) ? incoming.validation : null;
    return { draft, versions, validation };
  }
  // 학교 계획 확인에 사용하는 자료는 관리자 편집본에만 남는다.
  // v3의 원본 위치에 파일명과 추출 당시의 비교값을 보관한다. 기존 행은 그대로 읽을 수 있다.
  const sourceMark = "\n[원본 대조] ";
  const originalPrefix = "원본 대조 완료 · ";
  function sourceInfo(location) {
    const value = String(location || ""),
      parts = value.split(sourceMark);
    if (parts.length === 2)
      try {
        const [file, hash] = JSON.parse(parts[1]);
        if (
          typeof file === "string" &&
          file.length <= 255 &&
          /\.hwpx?$/i.test(file) &&
          /^[a-f0-9]{64}$/.test(hash)
        )
          return { place: parts[0], file, hash };
      } catch {}
    return { place: parts[0], file: "", hash: "" };
  }
  function rawPlanHash(row, areas, filename) {
    return dbDigest([filename, row.slice(0, 10), sourceInfo(row[10]).place, row[11], row[12], areas]);
  }
  function indexSchoolTables(d) {
    const t = d.tables;
    const areas = new Map();
    t.평가영역.forEach((r, i) => {
      if (!areas.has(r[0])) areas.set(r[0], []);
      areas.get(r[0]).push(i);
    });
    return {
      areas,
      rules: new Map(t.산출규칙.map((r, i) => [r[0], i])),
      refs: new Map(t.과목기준DB.map((r, i) => [r[0], i])),
    };
  }
  function sourceStatus(row, areas) {
    const source = sourceInfo(row[10]);
    const matched = !!(
      source.file &&
      source.place &&
      row[11] &&
      source.hash === rawPlanHash(row, areas, source.file)
    );
    return { ...source, matched, changed: !matched && !!(source.hash || row[10].includes(sourceMark)) };
  }
  // 저장된 과목 키, 학기, 행과 산출 기초 자료가 모두 일치하는 경우에만 원본 정보를 보강한다.
  function attachSchoolSource(d, imported, file) {
    const name = String(file)
      .split(/[\\/]/)
      .pop()
      .replace(/[\u0000-\u001f]/g, " ")
      .trim();
    if (!/\.hwpx?$/i.test(name) || name.length > 255) throw Error("교육계획서 파일명을 확인하세요.");
    const src = normalizeDraft(tablesFromPlans(imported, d.year, d.term)),
      left = indexSchoolTables(d),
      right = indexSchoolTables(src);
    const byKey = new Map(src.tables.개설과목.map((r) => [r[0], r]));
    if (byKey.size !== imported.length)
      throw Error("교육계획서에 중복된 과목이 있습니다. 원본을 확인하세요.");
    const log = { linked: 0, skipped: 0, unmatched: [] };
    for (const row of d.tables.개설과목) {
      const fresh = byKey.get(row[0]);
      if (!fresh) continue;
      const items = (left.areas.get(row[0]) || []).map((i) => d.tables.평가영역[i]);
      const newItems = (right.areas.get(row[0]) || []).map((i) => src.tables.평가영역[i]);
      const hash = rawPlanHash(fresh, newItems, name);
      if (rawPlanHash(row, items, name) !== hash) {
        log.unmatched.push(row[0]);
        continue;
      }
      if (row[17] || row[18] || sourceInfo(row[10]).hash === hash) {
        log.skipped++;
        continue;
      }
      row[10] = fresh[10] + sourceMark + JSON.stringify([name, hash]);
      log.linked++;
    }
    return log;
  }
  function schoolScope(d, raw) {
    const scope = raw || { type: "term", year: d.year, term: d.term };
    if (!["term", "grade", "picked", "all"].includes(scope.type))
      throw Error("학교 계획 확인 범위를 선택하세요.");
    if (scope.type === "all") return { type: "all" };
    if (scope.type === "picked") {
      if (
        !Array.isArray(scope.keys) ||
        !scope.keys.length ||
        scope.keys.length > 10000 ||
        scope.keys.some((k) => typeof k !== "string") ||
        new Set(scope.keys).size !== scope.keys.length
      )
        throw Error("확인할 배포 과목을 중복 없이 선택하세요.");
      return { type: "picked", keys: scope.keys.slice().sort() };
    }
    const { year, term, grade } = scope;
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(term) ||
      !validPeriod(year, term) ||
      (scope.type === "grade" && ![1, 2, 3].includes(grade))
    )
      throw Error("확인할 학년도와 학기, 학년을 확인하세요.");
    return scope.type === "grade" ? { type: "grade", year, term, grade } : { type: "term", year, term };
  }
  function scopeIndexes(d, scope) {
    const keys = new Set(scope.keys || []);
    return d.tables.개설과목.flatMap(([key, y, t, g, ...rest], i) => {
      const inside =
        scope.type === "all" ||
        (scope.type === "picked"
          ? keys.has(key)
          : +y === scope.year && +t === scope.term && (scope.type !== "grade" || +g === scope.grade));
      return inside && rest[11] === "적용" ? [i] : [];
    });
  }
  function scopeName(scope) {
    if (scope.type === "all") return "전체 배포 대상";
    if (scope.type === "picked") return "선택 과목";
    return (
      scope.year +
      "학년도 " +
      scope.term +
      "학기" +
      (scope.type === "grade" ? " " + scope.grade + "학년" : "")
    );
  }
  function schoolPlanIssues(d, p, i, index, integrated = false) {
    const t = d.tables,
      row = t.개설과목[i],
      key = row[0],
      ri = index.rules.get(key),
      rule = t.산출규칙[ri];
    const itemIndexes = index.areas.get(key) || [],
      areas = itemIndexes.map((j) => t.평가영역[j]);
    const source = sourceStatus(row, areas),
      ref = t.과목기준DB[index.refs.get(row[16])];
    const issues = [],
      db = (j) => "db.개설과목." + i + "." + j,
      area = (a, j) => "db.평가영역." + itemIndexes[a] + "." + j,
      ruleField = (j) => "db.산출규칙." + ri + "." + j;
    const add = (field, value, why, fix, path, related = []) => {
      const v = value == null || String(value).trim() === "" ? "미입력" : String(value);
      issues.push({ field, value: v, why, fix, path, related });
    };
    const structural = (field, value, why, fix, col) => add(field, value, why, fix, db(col));
    if (!clean(p.subject))
      structural("과목명", row[4], "과목명이 비어 있습니다.", "교육계획서의 과목명을 입력하세요.", 4);
    if (!p.category)
      structural(
        "교과분류",
        row[5],
        "분류가 비어 있거나 앞 행에 병합됐습니다.",
        "원본의 교과분류를 확인해 입력하세요.",
        5,
      );
    if (!Object.keys(SYSTEMS).includes(p.system))
      structural(
        "성취도",
        p.system,
        "지원하는 성취도 체계가 아닙니다.",
        "적용할 성취도 체계를 선택하세요.",
        7,
      );
    if (!["추정", "고정"].includes(p.method))
      structural(
        "분할 방식",
        p.method,
        "분할 방식이 올바르지 않습니다.",
        "추정 또는 고정을 선택하세요.",
        6,
      );
    if (!Object.keys(RANKS).includes(p.rank) || (isPass(p) && p.rank !== "0"))
      structural(
        "석차",
        p.rank,
        isPass(p) ? "이수형은 석차등급을 산출하지 않습니다." : "석차 유형이 올바르지 않습니다.",
        isPass(p) ? "미산출을 선택하세요." : "5등급, 9등급, 미산출 중 선택하세요.",
        8,
      );
    if (!isPass(p) && p.method === "고정" && Object.keys(SYSTEMS).includes(p.system)) {
      const labels = edges(p);
      if (p.fixed.length !== labels.length)
        structural(
          "고정 경계",
          row[9],
          "경계가 " + p.fixed.length + "개입니다.",
          labels.join(", ") + " 순서로 " + labels.length + "개를 쉼표로 구분해 입력하세요.",
          9,
        );
      for (const msg of cutIssues(p, [{ id: "fixed", name: "고정 경계", max: 100, base: 0 }], {
        fixed: p.fixed,
      }))
        structural(
          "고정 경계",
          row[9],
          msg,
          "각 경계를 0~100점 범위에서 " +
            (p.rule.equal ? "내림차순으로" : "앞 값보다 낮게") +
            " 입력하세요.",
          9,
        );
    }
    const weight = sum(p.items.map((e) => e.weight || 0));
    const targets = areas.map((_, a) => area(a, 5));
    if (!isPass(p) && !areas.length)
      add(
        "평가 영역",
        "0개",
        "평가 영역이 없습니다.",
        "영역을 추가한 뒤 반영비율의 합을 100%로 맞추세요.",
        "additem",
      );
    else if (!isPass(p) && Math.abs(weight - 100) > 1e-7) {
      const diff = round(Math.abs(100 - weight), 8);
      add(
        "반영비율 합계",
        round(weight, 8) + "%",
        "100%보다 " + diff + "%p " + (weight > 100 ? "높습니다." : "낮습니다."),
        "원본의 지필·수행 비율을 대조하고 합계를 100%로 맞추세요.",
        targets[0],
        targets.slice(1),
      );
    }
    if (areas.length > 128)
      add(
        "평가 영역",
        areas.length + "개",
        "허용된 영역 수를 초과했습니다.",
        "중복 영역을 정리해 128개 이하로 줄이세요.",
        area(128, 3),
      );
    let exams = 0;
    const names = new Map(),
      ids = new Map();
    areas.forEach((r, a) => {
      const e = p.items[a],
        label = e.name || "평가 " + (a + 1);
      const problem = (j, why, fix, other = []) =>
        add(label + " · " + HEAD.평가영역[j], r[j], why, fix, area(a, j), other);
      if (!clean(e.name)) problem(3, "영역명이 없습니다.", "원본의 평가 영역명을 입력하세요.");
      else if (names.has(clean(e.name)))
        problem(3, "같은 평가명이 두 번 이상 있습니다.", "서로 다른 영역명을 입력하세요.", [
          area(names.get(clean(e.name)), 3),
        ]);
      names.set(clean(e.name), a);
      if (
        !/^[a-zA-Z]\w{0,39}$/.test(e.id) ||
        ["sum", "fixed", "constructor", "prototype", "toString"].includes(e.id)
      )
        problem(
          1,
          "영역 ID 형식 또는 예약어 오류입니다.",
          "영문자로 시작하는 영문, 숫자, 밑줄 조합으로 40자 이내로 입력하세요.",
        );
      else if (ids.has(e.id))
        problem(1, "동일 과목의 영역 ID가 중복됩니다.", "영역마다 고유한 ID를 지정하세요.", [
          area(ids.get(e.id), 1),
        ]);
      ids.set(e.id, a);
      if (!["지필", "수행"].includes(e.type))
        problem(2, "등록되지 않은 평가 구분입니다.", "지필 또는 수행을 선택하세요.");
      if (e.type === "지필" && ++exams > 2)
        problem(2, "정기시험이 2개를 초과합니다.", "평가 구분과 중복된 정기시험을 확인하세요.");
      if (!(e.max > 0 && e.max <= 100000))
        problem(4, "만점이 허용 범위를 벗어났습니다.", "0점 초과 100000점 이하의 만점을 입력하세요.");
      if (!(e.weight > 0 && e.weight <= 100))
        problem(
          5,
          "반영비율은 양수여야 하며 100%를 넘을 수 없습니다.",
          "0보다 크고 100 이하인 비율을 숫자로 입력하세요.",
        );
      if (r[6] !== "" && (e.base == null || e.base < 0 || e.base > e.max))
        problem(
          6,
          "기본점수 형식 또는 범위가 잘못됐습니다.",
          "0점부터 해당 영역 만점까지 입력하세요. 학교에서 정하지 않았으면 비워 두세요.",
        );
    });
    if (rule) {
      const ruleIssue = (j, why, fix) => add(HEAD.산출규칙[j], rule[j], why, fix, ruleField(j));
      for (const [j, opts] of [
        [1, ["0", "1", "2"]],
        [2, ["0.1", "1"]],
        [3, ["예", "아니오"]],
        [4, ["raw", "total"]],
        [5, ["0", "1", "2", "3", "4"]],
        [7, ["확인", "산출", "미산출"]],
        [8, ["예", "아니오"]],
        [9, ["예", "아니오"]],
      ])
        if (
          !opts.includes(rule[j]) &&
          (![1, 2, 5].includes(j) || !opts.map(Number).includes(num(rule[j])))
        )
          ruleIssue(
            j,
            "산출규칙에서 허용하지 않는 값입니다.",
            "설정에서 " + opts.join(", ") + " 중 선택하세요.",
          );
      if (!Number.isInteger(p.rule.threshold) || p.rule.threshold < 0)
        ruleIssue(6, "소인수 기준 인원이 올바르지 않습니다.", "0 이상의 정수로 입력하세요.");
      if ((p.rule.verified || p.rule.weighted) && !clean(rule[10]))
        ruleIssue(
          10,
          "이전 검증 표시의 근거가 없습니다.",
          "기존 근거를 기록하거나 예전 표시를 해제하고 검증 근거를 별도로 등록하세요.",
        );
      if (!rule[11]) ruleIssue(11, "규칙 버전이 없습니다.", "적용할 산출규칙 버전을 입력하세요.");
    }
    const mismatch = [];
    if (row[16] && !ref)
      add(
        "과목기준ID",
        row[16],
        "등록된 공식 과목기준을 찾을 수 없습니다.",
        "이 과목에 맞는 공식 기준을 다시 연결하세요.",
        db(16),
      );
    if (ref) {
      const course = [row[1], row[3], String(p.year - p.grade + 1), p.curriculum];
      if (!applicableStandard(ref, course, p.year, p.term))
        add(
          "공식 기준 적용 범위",
          row[16] + " · " + p.curriculum,
          "교육과정 또는 적용 학기가 맞지 않습니다.",
          "이 학년과 학기에 유효한 과목기준ID를 연결하세요.",
          db(16),
        );
      for (const [c, k] of [
        [4, 2],
        [5, 5],
        [7, 6],
        [8, 7],
      ]) {
        if ((c === 4 && !ref[2]) || (c === 4 ? clean(row[c]) === clean(ref[k]) : row[c] === ref[k]))
          continue;
        mismatch.push(c);
        if (
          p.decision === "직접 수정" &&
          clean(p.reason) &&
          ref[13] &&
          !p.reason.startsWith(originalPrefix)
        )
          continue;
        add(
          HEAD.개설과목[c],
          row[c],
          "공식 기준 ‘" + (ref[k] || "미입력") + "’과 다릅니다.",
          "공식 기준과 대조해 수정하세요. 예외는 공식 예외 근거와 ‘직접 수정’ 사유가 모두 필요합니다.",
          db(c),
          [db(16)],
        );
      }
    }
    const manual = !!p.warning || source.changed || mismatch.length > 0;
    const canFill =
      source.matched && !manual && ["미확인", "원본 확인"].includes(p.decision) && !clean(p.reason);
    const generated = p.reason.startsWith(originalPrefix);
    const changed = p.decision === "직접 수정" || p.decision === "공식 기준 적용";
    if (!canFill) {
      if (!decisions.slice(1).includes(p.decision) || (manual && !changed))
        add(
          "관리자 조치",
          p.decision,
          manual
            ? p.warning || (source.changed ? "원본 추출값과 다릅니다." : "공식 기준과 차이가 있습니다.")
            : "확인 조치를 선택하지 않았습니다.",
          manual
            ? "원본과 대조 후 ‘직접 수정’ 또는 ‘공식 기준 적용’을 선택하고 수정 근거를 기록하세요."
            : "실제 조치를 선택하세요. 이전 문서에서 추출한 계획은 ‘기존 원본 대조’도 가능합니다.",
          db(13),
        );
      if (!clean(p.reason) || (generated && (changed || manual)))
        add(
          "확인 근거",
          p.reason,
          generated
            ? "이전 원본 대조 기록을 수정 근거로 쓸 수 없습니다."
            : "확인한 문서나 수정 사유가 비어 있습니다.",
          manual || changed
            ? "변경한 값과 근거 문서, 수정 사유를 입력하세요."
            : "대조 문서와 위치를 입력하거나 기존 교육계획서 원본을 대조하세요.",
          db(14),
        );
    }
    if (p.decision === "공식 기준 적용" && !p.officialDate)
      add(
        "과목기준ID",
        row[16],
        "확인된 공식 기준이 필요합니다.",
        "공식 자료를 확인한 다음 해당 기준을 연결하세요.",
        db(16),
      );
    if (p.structural.length && !issues.length)
      for (const msg of p.structural)
        add("평가계획", p.subject, msg, "과목 편집에서 해당 항목을 대조하세요.", db(4));
    if (integrated) {
      if (!p.schoolDate && !issues.length)
        add(
          "학교 계획 확인",
          p.decision,
          "학교 계획 확인이 끝나지 않았습니다.",
          "원본 대조 후 이 과목의 학교 계획을 확인하세요.",
          "schoolone",
        );
      if (!ref && !row[16])
        add(
          "과목기준ID",
          "",
          "공식 기준 연결 전입니다.",
          "공식 자료를 별도로 확인하고 과목기준ID를 연결하세요.",
          db(16),
        );
      if (ref && !p.officialDate)
        add(
          "공식 자료 확인",
          row[16],
          requiresReview(ref)
            ? "체육 석차 표기 재대조가 필요합니다."
            : "공식 자료의 확인 기록이 없습니다.",
          requiresReview(ref)
            ? "공식 기준 관리에서 실제 확인 문서와 조항을 출처에 기록하세요."
            : "원문을 대조한 뒤 위의 ‘공식 자료 일괄 확인’을 누르세요.",
          db(16),
        );
      if (p.badEvidence.length)
        add(
          "산출규칙 근거",
          p.badEvidence.join(", "),
          "저장한 조건과 확인 근거가 다릅니다.",
          "편집본을 저장한 후 규칙별 근거를 다시 확인하세요.",
          ruleField(11),
        );
    }
    return { issues, source, canFill: canFill && !issues.length };
  }
  function schoolInspection(d, scopeInput, rev, integrated = false) {
    const state = readDraft(d),
      scope = schoolScope(d, integrated ? { type: "all" } : scopeInput);
    const indexes = scopeIndexes(d, scope),
      t = d.tables,
      index = indexSchoolTables(d);
    const global = [...new Set(state.errors)],
      terms = {},
      targets = [];
    if (scope.type === "picked" && indexes.length !== scope.keys.length)
      global.push("선택한 과목 키 또는 배포 여부가 바뀌었습니다. 목록을 다시 확인하세요.");
    if (integrated && !state.current) global.push("적용 학년도와 학기에 배포할 과목이 없습니다.");
    if (integrated && state.plans.some((p) => !p.publish && p.badEvidence.length))
      global.push("배포 제외 과목의 산출규칙 근거가 손상됐습니다. 편집본을 저장하고 확인하세요.");
    for (const i of indexes) {
      const p = state.plans[i],
        row = t.개설과목[i],
        term = row[1] + "학년도 " + row[2] + "학기";
      terms[term] = (terms[term] || 0) + 1;
      const { issues, canFill, source } = schoolPlanIssues(d, p, i, index, integrated);
      const status = issues.length ? "fix" : p.schoolDate ? "done" : "ready";
      targets.push({
        i,
        key: row[0],
        year: row[1],
        term: row[2],
        grade: row[3],
        subject: p.subject,
        status,
        issues,
        sourceFile: source.file,
        location: source.place,
        auto: status === "ready" && canFill,
        decision: p.decision,
        date: p.schoolDate,
      });
    }
    const count = (s) => targets.filter((x) => x.status === s).length;
    const totals = {
      total: targets.length,
      ready: count("ready"),
      fix: count("fix"),
      done: count("done"),
      issues: sum(targets.map((x) => x.issues.length)),
    };
    const token = dbDigest([rev, scope, integrated, targets.map((x) => [x.key, x.status, x.auto])]);
    return { scope, title: scopeName(scope), integrated, terms, targets, totals, global, token, rev };
  }
  function applySchoolCheck(d, rev, request, date) {
    const review = schoolInspection(d, request.scope, rev),
      selected = request.keys;
    const rejected = (message) => ({ error: message, review });
    if (review.global.length) return rejected("공통 DB의 연결 오류를 먼저 해결하세요.");
    if (!review.totals.total) return rejected("지정한 범위에 배포 선택 과목이 없습니다.");
    if (!review.totals.ready)
      return rejected(
        review.totals.fix
          ? "수정이 필요한 " + review.totals.fix + "개 과목을 확인하세요."
          : "선택한 과목은 이미 확인했습니다.",
      );
    if (request.confirmed !== true || !request.scope || request.token !== review.token)
      return rejected("현재 범위의 점검 결과를 보고 확인할 과목을 명시적으로 선택하세요.");
    if (
      !Array.isArray(selected) ||
      !selected.length ||
      selected.length > review.totals.ready ||
      new Set(selected).size !== selected.length
    )
      return rejected("확인 가능한 과목을 한 번씩 선택하세요.");
    const allow = new Map(review.targets.filter((v) => v.status === "ready").map((v) => [v.key, v]));
    const items = selected.map((key) => allow.get(key));
    if (items.some((v) => !v))
      return rejected("선택 목록에 범위 밖이거나 수정이 필요한 과목이 있습니다. 다시 점검하세요.");
    if (items.some((v) => v.auto) && request.sourceConfirmed !== true)
      return rejected("선택한 과목을 실제 원본과 대조한 뒤 원본 확인란을 선택하세요.");
    for (const entry of items) {
      if (!entry.auto) continue;
      const row = d.tables.개설과목[entry.i];
      row[13] = "원본 확인";
      row[14] = originalPrefix + [entry.sourceFile, entry.location, date + " (한국 시간)"].join(" · ");
    }
    // 조치와 근거를 채운 다음 확인 지문을 계산한다. 다른 과목의 확인일은 갱신하지 않는다.
    const updated = readDraft(d),
      index = indexSchoolTables(d);
    for (const entry of items) {
      const row = d.tables.개설과목[entry.i],
        plan = updated.plans[entry.i];
      if (
        planKey(plan) !== entry.key ||
        plan.structural.length ||
        schoolPlanIssues(d, plan, entry.i, index).issues.length
      )
        return rejected("선택한 과목의 확인 조건이 변경되었습니다. 다시 점검하세요.");
      row[17] = date;
      row[18] = plan.fingerprint;
    }
    return {
      count: items.length,
      auto: items.filter((v) => v.auto).length,
      remaining: review.totals.fix,
      scope: review.scope,
    };
  }
  // 과목기준ID가 같은 개설과목은 하나의 공식 확인 이력을 공유한다.
  // 서버는 저장된 편집본에서 대상과 검증 결과를 다시 계산한다. 확인일은 요청에서 받지 않는다.
  function officialBatchReview(d, rawScope, rev) {
    const t = d.tables,
      db = t.과목기준DB,
      catalog = rawScope?.type === "catalog";
    const scope = catalog ? { type: "catalog" } : schoolScope(d, rawScope);
    const state = readDraft(d),
      global = [...new Set(state.errors)];
    const indexes = scopeIndexes(d, catalog ? { type: "all" } : scope),
      keys = new Set(indexes);
    if (scope.type === "picked" && scope.keys.length !== indexes.length)
      global.push("선택한 과목의 배포 여부나 연결값이 달라졌습니다. 목록을 다시 확인하세요.");
    const lookup = new Map(db.map((row, i) => [row[0], i])),
      counts = new Map(),
      grouped = new Map(),
      missing = [],
      terms = {};
    for (const row of t.개설과목) if (row[16]) counts.set(row[16], (counts.get(row[16]) || 0) + 1);
    if (catalog) db.forEach((r, i) => grouped.set(i, []));
    for (const k of indexes) {
      const p = state.plans[k],
        i = lookup.get(p.standardId),
        period = p.year + "학년도 " + p.term + "학기";
      terms[period] = (terms[period] || 0) + 1;
      if (i === undefined) {
        missing.push({
          k,
          id: p.standardId,
          why: p.standardId ? "등록되지 않은 과목기준ID입니다." : "과목기준ID가 연결되지 않았습니다.",
        });
        continue;
      }
      if (!grouped.has(i)) grouped.set(i, []);
      grouped.get(i).push(k);
    }
    const entries = [];
    for (const [i, linked] of grouped) {
      const r = db[i],
        id = r[0],
        issues = [];
      const done = officialConfirmed(r);
      if (!done) {
        if (requiresReview(r))
          issues.push("공식 자료의 표기가 다릅니다. 원문을 재대조하고 출처에 문서와 조항을 기록하세요.");
        issues.push(...referenceIssues(r));
        for (const k of linked) {
          const p = state.plans[k],
            label = p.year + "년 " + p.term + "학기 " + p.grade + "학년 " + p.subject;
          const school = [String(p.year), String(p.grade), String(p.year - p.grade + 1), p.curriculum];
          if (!applicableStandard(r, school, p.year, p.term))
            issues.push(label + "의 교육과정 또는 적용 기간이 맞지 않습니다.");
          const differences = [];
          if (r[2] && clean(r[2]) !== clean(p.subject)) differences.push("과목명");
          if (r[5] !== p.category) differences.push("유형");
          if (r[6] !== p.system) differences.push("성취도");
          if (r[7] !== p.rank) differences.push("석차");
          if (
            differences.length &&
            !(
              p.decision === "직접 수정" &&
              clean(p.reason) &&
              !p.reason.startsWith(originalPrefix) &&
              r[13]
            )
          )
            issues.push(
              label + "의 " + differences.join(", ") + " 불일치. 공식 기준과 연결값을 개별 대조하세요.",
            );
        }
      }
      entries.push({
        i,
        id,
        linked,
        also: Math.max(0, (counts.get(id) || 0) - linked.length),
        status: done ? "done" : issues.length ? "hold" : "ready",
        issues: [...new Set(issues)],
      });
    }
    const byStatus = (status) => entries.filter((e) => e.status === status).length;
    const totals = {
      courses: keys.size,
      refs: entries.length,
      ready: byStatus("ready"),
      hold: byStatus("hold"),
      done: byStatus("done"),
      missing: missing.length,
    };
    const token = dbDigest(["official-batch-v1", rev, scope, entries.map((e) => [e.id, e.status])]);
    return {
      rev,
      scope,
      title: catalog ? "과목기준DB 전체" : scopeName(scope),
      terms,
      global,
      entries,
      missing,
      totals,
      token,
    };
  }
  function applyOfficialBatch(d, rev, request, date) {
    if (!request.scope || request.confirmed !== true || !localDate(date))
      return { error: "공식 원문과 적용 범위를 확인한 뒤 진행하세요." };
    const review = officialBatchReview(d, request.scope, rev),
      ids = request.ids;
    const reject = (error) => ({ error, officialReview: review });
    if (review.global.length) return reject("공통 DB의 연결 오류를 먼저 해결하세요.");
    if (!review.totals.ready) return reject("새로 확인할 수 있는 공식 기준이 없습니다.");
    if (request.token !== review.token) return reject("공식 자료 목록을 다시 점검해 주세요.");
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > review.totals.ready ||
      new Set(ids).size !== ids.length
    )
      return reject("확인할 공식 기준을 중복 없이 선택하세요.");
    const allowed = new Map(review.entries.filter((e) => e.status === "ready").map((e) => [e.id, e]));
    const selected = ids.map((id) => allowed.get(id));
    if (selected.some((e) => !e))
      return reject(
        "범위 밖이거나 이미 확인한 기준 또는 재대조 항목이 포함되어 있습니다. 다시 점검하세요.",
      );
    for (const entry of selected) {
      const r = d.tables.과목기준DB[entry.i];
      r[14] = date;
      r[15] = officialHash(r);
    }
    return {
      count: selected.length,
      courses: sum(selected.map((e) => e.linked.length)),
      also: sum(selected.map((e) => e.also)),
      date,
    };
  }
  // 바인딩된 학교 관리자 시트에서 설치한다. 공개 웹앱 호출은 항상 계정·도메인을 검사한다.
  const PARAMS = "기본설정";
  const ARCHIVES = ["적용본_A", "적용본_B"];
  const META = [
    "현재 학년도",
    "현재 학기",
    "프로그램 버전",
    "평가기준 확인일",
    "현재 적용본",
    "읽기 위치",
    "최근 교사용 적용 시각",
    "편집본 통합 검증일",
    "검증된 편집본 지문",
    "이력 지문",
    "저장 번호",
  ];
  const listRules = {
    개설과목: {
      7: ["고정", "추정"],
      8: Object.keys(SYSTEMS),
      9: Object.keys(RANKS),
      14: decisions,
      16: ["적용", "제외"],
    },
    평가영역: { 3: ["지필", "수행"] },
    산출규칙: {
      4: ["예", "아니오"],
      5: ["raw", "total"],
      8: ["확인", "산출", "미산출"],
      9: ["예", "아니오"],
      10: ["예", "아니오"],
    },
    과목기준DB: { 7: Object.keys(SYSTEMS), 8: Object.keys(RANKS), 10: ["1", "2"], 12: ["1", "2"] },
  };
  function onOpen() {
    const menu = SpreadsheetApp.getUi().createMenu("시스템 관리");
    menu.addItem("최초 설치 · 연결 확인", "setup_").addSeparator();
    menu
      .addItem("교육계획서 등록", "openImports_")
      .addItem("과목 편집", "openSubjects_")
      .addItem("공식 과목기준", "openReferences_")
      .addItem("학기 변경 · 이전 학기 복사", "openTerms_")
      .addItem("평가기준 검증", "openReview_")
      .addItem("공통 설정 반영", "openReview_")
      .addItem("이전 적용본 · 백업·복구", "openHistory_");
    menu.addToUi();
  }
  function properties_() {
    return PropertiesService.getScriptProperties();
  }
  function requireAccount_(admin) {
    const email = (Session.getActiveUser().getEmail() || "").trim().toLowerCase();
    const account = (Session.getEffectiveUser().getEmail() || "").trim().toLowerCase();
    const props = properties_();
    const domain = props.getProperty("SCHOOL_DOMAIN");
    if (!/^[^@\s]+@[^@\s]+$/.test(email) || !domain || email.split("@")[1] !== domain)
      throw Error("등록된 학교 계정으로 접속하세요.");
    if (admin) {
      const sheet = SpreadsheetApp.getActiveSpreadsheet();
      if (!sheet || sheet.getId() !== props.getProperty("GRADE_SHEET") || email !== account)
        throw Error("관리자 시트에서 실행하세요.");
      if (!hasEdit_(sheet, email)) throw Error("공통 시트 편집 권한을 확인하세요.");
      return sheet;
    }
    return SpreadsheetApp.openById(props.getProperty("GRADE_SHEET"));
  }
  function hasEdit_(sheet, email) {
    const owner = sheet.getOwner()?.getEmail()?.toLowerCase();
    return email === owner || sheet.getEditors().some((user) => user.getEmail().toLowerCase() === email);
  }
  function withLock_(fn) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      return fn();
    } finally {
      lock.releaseLock();
    }
  }
  function protect_(range, label, strict = false) {
    const permission = range.protect().setDescription(label);
    if (!strict) {
      permission.setWarningOnly(true);
      return;
    }
    permission.addEditor(Session.getEffectiveUser());
    const others = permission
      .getEditors()
      .filter((e) => e.getEmail() !== Session.getEffectiveUser().getEmail());
    if (others.length) permission.removeEditors(others);
    if (permission.canDomainEdit()) permission.setDomainEdit(false);
  }
  function setup_() {
    const book = SpreadsheetApp.getActiveSpreadsheet(),
      ui = SpreadsheetApp.getUi(),
      props = properties_();
    const email = Session.getEffectiveUser().getEmail().toLowerCase();
    const domain = email.split("@")[1];
    if (
      !book ||
      !email ||
      Session.getActiveUser().getEmail().toLowerCase() !== email ||
      !hasEdit_(book, email)
    )
      throw Error("관리자 시트의 편집 권한을 확인하세요.");
    if (typeof Sheets === "undefined")
      throw Error("Apps Script의 서비스에서 Google Sheets API v4를 추가하세요.");
    if (!domain || ["gmail.com", "googlemail.com"].includes(domain))
      throw Error("학교 Workspace 계정이 필요합니다.");
    if (props.getProperty("GRADE_SHEET")) {
      requireAccount_(true);
      ui.alert("이 시트에 연결되어 있습니다. 시스템 관리 메뉴에서 평가기준 검증을 여세요.");
      return;
    }
    const names = [PARAMS, ...Object.keys(HEAD), ...ARCHIVES];
    if (names.some((n) => book.getSheetByName(n)))
      throw Error("같은 이름의 탭이 있습니다. 빈 전용 스프레드시트에서 설치하세요.");
    if (
      ui.alert(
        "초기 설치",
        domain + " 도메인용 공통 설정 탭을 만듭니다. 계속할까요?",
        ui.ButtonSet.OK_CANCEL,
      ) !== ui.Button.OK
    )
      return;
    withLock_(() => {
      if (props.getProperty("GRADE_SHEET")) return;
      const created = [];
      try {
        for (const name of names) {
          const s = book.insertSheet(name);
          created.push(s);
          const namesRow = HEAD[name] || (name === PARAMS ? ["항목", "값"] : ["보관 순번", "내용 조각"]);
          const n = namesRow.length;
          s.getRange(1, 1, 1, n)
            .setValues([namesRow])
            .setBackground("#315D85")
            .setFontColor("white")
            .setFontWeight("bold");
          s.setFrozenRows(1);
          s.setColumnWidths(1, n, 148);
          s.setColumnWidth(1, 240);
          s.getRange(2, 1, s.getMaxRows() - 1, n).setNumberFormat("@");
          if (name === PARAMS) {
            const now = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy");
            s.getRange(2, 1, META.length, 2).setValues(
              META.map((k, i) => [
                k,
                [now, "2", VERSION, "", "", "A", "", "", "", dbDigest([]), Utilities.getUuid()][i],
              ]),
            );
            protect_(s.getRange("A2:A8"), "설정 명칭");
            protect_(s.getRange("B4:B12"), "시스템이 관리하는 연결값");
          } else if (ARCHIVES.includes(name)) {
            protect_(s, "이전 적용본 · 직접 수정 금지");
            s.hideSheet();
          } else {
            protect_(s.getRange(1, 1, 1, n), "열 제목");
            if (name === "산출규칙")
              protect_(s.getRange(2, 13, s.getMaxRows() - 1, 7), "산출 근거는 관리 작업창에서 확인");
            if (name !== "학년별교육과정")
              protect_(s.getRange(2, 1, s.getMaxRows() - 1, 1), "과목 참조 키");
            for (const [col, choices] of Object.entries(listRules[name] || {})) {
              const valid = SpreadsheetApp.newDataValidation()
                .requireValueInList(choices, true)
                .setAllowInvalid(false)
                .build();
              s.getRange(2, +col, s.getMaxRows() - 1, 1).setDataValidation(valid);
            }
            const invalid = {
              개설과목: '=AND($A2<>"",OR($N2="미확인",$O2="",$E2=""))',
              평가영역: '=AND($A2<>"",OR($D2="",VALUE($E2)<=0,VALUE($F2)<=0))',
              과목기준DB: '=AND($A2<>"",OR($M2="",$O2=""))',
              학년별교육과정: '=AND($A2<>"",$D2="")',
              산출규칙: '=AND($A2<>"",$L2="")',
            };
            s.setConditionalFormatRules([
              SpreadsheetApp.newConditionalFormatRule()
                .whenFormulaSatisfied(invalid[name])
                .setBackground("#fff0d7")
                .setRanges([s.getRange(2, 1, s.getMaxRows() - 1, n)])
                .build(),
            ]);
          }
        }
        SpreadsheetApp.flush();
        props.setProperties({ SCHOOL_DOMAIN: domain, GRADE_SHEET: book.getId() });
      } catch (err) {
        for (const sh of created.reverse()) book.deleteSheet(sh);
        throw err;
      }
    });
    ui.alert("설치 완료 · 시스템 관리에서 교육계획서를 등록하세요.");
  }
  function renderApp_(admin, tab = 0) {
    const content = HtmlService.createHtmlOutputFromFile("Index").getContent();
    const view = admin
      ? content
          .replace('const runtime = "school";', 'const runtime = "admin";')
          .replace("const adminStart = 0;", "const adminStart = " + tab + ";")
      : content.replace(/\/\*ADMIN_BEGIN\*\/[\s\S]*?\/\*ADMIN_END\*\//g, "");
    return HtmlService.createHtmlOutput(view)
      .setTitle("성적처리 업무 지원 시스템")
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
  }
  function openImports_() {
    openAdmin_(0);
  }
  function openSubjects_() {
    openAdmin_(1);
  }
  function openTerms_() {
    openAdmin_(2);
  }
  function openReview_() {
    openAdmin_(3);
  }
  function openHistory_() {
    openAdmin_(4);
  }
  function openReferences_() {
    openAdmin_(5);
  }
  function openAdmin_(tab) {
    requireAccount_(true);
    SpreadsheetApp.getUi().showModelessDialog(
      renderApp_(true, tab).setWidth(1180).setHeight(825),
      "시스템 관리",
    );
  }
  function doGet() {
    try {
      requireAccount_(false);
      return renderApp_(false);
    } catch (e) {
      return HtmlService.createHtmlOutput("<p>등록된 학교 계정과 관리 시트 연결을 확인하세요.</p>");
    }
  }
  function settings_(b) {
    const range = b.getSheetByName(PARAMS).getRange("B2:B12");
    if (range.getFormulas().flat().some(Boolean)) throw Error("기본설정에는 값만 입력하세요.");
    const meta = range.getDisplayValues().flat();
    if (!["A", "B"].includes(meta[5])) throw Error("적용본 연결을 확인하세요.");
    return meta;
  }
  function getDraft_(b, meta) {
    const tables = {};
    for (const [n, cols] of Object.entries(HEAD)) {
      const sheet = b.getSheetByName(n);
      if (!sheet || sheet.getLastRow() > 10001 || sheet.getLastColumn() !== cols.length)
        throw Error(n + " 시트의 행과 열을 확인하세요.");
      const range = sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), cols.length);
      if (range.getFormulas().some((row) => row.some(Boolean)))
        throw Error(n + " 시트는 수식 대신 값만 입력하세요.");
      const rows = range.getDisplayValues();
      if (JSON.stringify(rows.shift()) !== JSON.stringify(cols))
        throw Error(n + " 제목 행을 확인하세요.");
      tables[n] = rows;
    }
    return normalizeDraft({ year: meta[0], term: meta[1], tables });
  }
  function history_(b, meta, full = true) {
    const sheet = b.getSheetByName("적용본_" + meta[5]),
      n = sheet.getLastRow() - 1;
    if (n < 0 || n > 900) throw Error("적용본 저장 크기를 확인하세요.");
    let versions = [];
    if (n) {
      const cells = sheet.getRange(2, 1, n, 2);
      if (cells.getFormulas().some((row) => row.some(Boolean))) throw Error("적용본에 수식이 있습니다.");
      const rows = cells.getDisplayValues();
      if (rows.some(([i, v], j) => i !== String(j + 1) || !v.startsWith("#")))
        throw Error("적용본 순서를 확인하세요.");
      versions = JSON.parse(rows.map((r) => r[1].slice(1)).join(""));
    }
    if (
      dbDigest(versions) !== meta[9] ||
      (versions[0]?.id || "") !== meta[4] ||
      (versions[0]?.date || "") !== meta[3]
    )
      throw Error("적용본 무결성 검사를 통과하지 못했습니다.");
    return checkHistory(full ? versions : versions.slice(0, 1));
  }
  function getPublished() {
    if (arguments.length) throw Error("조회 인자를 허용하지 않습니다.");
    const b = requireAccount_(false);
    return withLock_(() => {
      const meta = settings_(b),
        versions = history_(b, meta, false);
      const cfg = publishedConfig(versions, +meta[0], +meta[1]);
      if (!versions.length) throw Error("학교 적용본이 없습니다.");
      return { ...cfg, applied: meta[6] };
    });
  }
  function revision_(meta, draft) {
    return dbDigest({ meta, draft });
  }
  function adminData_(b) {
    const meta = settings_(b),
      draft = getDraft_(b, meta),
      versions = history_(b, meta);
    const validation =
      localDate(meta[7]) && meta[8] === dbDigest(draft) ? { date: meta[7], digest: meta[8] } : null;
    return {
      draft,
      versions,
      validation,
      activatedAt: meta[6],
      rev: revision_(meta, draft),
      schema: SCHEMA,
    };
  }
  // 원시 셀은 stringValue로만 작성한다. 비어 있는 이전 행 정리까지 한 요청으로 처리한다.
  function writeBlock_(requests, s, row, col, width, values, prev = 0) {
    const height = Math.max(prev, values.length);
    if (!height) return;
    const extra = row + height - s.getMaxRows();
    if (extra > 0)
      requests.push({ appendDimension: { sheetId: s.getSheetId(), dimension: "ROWS", length: extra } });
    requests.push({
      updateCells: {
        range: {
          sheetId: s.getSheetId(),
          startRowIndex: row,
          endRowIndex: row + height,
          startColumnIndex: col,
          endColumnIndex: col + width,
        },
        rows: values.map((cells) => ({
          values: cells.map((v) => (v === "" ? {} : { userEnteredValue: { stringValue: String(v) } })),
        })),
        fields: "userEnteredValue",
      },
    });
  }
  function commitDB_(b, old, draft, versions, validation, time, liveChange) {
    const requests = [],
      meta = settings_(b),
      h = versions[0];
    for (const name of Object.keys(HEAD)) {
      const rows = draft.tables[name];
      if (canonicalDB(rows) === canonicalDB(old.draft.tables[name])) continue;
      const s = b.getSheetByName(name);
      writeBlock_(requests, s, 1, 0, HEAD[name].length, rows, s.getLastRow() - 1);
    }
    let slot = meta[5],
      hash = meta[9];
    if (liveChange) {
      slot = slot === "A" ? "B" : "A";
      const history = canonicalDB(versions),
        rows = [];
      for (let pos = 0; pos < history.length; ) {
        let end = Math.min(pos + 28500, history.length);
        if (/[\uD800-\uDBFF]/.test(history[end - 1])) end--;
        rows.push([String(rows.length + 1), "#" + history.slice(pos, end)]);
        pos = end;
      }
      if (rows.length > 900) throw Error("적용본 보관 용량을 확인하세요.");
      const target = b.getSheetByName("적용본_" + slot),
        previous = b.getSheetByName("적용본_" + meta[5]);
      writeBlock_(requests, target, 1, 0, 2, rows, target.getLastRow() - 1);
      writeBlock_(requests, previous, 1, 0, 2, [], previous.getLastRow() - 1);
      hash = dbDigest(versions);
    }
    const newMeta = [
      String(draft.year),
      String(draft.term),
      VERSION,
      h?.date || "",
      h?.id || "",
      slot,
      liveChange ? time : meta[6],
      validation?.date || "",
      validation?.digest || "",
      hash,
      Utilities.getUuid(),
    ];
    writeBlock_(
      requests,
      b.getSheetByName(PARAMS),
      1,
      1,
      1,
      newMeta.map((v) => [v]),
    );
    const before = settings_(b);
    if (revision_(before, getDraft_(b, before)) !== old.rev)
      throw Error("저장 직전 편집 충돌이 발생했습니다. 다시 읽어 주세요.");
    if (liveChange) history_(b, before, false);
    try {
      Sheets.Spreadsheets.batchUpdate({ requests }, b.getId());
    } catch (err) {
      throw Error(
        "일괄 기록 결과를 확인할 수 없습니다. 시트를 다시 읽어 저장 번호와 적용본을 확인하세요.",
      );
    }
    const rev = revision_(newMeta, draft);
    return { schema: SCHEMA, versions, draft, validation, activatedAt: newMeta[6], rev };
  }
  function managePlans(action, request) {
    const b = requireAccount_(true);
    return withLock_(() => {
      try {
        const old = adminData_(b);
        if (action === "load") return old;
        if (!request || request.rev !== old.rev)
          throw Error("다른 편집 또는 적용이 감지됐습니다. 시트를 다시 불러오세요.");
        const now = new Date(),
          date = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd"),
          time = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm:ss");
        let draft = copy(old.draft),
          versions = old.versions,
          validation = old.validation,
          live = false;
        if (action === "previewOfficialBatch")
          return { officialReview: officialBatchReview(draft, request.scope, old.rev) };
        if (action === "confirmOfficialBatch") {
          const outcome = applyOfficialBatch(draft, old.rev, request, date);
          if (outcome.error) return outcome;
          // 공식 확인은 편집본만 갱신한다. 통합 확인은 무효화하되 이전 적용본을 유지한다.
          return { ...commitDB_(b, old, draft, versions, null, time, false), officialResult: outcome };
        }
        if (action === "previewSchool")
          return { review: schoolInspection(draft, request.scope, old.rev, request.integrated === true) };
        if (action === "confirmSchool") {
          const outcome = applySchoolCheck(draft, old.rev, request, date);
          if (outcome.error) return outcome;
          return { ...commitDB_(b, old, draft, versions, null, time, false), schoolResult: outcome };
        }
        if (action === "save") {
          draft = carryConfirmations(old.draft, request.draft);
          if (dbDigest(draft) !== validation?.digest) validation = null;
        } else {
          if (request.confirmed !== true) throw Error("관리자의 명시적인 확인이 필요합니다.");
          if (action === "confirmOfficial") {
            const ref = draft.tables.과목기준DB.find((r) => r[0] === request.id);
            if (requiresReview(ref))
              throw Error(
                "공식 출처에 확인한 기재요령 문서와 조항을 기록하여 재대조 필요 문구를 대체한 뒤 저장하세요.",
              );
            if (!ref || referenceIssues(ref).length)
              throw Error("공식 출처와 적용 범위 등 기준값을 먼저 확인하세요.");
            ref[14] = date;
            ref[15] = officialHash(ref);
            validation = null;
          } else if (action === "confirmProof" || action === "removeProof") {
            const column = proofSlots.indexOf(request.slot),
              row = draft.tables.산출규칙.find((r) => r[0] === request.key);
            if (!row || column < 0) throw Error("대상 과목 또는 검증 항목을 찾을 수 없습니다.");
            if (action === "removeProof") row[12 + column] = "";
            else {
              const p = readDraft(draft).plans.find((v) => planKey(v) === request.key);
              if (!p || p.checks.length || p.badEvidence.length)
                throw Error("학교 계획과 공식 과목기준을 먼저 확인하세요.");
              const proof = buildEvidence(p, request.slot, request, date);
              const raw = canonicalDB(proof);
              if (raw.length > 15000) throw Error("산출 근거가 너무 깁니다.");
              row[12 + column] = raw;
            }
            validation = null;
          } else if (action === "verify") {
            const check = schoolInspection(draft, null, old.rev, true);
            if (check.global.length || check.totals.fix)
              return { error: "전체 배포 대상 중 수정이 필요한 과목이 있습니다.", review: check };
            requireVerified(draft);
            validation = { date, digest: dbDigest(draft) };
          } else if (action === "publish") {
            const check = schoolInspection(draft, null, old.rev, true);
            if (check.global.length || check.totals.fix)
              return { error: "전체 배포 대상의 확인 사항을 해결하세요.", review: check };
            if (!validation || validation.digest !== dbDigest(draft))
              throw Error("현재 편집본의 통합 검증을 먼저 완료하세요.");
            const id =
              Utilities.formatDate(now, "Asia/Seoul", "yyyyMMdd-HHmmss") +
              "-" +
              Utilities.getUuid().slice(0, 8);
            const version = snapshotOf(draft, id, validation.date, time);
            if (versions.some((v) => v.id === id)) throw Error("새 적용본 번호를 다시 생성해야 합니다.");
            versions = publishVersion(versions, version);
            live = true;
          } else if (action === "restore") {
            const previous = versions.slice(1).find((s) => s.id === request.id);
            if (!previous) throw Error("복원할 이전 적용본을 찾을 수 없습니다.");
            versions = publishVersion(versions, previous);
            live = true;
          } else if (action === "recover") {
            const result = recoveryPreview(old, request.backup);
            if (!request.preview || request.preview !== dbDigest(result))
              throw Error("백업 내용을 다시 비교한 후 진행하세요.");
            if (
              readDraft(result.draft).plans.some((p) =>
                Object.values(p.evidence).some((e) => e.date > date),
              ) ||
              request.backup.activatedAt > time ||
              result.versions.some((s) => s.date > date || s.applied > time) ||
              result.validation?.date > date ||
              [
                ...result.draft.tables.과목기준DB.map((r) => r[14]),
                ...result.draft.tables.개설과목.map((r) => r[17]),
              ].some((x) => x > date)
            )
              throw Error("미래의 확인일 또는 적용일은 복구할 수 없습니다.");
            draft = result.draft;
            validation = result.validation;
            versions = result.versions;
            live = canonicalDB(versions) !== canonicalDB(old.versions);
          } else throw Error("알 수 없는 관리 동작입니다.");
        }
        return commitDB_(b, old, draft, versions, validation, time, live);
      } catch (e) {
        return { error: String(e.message || "관리 작업을 확인하세요.") };
      }
    });
  }

  return {
    onOpen,
    setup_,
    openImports_,
    openSubjects_,
    openTerms_,
    openReview_,
    openHistory_,
    openReferences_,
    getPublished,
    doGet,
    managePlans,
  };
})();
function onOpen() {
  return SchoolDB_.onOpen(...arguments);
}
function setup_() {
  return SchoolDB_.setup_(...arguments);
}
function openImports_() {
  return SchoolDB_.openImports_(...arguments);
}
function openSubjects_() {
  return SchoolDB_.openSubjects_(...arguments);
}
function openTerms_() {
  return SchoolDB_.openTerms_(...arguments);
}
function openReview_() {
  return SchoolDB_.openReview_(...arguments);
}
function openHistory_() {
  return SchoolDB_.openHistory_(...arguments);
}
function openReferences_() {
  return SchoolDB_.openReferences_(...arguments);
}
function getPublished() {
  return SchoolDB_.getPublished(...arguments);
}
function doGet() {
  return SchoolDB_.doGet(...arguments);
}
function managePlans() {
  return SchoolDB_.managePlans(...arguments);
}
