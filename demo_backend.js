/* 专注学堂 · 纯静态在线体验版浏览器本地后端（拦截 /api/* 并在 localStorage 持久化学习状态） */
(() => {
  "use strict";

  const DATA = window.__ZX_DEMO_DATA__ || { kps: [], sources: [], previews: {}, dict: {} };
  const STORAGE_KEY = "zx_demo_state_v1";
  const LOGOUT_KEY = "zx_demo_logged_out";
  const SM2_DAYS = [1, 2, 4, 7, 15, 30];

  const ALL_FACETS = [
    "vocab", "phrase", "grammar", "longsent", "translation",
    "reading_comp", "cloze", "reading", "writing",
  ];

  // 快速索引
  const KP_BY_ID = new Map();
  const KPS_BY_STAGE = { senior: [], junior: [] };
  for (const kp of DATA.kps || []) {
    KP_BY_ID.set(kp.id, kp);
    const st = kp.stage === "junior" ? "junior" : "senior";
    KPS_BY_STAGE[st].push(kp);
  }

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function nowIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function createDefaultState() {
    const t0 = todayStr(0);
    const t1 = todayStr(1);
    const pickVocab = (arr) => arr.filter((k) => k.facet === "vocab" && /^[a-z][a-z-]{3,16}$/.test(k.title || "") && k.summary);
    const seniorFirst = pickVocab(KPS_BY_STAGE.senior).slice(0, 3);
    const juniorFirst = pickVocab(KPS_BY_STAGE.junior).slice(0, 2);

    const mem = {
      prof_demo_senior: {},
      prof_demo_junior: {},
    };
    if (seniorFirst[0]) {
      mem.prof_demo_senior[seniorFirst[0].id] = {
        kp_id: seniorFirst[0].id, box: 1, reps: 1, due_date: t0, needs_focus: 1, last_reviewed_at: nowIso(),
      };
    }
    if (seniorFirst[1]) {
      mem.prof_demo_senior[seniorFirst[1].id] = {
        kp_id: seniorFirst[1].id, box: 2, reps: 2, due_date: t1, needs_focus: 0, last_reviewed_at: nowIso(),
      };
    }
    if (juniorFirst[0]) {
      mem.prof_demo_junior[juniorFirst[0].id] = {
        kp_id: juniorFirst[0].id, box: 1, reps: 1, due_date: t0, needs_focus: 1, last_reviewed_at: nowIso(),
      };
    }

    const anns = {
      prof_demo_senior: seniorFirst[0] ? [{
        id: 1001,
        profile_id: "prof_demo_senior",
        kp_id: seniorFirst[0].id,
        source_id: null,
        quote_text: seniorFirst[0].title,
        note_text: "高频核心考点，刷卡时注意熟词僻义与搭配",
        pen_color: "yellow",
        context_title: "高中核心词汇",
        created_at: nowIso(),
      }] : [],
      prof_demo_junior: [],
    };

    const starOverrides = {};
    for (const s of DATA.sources || []) {
      starOverrides[s.id] = Number(s.star_rating || 5);
    }

    return {
      version: DATA.version || "1",
      active_profile_id: "prof_demo_senior",
      next_ann_id: 1010,
      account: {
        id: "acc_demo",
        username: "demo",
        phone: "",
        phone_masked: "",
        wechat_id: "",
        email: "",
        email_masked: "",
        display_name: "体验学习者",
        role: "member",
        is_admin: false,
        status: "active",
        must_change_password: false,
        partition_name: "在线精选体验区",
        allowed_stages: ["senior", "junior"],
        allowed_orgs: ["*"],
        min_star_rating: 0,
        can_upload: false,
        can_rate: true,
        default_profile_id: "prof_demo_senior",
        created_at: t0,
        last_login_at: nowIso(),
      },
      profiles: [
        {
          id: "prof_demo_senior",
          account_id: "acc_demo",
          name: "高考冲刺 · 体验",
          avatar_color: "#2b6cb0",
          stage: "senior",
          grade: "高三",
          edition: "shangwai",
          subject: "english",
          daily_minutes: 15,
          micro_pack_size: 8,
          hero_theme: "kunpeng",
          hero_slogan: "",
          hero_layout: "banner",
        },
        {
          id: "prof_demo_junior",
          account_id: "acc_demo",
          name: "中考同步 · 体验",
          avatar_color: "#05893e",
          stage: "junior",
          grade: "初三",
          edition: "general",
          subject: "english",
          daily_minutes: 15,
          micro_pack_size: 8,
          hero_theme: "underdog",
          hero_slogan: "",
          hero_layout: "banner",
        },
      ],
      sessions: {},
      memory: mem,
      annotations: anns,
      daily: {
        prof_demo_senior: { [t0]: { cards_done: 2, focus_seconds: 90, micro_packs_done: 0 } },
        prof_demo_junior: { [t0]: { cards_done: 1, focus_seconds: 45, micro_packs_done: 0 } },
      },
      starOverrides,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length) {
          return parsed;
        }
      }
    } catch (_) {}
    const def = createDefaultState();
    saveState(def);
    return def;
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch (_) {}
  }

  function getProfile(st, pid) {
    const id = pid || st.active_profile_id || (st.profiles[0] && st.profiles[0].id);
    return st.profiles.find((p) => p.id === id) || st.profiles[0];
  }

  function getMemMap(st, pid) {
    if (!st.memory[pid]) st.memory[pid] = {};
    return st.memory[pid];
  }

  function getAnnList(st, pid) {
    if (!st.annotations[pid]) st.annotations[pid] = [];
    return st.annotations[pid];
  }

  function getDailyMap(st, pid) {
    if (!st.daily[pid]) st.daily[pid] = {};
    return st.daily[pid];
  }

  function updateMemoryState(st, pid, kpId, grade, seconds = 3) {
    const memMap = getMemMap(st, pid);
    const cur = memMap[kpId] || { kp_id: kpId, box: -1, reps: 0, due_date: "", needs_focus: 0 };
    let box = Number(cur.box);
    let reps = Number(cur.reps || 0) + 1;
    let needsFocus = 0;
    let nextDays = 1;
    if (grade <= 1) {
      box = 0;
      needsFocus = 1;
      nextDays = 0;
    } else if (grade === 2) {
      box = Math.max(1, Math.min(4, box < 0 ? 1 : box + 1));
      needsFocus = 0;
      nextDays = SM2_DAYS[Math.min(box, SM2_DAYS.length - 1)];
    } else {
      box = Math.min(5, box < 0 ? 2 : box + 1);
      needsFocus = 0;
      nextDays = SM2_DAYS[Math.min(box, SM2_DAYS.length - 1)];
    }
    const due = todayStr(nextDays);
    const updated = {
      kp_id: kpId,
      box,
      reps,
      due_date: due,
      needs_focus: needsFocus,
      last_reviewed_at: nowIso(),
    };
    memMap[kpId] = updated;

    const dMap = getDailyMap(st, pid);
    const t0 = todayStr(0);
    if (!dMap[t0]) dMap[t0] = { cards_done: 0, focus_seconds: 0, micro_packs_done: 0 };
    dMap[t0].cards_done += 1;
    dMap[t0].focus_seconds += Math.max(1, Number(seconds || 3));
    return updated;
  }

  function enrichKp(st, pid, kp) {
    const mem = getMemMap(st, pid)[kp.id];
    const anns = getAnnList(st, pid).filter((a) => Number(a.kp_id) === Number(kp.id));
    return {
      ...kp,
      box: mem ? mem.box : -1,
      reps: mem ? mem.reps : 0,
      due_date: mem ? mem.due_date : "",
      needs_focus: mem ? mem.needs_focus : 0,
      ann_count: anns.length,
      annotations: anns,
    };
  }

  function getScopedSources(st, stage) {
    return (DATA.sources || [])
      .filter((s) => !stage || s.stage === stage)
      .map((s) => ({
        ...s,
        star_rating: st.starOverrides[s.id] !== undefined ? st.starOverrides[s.id] : s.star_rating,
      }));
  }

  function buildBootstrap(st, reqPid) {
    const prof = getProfile(st, reqPid);
    const pid = prof.id;
    const stage = prof.stage === "junior" ? "junior" : "senior";
    const stageKps = KPS_BY_STAGE[stage] || [];
    const memMap = getMemMap(st, pid);
    const anns = getAnnList(st, pid);
    const dMap = getDailyMap(st, pid);
    const t0 = todayStr(0);

    let dueCnt = 0;
    let focusCnt = 0;
    let learnedCnt = 0;
    let masteredCnt = 0;
    const facetStats = {};
    for (const f of ALL_FACETS) {
      facetStats[f] = { total: 0, touched: 0, steady: 0 };
    }

    const focusItems = [];
    for (const kp of stageKps) {
      if (!facetStats[kp.facet]) facetStats[kp.facet] = { total: 0, touched: 0, steady: 0 };
      facetStats[kp.facet].total += 1;
      const m = memMap[kp.id];
      if (m) {
        learnedCnt += 1;
        facetStats[kp.facet].touched += 1;
        if (m.box >= 3) {
          masteredCnt += 1;
          facetStats[kp.facet].steady += 1;
        }
        if (m.needs_focus) {
          focusCnt += 1;
          if (focusItems.length < 3) {
            focusItems.push({ id: kp.id, title: kp.title, summary: kp.summary });
          }
        }
        if (m.due_date && m.due_date <= t0) dueCnt += 1;
      }
    }

    const footprint14d = [];
    for (let i = -13; i <= 0; i++) {
      const day = todayStr(i);
      const rec = dMap[day] || { cards_done: 0, focus_seconds: 0, micro_packs_done: 0 };
      footprint14d.push({ day, cards_done: rec.cards_done || 0, focus_seconds: rec.focus_seconds || 0 });
    }

    const forecast7d = [];
    for (let i = 0; i < 7; i++) {
      const day = todayStr(i);
      let due = 0;
      for (const kp of stageKps) {
        const m = memMap[kp.id];
        if (!m || !m.due_date) continue;
        if (i === 0 ? m.due_date <= day : m.due_date === day) due += 1;
      }
      forecast7d.push({ day, due });
    }

    const activeDaysTotal = Object.keys(dMap).filter((k) => (dMap[k].cards_done || 0) > 0).length;
    const todayStat = dMap[t0] || { cards_done: 0, focus_seconds: 0, micro_packs_done: 0 };
    const srcs = getScopedSources(st, stage);

    return {
      ok: true,
      account: st.account,
      csrf_token: "demo-csrf-token",
      profiles: st.profiles,
      active_profile: prof,
      active_session: st.sessions[pid] || null,
      today: todayStat,
      stats: {
        active_days_total: activeDaysTotal,
        due_count: dueCnt,
        focus_count: focusCnt,
        learned_count: learnedCnt,
        mastered_count: masteredCnt,
        annotation_count: anns.length,
        sources_total: srcs.length,
        sources_integrated: srcs.filter((s) => s.is_integrated).length,
      },
      footprint_14d: footprint14d,
      forecast_7d: forecast7d,
      facets: facetStats,
      today_side: {
        focus_items: focusItems,
        annotations: anns.slice(0, 3),
      },
    };
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function buildChoices(kp, pool) {
    const ans = String(kp.summary || "").trim();
    if (!ans) return [];
    const wrongs = shuffle(pool.filter((x) => x.id !== kp.id && x.summary && x.summary !== ans).map((x) => x.summary)).slice(0, 3);
    return shuffle([ans, ...wrongs]);
  }

  function handleModules(st, urlObj) {
    const q1 = (k, d = "") => (urlObj.searchParams.get(k) || d).trim();
    const prof = getProfile(st, q1("profile_id"));
    const pid = prof.id;
    const stage = prof.stage === "junior" ? "junior" : "senior";
    const facet = q1("facet", "vocab");
    const group = q1("group", "");
    const q = q1("q", "");
    const stateFilter = q1("state", "");
    const page = Math.max(1, Number(q1("page", "1")) || 1);
    const pageSize = Math.max(10, Math.min(60, Number(q1("page_size", "30")) || 30));

    const memMap = getMemMap(st, pid);
    const facetKps = (KPS_BY_STAGE[stage] || []).filter((k) => k.facet === facet);

    // 子分组统计
    const grpMap = new Map();
    for (const k of facetKps) {
      const g = k.module_group || "";
      grpMap.set(g, (grpMap.get(g) || 0) + 1);
    }
    const groups = Array.from(grpMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const tokens = q ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    const filtered = facetKps.filter((k) => {
      if (group && k.module_group !== group) return false;
      const m = memMap[k.id];
      if (stateFilter === "focus" && !(m && m.needs_focus)) return false;
      if (stateFilter === "learned" && !m) return false;
      if (stateFilter === "unseen" && m) return false;
      if (tokens.length) {
        const hay = `${k.title} ${k.summary} ${k.module_group} ${k.subtitle}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    // 来源文档汇总
    const docCounts = new Map();
    for (const k of filtered) {
      const seen = new Set();
      for (const rf of k.source_refs || []) {
        const sid = Number(rf.source_id || 0);
        const name = (rf.short_title || rf.title || "").trim();
        if (!name) continue;
        const key = sid > 0 ? `id:${sid}` : `n:${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const prev = docCounts.get(key) || { id: sid, name, count: 0, accessible: sid > 0, org: rf.org || "" };
        prev.count += 1;
        docCounts.set(key, prev);
      }
    }
    const sortedDocs = Array.from(docCounts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const start = (page - 1) * pageSize;
    const pageItems = filtered.slice(start, start + pageSize).map((k) => enrichKp(st, pid, k));

    return {
      ok: true,
      total: filtered.length,
      page,
      page_size: pageSize,
      groups,
      sources_summary: { doc_count: sortedDocs.length, docs: sortedDocs.slice(0, 8) },
      items: pageItems,
    };
  }

  function handleSources(st, urlObj) {
    const q1 = (k, d = "") => (urlObj.searchParams.get(k) || d).trim();
    const org = q1("source_org");
    const docType = q1("doc_type");
    const year = q1("exam_year");
    const stage = q1("stage");
    const minStars = Number(q1("min_stars") || 0);
    const focusSid = Number(q1("source_id") || 0);
    const q = q1("q").toLowerCase();
    const page = Math.max(1, Number(q1("page", "1")) || 1);
    const pageSize = Math.max(10, Math.min(50, Number(q1("page_size", "25")) || 25));

    const all = getScopedSources(st, stage);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const filtered = all.filter((s) => {
      if (org && s.source_org !== org) return false;
      if (docType && s.doc_type !== docType) return false;
      if (year && s.exam_year !== year) return false;
      if (minStars > 0 && Number(s.star_rating || 0) < minStars) return false;
      if (focusSid > 0 && s.id !== focusSid) return false;
      if (tokens.length) {
        const hay = `${s.display_name} ${s.file_name} ${s.source_org} ${s.doc_type} ${s.exam_year}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const countBy = (arr, field) => {
      const m = new Map();
      for (const s of arr) {
        const v = String(s[field] || "").trim();
        if (!v) continue;
        m.set(v, (m.get(v) || 0) + 1);
      }
      return Array.from(m.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    };

    const starDist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const s of all) {
      const lv = Math.max(0, Math.min(5, Number(s.star_rating || 0)));
      starDist[lv] = (starDist[lv] || 0) + 1;
    }
    const starGe = {};
    for (const lv of [1, 2, 3, 4, 5]) {
      starGe[lv] = Object.entries(starDist).reduce((acc, [k, c]) => acc + (Number(k) >= lv ? c : 0), 0);
    }

    const start = (page - 1) * pageSize;
    return {
      ok: true,
      total: filtered.length,
      page,
      page_size: pageSize,
      facets: {
        orgs: countBy(all, "source_org"),
        doc_types: countBy(all, "doc_type"),
        years: countBy(all, "exam_year"),
        stages: countBy(getScopedSources(st, ""), "stage"),
        star_dist: starDist,
        star_ge: starGe,
      },
      items: filtered.slice(start, start + pageSize),
    };
  }

  function handleDictLookup(rawWord) {
    const w = String(rawWord || "").trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
    const wl = w.toLowerCase();
    if (!wl) return { found: false, query: rawWord };

    const candidates = [wl];
    if (wl.endsWith("ies") && wl.length > 4) candidates.push(wl.slice(0, -3) + "y");
    if (wl.endsWith("es") && wl.length > 3) candidates.push(wl.slice(0, -2));
    if (wl.endsWith("s") && wl.length > 3) candidates.push(wl.slice(0, -1));
    if (wl.endsWith("ied") && wl.length > 4) candidates.push(wl.slice(0, -3) + "y");
    if (wl.endsWith("ed") && wl.length > 3) {
      candidates.push(wl.slice(0, -2));
      candidates.push(wl.slice(0, -1));
    }
    if (wl.endsWith("ing") && wl.length > 5) {
      candidates.push(wl.slice(0, -3));
      candidates.push(wl.slice(0, -3) + "e");
    }

    // 1. 查考纲词库
    for (const c of candidates) {
      const kp = (DATA.kps || []).find((k) => (k.facet === "vocab" || k.facet === "phrase") && String(k.title || "").toLowerCase() === c);
      if (kp) {
        const d = kp.detail || {};
        return {
          found: true,
          source: "core",
          source_label: "考纲词库",
          query: w,
          matched: kp.title,
          lemma: c !== wl ? c : "",
          ipa: d.ipa || "",
          pos: d.pos || "",
          meaning: kp.summary || "",
          word_forms: (d.word_forms || []).slice(0, 5),
          kp_id: kp.id,
        };
      }
    }

    // 2. 查内置迷你词典
    const dict = DATA.dict || {};
    for (const c of candidates) {
      const hit = dict[c];
      if (hit) {
        return {
          found: true,
          source: "ecdict",
          source_label: "内置词典",
          query: w,
          matched: c,
          lemma: c !== wl ? c : "",
          ipa: hit[0] ? `/${hit[0]}/` : "",
          pos: hit[2] || "",
          meaning: hit[1] || "",
          word_forms: [],
          kp_id: null,
        };
      }
    }
    return { found: false, query: w };
  }

  function makeJsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  function routeApi(urlStr, init = {}) {
    const urlObj = new URL(urlStr, window.location.href);
    const path = urlObj.pathname;
    const method = String((init && init.method) || "GET").toUpperCase();
    let body = {};
    if (init && typeof init.body === "string" && init.body.trim()) {
      try { body = JSON.parse(init.body); } catch (_) { body = {}; }
    }

    const st = loadState();

    // 1. 认证与门禁
    if (path === "/api/auth/status") {
      const loggedOut = localStorage.getItem(LOGOUT_KEY) === "1";
      if (loggedOut) {
        return makeJsonResponse({ ok: true, authenticated: false, allow_self_register: false });
      }
      const needBoot = urlObj.searchParams.get("boot") === "1";
      const resp = {
        ok: true,
        authenticated: true,
        account: st.account,
        csrf_token: "demo-csrf-token",
        allow_self_register: false,
      };
      if (needBoot) resp.bootstrap = buildBootstrap(st, "");
      return makeJsonResponse(resp);
    }

    if (path === "/api/auth/captcha") {
      const svg = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="140" height="44"><rect width="140" height="44" rx="8" fill="#f1f5f9"/><text x="70" y="29" text-anchor="middle" font-family="monospace" font-size="22" font-weight="700" fill="#2563eb" letter-spacing="4">DEMO</text></svg>');
      return makeJsonResponse({ ok: true, captcha_id: "demo", svg_data_url: `data:image/svg+xml,${svg}` });
    }

    if (path === "/api/auth/login" || path === "/api/auth/register") {
      try { localStorage.removeItem(LOGOUT_KEY); } catch (_) {}
      return makeJsonResponse({ ok: true, account: st.account, csrf_token: "demo-csrf-token" });
    }

    if (path === "/api/auth/logout") {
      try { localStorage.setItem(LOGOUT_KEY, "1"); } catch (_) {}
      return makeJsonResponse({ ok: true });
    }

    if (path === "/api/auth/bindings") {
      if (body.display_name) st.account.display_name = String(body.display_name).trim().slice(0, 24);
      saveState(st);
      return makeJsonResponse({ ok: true, account: st.account });
    }

    if (path === "/api/auth/password") {
      return makeJsonResponse({ ok: true, account: st.account, csrf_token: "demo-csrf-token" });
    }

    // 2. 引导与档案
    if (path === "/api/bootstrap") {
      return makeJsonResponse(buildBootstrap(st, urlObj.searchParams.get("profile_id") || ""));
    }

    if (path === "/api/profiles/select" && method === "POST") {
      const pid = String(body.profile_id || "");
      const found = st.profiles.find((p) => p.id === pid);
      if (found) {
        st.active_profile_id = found.id;
        saveState(st);
      }
      return makeJsonResponse({ ok: true, profile_id: st.active_profile_id });
    }

    if (path === "/api/profiles" && method === "POST") {
      const id = String(body.id || "").trim();
      const stage = body.stage === "junior" ? "junior" : "senior";
      if (id) {
        const p = st.profiles.find((x) => x.id === id);
        if (p) {
          p.name = String(body.name || p.name).trim().slice(0, 24) || p.name;
          p.avatar_color = String(body.avatar_color || p.avatar_color);
          p.stage = stage;
          p.grade = String(body.grade || p.grade);
          p.daily_minutes = Math.max(5, Math.min(120, Number(body.daily_minutes || 15)));
          p.micro_pack_size = Math.max(4, Math.min(20, Number(body.micro_pack_size || 8)));
        }
        saveState(st);
        return makeJsonResponse({ ok: true, profile_id: id });
      }
      const newId = `prof_demo_${Date.now().toString(36)}`;
      st.profiles.push({
        id: newId,
        account_id: "acc_demo",
        name: String(body.name || "新学习档案").trim().slice(0, 24) || "新学习档案",
        avatar_color: String(body.avatar_color || "#2b6cb0"),
        stage,
        grade: String(body.grade || (stage === "junior" ? "初三" : "高三")),
        edition: stage === "junior" ? "general" : "shangwai",
        subject: "english",
        daily_minutes: Math.max(5, Math.min(120, Number(body.daily_minutes || 15))),
        micro_pack_size: Math.max(4, Math.min(20, Number(body.micro_pack_size || 8))),
        hero_theme: "kunpeng",
        hero_slogan: "",
        hero_layout: "banner",
      });
      st.active_profile_id = newId;
      saveState(st);
      return makeJsonResponse({ ok: true, profile_id: newId });
    }

    if (path === "/api/profiles/banner" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const allowedThemes = ["kunpeng", "underdog", "glacier"];
      const theme = allowedThemes.includes(body.hero_theme) ? body.hero_theme : "kunpeng";
      const layout = body.hero_layout === "both" ? "both" : "banner";
      const slogan = String(body.hero_slogan || "").trim().slice(0, 32);
      prof.hero_theme = theme;
      prof.hero_layout = layout;
      prof.hero_slogan = slogan;
      saveState(st);
      return makeJsonResponse({ ok: true, profile_id: prof.id, hero_theme: theme, hero_layout: layout, hero_slogan: slogan });
    }

    // 3. 模块与单点详情/标记
    if (path === "/api/modules") {
      return makeJsonResponse(handleModules(st, urlObj));
    }

    if (path.startsWith("/api/kp/") && method === "GET") {
      const kpId = Number(path.split("/").pop());
      const prof = getProfile(st, urlObj.searchParams.get("profile_id") || "");
      const kp = KP_BY_ID.get(kpId);
      if (!kp) return makeJsonResponse({ ok: false, error: "知识点不存在" }, 404);
      return makeJsonResponse({ ok: true, item: enrichKp(st, prof.id, kp) });
    }

    if (path === "/api/kp/mark" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const kpId = Number(body.kp_id || 0);
      const mode = String(body.mode || "learned");
      if (!KP_BY_ID.has(kpId)) return makeJsonResponse({ ok: false, error: "知识点不存在" }, 404);
      const memMap = getMemMap(st, prof.id);
      if (mode === "unlearn") {
        delete memMap[kpId];
        saveState(st);
        return makeJsonResponse({ ok: true, kp_id: kpId, box: -1, needs_focus: 0 });
      }
      const res = updateMemoryState(st, prof.id, kpId, mode === "learned" ? 3 : 1, 3);
      saveState(st);
      return makeJsonResponse({ ok: true, kp_id: kpId, box: res.box, needs_focus: res.needs_focus, due_date: res.due_date });
    }

    // 4. 专注微卡流
    if (path === "/api/session/start" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const pid = prof.id;
      const stage = prof.stage === "junior" ? "junior" : "senior";
      const facet = body.facet || "";
      const group = body.module_group || "";
      const mode = body.mode || "smart";
      const packSize = Math.max(4, Math.min(20, Number(prof.micro_pack_size || 8)));
      const memMap = getMemMap(st, pid);
      const t0 = todayStr(0);

      let pool = (KPS_BY_STAGE[stage] || []).filter((k) => {
        if (facet && k.facet !== facet) return false;
        if (group && k.module_group !== group) return false;
        return true;
      });
      if (!pool.length) pool = KPS_BY_STAGE[stage] || [];

      let picked = [];
      if (mode === "focus") {
        picked = pool.filter((k) => memMap[k.id] && memMap[k.id].needs_focus);
        if (!picked.length) picked = pool.slice(0, packSize);
      } else {
        const due = pool.filter((k) => memMap[k.id] && memMap[k.id].due_date && memMap[k.id].due_date <= t0);
        const unseen = pool.filter((k) => !memMap[k.id]);
        const rest = pool.filter((k) => memMap[k.id] && (!memMap[k.id].due_date || memMap[k.id].due_date > t0));
        picked = [...due, ...unseen, ...rest];
      }
      const selected = picked.slice(0, packSize);
      const cards = selected.map((k) => {
        const m = memMap[k.id];
        const reason = m && m.needs_focus ? "重点巩固" : (m && m.due_date <= t0 ? "今日到期" : "今日新知");
        return {
          ...enrichKp(st, pid, k),
          choices: buildChoices(k, pool),
          queue_reason: reason,
        };
      });
      const sess = {
        session_id: `s_${Date.now().toString(36)}`,
        started_at: nowIso(),
        facet: facet || "mixed",
        module_group: group,
        title: facet ? `${group || "专项"}微卡包` : "今日智能微卡包",
        index: 0,
        elapsed_seconds: 0,
        requeued_ids: [],
        cards,
      };
      st.sessions[pid] = sess;
      saveState(st);
      return makeJsonResponse({ ok: true, session: sess });
    }

    if (path === "/api/session/answer" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const pid = prof.id;
      const kpId = Number(body.kp_id || 0);
      const grade = Number(body.grade || 2);
      const seconds = Number(body.seconds || 4);
      const memRes = updateMemoryState(st, pid, kpId, grade, seconds);
      let sess = st.sessions[pid] || null;
      let packCompleted = false;
      if (sess && Array.isArray(sess.cards)) {
        const idx = Number(sess.index || 0);
        if (idx < sess.cards.length) {
          sess.elapsed_seconds = Number(sess.elapsed_seconds || 0) + seconds;
          if (!Array.isArray(sess.requeued_ids)) sess.requeued_ids = [];
          if (grade === 1 && !sess.requeued_ids.includes(kpId)) {
            sess.requeued_ids.push(kpId);
            sess.cards.push({ ...sess.cards[idx], queue_reason: "本包回看" });
          }
          sess.index = idx + 1;
          if (sess.index >= sess.cards.length) {
            packCompleted = true;
            sess = null;
            delete st.sessions[pid];
            const dMap = getDailyMap(st, pid);
            const t0 = todayStr(0);
            if (!dMap[t0]) dMap[t0] = { cards_done: 0, focus_seconds: 0, micro_packs_done: 0 };
            dMap[t0].micro_packs_done += 1;
          } else {
            st.sessions[pid] = sess;
          }
        }
      }
      saveState(st);
      return makeJsonResponse({ ok: true, memory: memRes, pack_completed: packCompleted, session: sess });
    }

    if (path === "/api/session/save_progress" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      if (st.sessions[prof.id] && body.elapsed_seconds !== undefined) {
        st.sessions[prof.id].elapsed_seconds = Number(body.elapsed_seconds || 0);
        saveState(st);
      }
      return makeJsonResponse({ ok: true });
    }

    if (path === "/api/session/clear" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      delete st.sessions[prof.id];
      saveState(st);
      return makeJsonResponse({ ok: true });
    }

    // 5. 随堂小测与 60 秒词义速刷
    if (path === "/api/quiz/generate" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const stage = prof.stage === "junior" ? "junior" : "senior";
      const kpIds = Array.isArray(body.kp_ids) ? body.kp_ids.map(Number).filter((x) => x > 0) : [];
      const facet = String(body.facet || "vocab");
      const group = String(body.group || "");
      const size = Math.max(1, Math.min(30, Number(body.size || 25)));
      const qMode = String(body.mode || "mixed");

      let rows = [];
      if (kpIds.length) {
        rows = kpIds.map((id) => KP_BY_ID.get(id)).filter(Boolean);
      } else {
        rows = (KPS_BY_STAGE[stage] || []).filter((k) => (!facet || k.facet === facet) && (!group || k.module_group === group)).slice(0, size);
      }
      if (!rows.length) return makeJsonResponse({ ok: false, error: "暂无可出题的知识点" }, 404);

      const pool = (KPS_BY_STAGE[stage] || []).filter((k) => k.facet === rows[0].facet);
      const questions = rows.map((r, i) => {
        const t = String(r.title || "").trim();
        const s = String(r.summary || "").trim();
        const isPureEn = /^[A-Za-z][A-Za-z' -]{1,28}$/.test(t);
        const wantFill = qMode === "fill" || (qMode === "mixed" && isPureEn && i % 2 === 1);
        if (wantFill && isPureEn) {
          const hint = t.length > 2 ? `${t[0]}${"_".repeat(Math.min(6, t.length - 2))}${t[t.length - 1]}` : `${t[0]}_`;
          return {
            kp_id: r.id,
            title: t,
            subtitle: r.subtitle || "",
            facet: r.facet,
            kind: "fill",
            tag: "拼写填空",
            prompt: `根据中文释义写出英文表达：${s}`,
            context_zh: `首尾字母提示：${hint}`,
            answer: t,
            accept: [t.toLowerCase()],
            explain: `${t}：${s}`,
          };
        }
        return {
          kp_id: r.id,
          title: t,
          subtitle: r.subtitle || "",
          facet: r.facet,
          kind: "mcq",
          tag: "词义选择",
          prompt: t,
          context_zh: r.subtitle || "",
          options: buildChoices(r, pool.length >= 4 ? pool : (KPS_BY_STAGE[stage] || [])),
          answer: s,
          explain: `${t}：${s}`,
        };
      });
      return makeJsonResponse({ ok: true, total: questions.length, mode: qMode, questions });
    }

    if (path === "/api/quiz/submit" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const results = Array.isArray(body.results) ? body.results : [];
      let correct = 0;
      let wrong = 0;
      for (const it of results) {
        const id = Number(it.kp_id || 0);
        if (!KP_BY_ID.has(id)) continue;
        const ok = Boolean(it.correct);
        if (ok) correct += 1;
        else wrong += 1;
        updateMemoryState(st, prof.id, id, ok ? 3 : 1, 3);
      }
      saveState(st);
      return makeJsonResponse({ ok: true, recorded: correct + wrong, correct, wrong });
    }

    if (path === "/api/blitz" && method === "GET") {
      const prof = getProfile(st, urlObj.searchParams.get("profile_id") || "");
      const stage = prof.stage === "junior" ? "junior" : "senior";
      const pool = (KPS_BY_STAGE[stage] || []).filter((k) => k.facet === "vocab" || k.facet === "phrase");
      const picked = shuffle(pool).slice(0, Math.min(40, pool.length));
      const questions = picked.map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        answer: r.summary,
        choices: buildChoices(r, pool),
      }));
      return makeJsonResponse({ ok: true, questions });
    }

    if (path === "/api/blitz/finish" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const results = Array.isArray(body.results) ? body.results : [];
      let recorded = 0;
      for (const it of results) {
        const id = Number(it.kp_id || 0);
        if (!KP_BY_ID.has(id)) continue;
        updateMemoryState(st, prof.id, id, it.correct ? 3 : 1, 2);
        recorded += 1;
      }
      saveState(st);
      return makeJsonResponse({ ok: true, recorded });
    }

    // 6. 荧光笔标注
    if (path === "/api/annotations" && method === "GET") {
      const prof = getProfile(st, urlObj.searchParams.get("profile_id") || "");
      const stage = prof.stage === "junior" ? "junior" : "senior";
      const memMap = getMemMap(st, prof.id);
      const focusItems = (KPS_BY_STAGE[stage] || [])
        .filter((k) => memMap[k.id] && memMap[k.id].needs_focus)
        .map((k) => enrichKp(st, prof.id, k));
      return makeJsonResponse({
        ok: true,
        annotations: getAnnList(st, prof.id),
        focus_items: focusItems,
      });
    }

    if (path === "/api/annotations" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const anns = getAnnList(st, prof.id);
      const kpId = body.kp_id ? Number(body.kp_id) : null;
      const kp = kpId ? KP_BY_ID.get(kpId) : null;
      const item = {
        id: st.next_ann_id++,
        profile_id: prof.id,
        kp_id: kp ? kp.id : null,
        kp_title: kp ? kp.title : "",
        kp_facet: kp ? kp.facet : "",
        source_id: body.source_id ? Number(body.source_id) : null,
        quote_text: String(body.quote_text || "").trim().slice(0, 300),
        note_text: String(body.note_text || "").trim().slice(0, 200),
        pen_color: String(body.pen_color || "yellow"),
        context_title: String(body.context_title || "").trim().slice(0, 120),
        created_at: nowIso(),
      };
      anns.unshift(item);
      if (kp && body.add_to_review !== false) {
        updateMemoryState(st, prof.id, kp.id, 1, 2);
      }
      saveState(st);
      return makeJsonResponse({ ok: true, id: item.id, linked_kp_id: item.kp_id });
    }

    if (path === "/api/annotations/delete" && method === "POST") {
      const prof = getProfile(st, body.profile_id);
      const id = Number(body.id || 0);
      st.annotations[prof.id] = getAnnList(st, prof.id).filter((a) => Number(a.id) !== id);
      saveState(st);
      return makeJsonResponse({ ok: true });
    }

    // 7. 精选资料库与结构化预览
    if (path === "/api/sources" && method === "GET") {
      return makeJsonResponse(handleSources(st, urlObj));
    }

    if (path.startsWith("/api/sources/preview/") && method === "GET") {
      const sid = String(path.split("/").pop() || "");
      const payload = (DATA.previews || {})[sid];
      if (!payload) {
        return makeJsonResponse({ ok: false, error: "当前体验版仅打包了 10 份 5★ 精选样本文档，完整 25,000+ 资料库请在本地版查看" }, 404);
      }
      const cloned = {
        ...payload,
        source: {
          ...payload.source,
          star_rating: st.starOverrides[Number(sid)] !== undefined ? st.starOverrides[Number(sid)] : payload.source.star_rating,
        },
      };
      return makeJsonResponse(cloned);
    }

    if (path === "/api/sources/rate" && method === "POST") {
      const sid = Number(body.source_id || 0);
      const rating = Math.max(0, Math.min(5, Number(body.rating || 0)));
      st.starOverrides[sid] = rating;
      saveState(st);
      return makeJsonResponse({ ok: true, source_id: sid, star_rating: rating });
    }

    if (path === "/api/sources/rate_batch" && method === "POST") {
      const rating = Math.max(0, Math.min(5, Number(body.rating || 0)));
      const ids = Array.isArray(body.source_ids) ? body.source_ids : [];
      for (const sid of ids) st.starOverrides[Number(sid)] = rating;
      saveState(st);
      return makeJsonResponse({ ok: true, updated: ids.length });
    }

    // 8. 点词即译与手机连接信息
    if (path === "/api/dict" && method === "GET") {
      return makeJsonResponse(handleDictLookup(urlObj.searchParams.get("word") || ""));
    }

    if (path === "/api/mobile-info" && method === "GET") {
      const mobileUrl = new URL("./m.html", window.location.href).href;
      const srcs = getScopedSources(st, "");
      return makeJsonResponse({
        ok: true,
        mobile_url: mobileUrl,
        local_mobile_url: mobileUrl,
        five_star_counts: {
          senior: srcs.filter((s) => s.stage === "senior" && s.star_rating >= 5).length,
          junior: srcs.filter((s) => s.stage === "junior" && s.star_rating >= 5).length,
        },
      });
    }

    // 9. 本地版专属功能友好提示
    if (path.startsWith("/api/sources/upload") || path.startsWith("/api/sources/check_duplicate") || path.startsWith("/api/sources/integrate") || path.startsWith("/api/sources/open") || path.startsWith("/api/sources/dedup")) {
      return makeJsonResponse({
        ok: false,
        error: "当前为 GitHub 纯网页体验版，不支持上传或改动本地磁盘文件（完整版支持私有上传、查重与增量整合）",
      }, 400);
    }

    return makeJsonResponse({ ok: false, error: `体验版暂不支持接口: ${path}` }, 404);
  }

  // 拦截 window.fetch 对 /api/* 的请求
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function demoFetch(input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
    try {
      const u = new URL(urlStr, window.location.href);
      if (u.origin === window.location.origin && u.pathname.startsWith("/api/")) {
        return Promise.resolve(routeApi(urlStr, init));
      }
    } catch (_) {}
    if (origFetch) return origFetch(input, init);
    return Promise.reject(new Error("fetch unavailable"));
  };

  // 绑定顶部体验版「重置体验数据」按钮
  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("#demoResetBtn") : null;
    if (!btn) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LOGOUT_KEY);
    } catch (_) {}
    window.location.reload();
  });
})();
