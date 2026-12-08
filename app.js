/* 专注学堂 · 电脑端前端逻辑
 * 负责：多孩子档案切换与隔离、ADHD 无干扰专注微卡流、60 秒闪电快刷、
 * 四色荧光笔划词标注、记忆曲线进度看板、五大英语模块与分类原始资料库检索/增量整合。
 */
(() => {
  "use strict";

  const FACET_META = {
    vocab:        { label: "核心词汇", short: "词汇", desc: "考纲高频词、时态派生、熟词僻义与易混词", juniorDesc: "中考考纲高频词、词形变化与核心辨析" },
    phrase:       { label: "词组搭配", short: "词组", desc: "固定短语、动词搭配与高频介词组合", juniorDesc: "中考高频短语、动词搭配与介词组合" },
    grammar:      { label: "常规语法", short: "语法", desc: "17 大语法体系、特殊句式、构词法与真题演练", juniorDesc: "初中核心语法体系、时态语态与精练" },
    longsent:     { label: "长句拆解", short: "长句", desc: "真题长难句三步拆解与句型精练", juniorDesc: "复合句三步拆解与句型结构精练" },
    translation:  { label: "句子翻译", short: "翻译", desc: "中译英高频句型、指定词造句与真题翻译精练", juniorDesc: "中考真题中译英、核心句型与固定搭配翻译" },
    reading_comp: { label: "阅读理解", short: "阅读", desc: "细节/词义/推理/主旨、七选五与上海高考真题", juniorDesc: "细节/词义/推理/主旨与常见体裁精练" },
    cloze:        { label: "完形填空", short: "完形", desc: "全国 20 空与上海 15 空完形真题、策略与详解", juniorDesc: "上下文逻辑、词义辨析与完形解题策略" },
    reading:      { label: "双语语篇", short: "语篇", desc: "40 篇短文与上外精读中英逐句对照", juniorDesc: "精选短文中英逐句对照与点词即译" },
    writing:      { label: "写作素材", short: "写作", desc: "高频应用文模板、万能句型库与高考真题范文", juniorDesc: "常用应用文模板、实用句型与高分范文" },
  };

  const STAGE_LABEL = { senior: "高中 / 高考", junior: "初中 / 中考", all: "通识" };
  const PEN_LABEL = { yellow: "重点", green: "熟词新义", blue: "好句搭配", pink: "易错提醒" };
  const AVATAR_COLORS = ["#2b6cb0", "#05893e", "#b462b4", "#ce6234", "#009a97", "#4f46e5"];

  // ── 个人可选蓝色系立体动态表头预设（仅保留鲲鹏 / 菜鸡 / 静水 3 种，按学习档案持久化并跨端同步） ──
  const HERO_BANNER_PRESETS = [
    {
      id: "kunpeng",
      name: "鲲鹏扶摇蓝",
      tag: "海天澄蓝 · 浮雕御风",
      defaultSlogan: "鲲鹏扶摇而上三万里",
      sub: "乘风而起 · 每一张微卡都在蓄力",
    },
    {
      id: "underdog",
      name: "逆袭冲锋蓝",
      tag: "电光星蓝 · 冲关跃动",
      defaultSlogan: "菜鸡冲关大逆袭",
      sub: "每天攻克一小关 · 稳步反超一路通关",
    },
    {
      id: "glacier",
      name: "冰川静水蓝",
      tag: "清透冰蓝 · 柔和涟漪",
      defaultSlogan: "静水深流 · 稳拿高分",
      sub: "心无旁骛 · 把每个知识点刻进长期记忆",
    },
  ];
  const HERO_BANNER_MAP = Object.fromEntries(HERO_BANNER_PRESETS.map((p) => [p.id, p]));
  const HERO_QUICK_SLOGANS = [
    "鲲鹏扶摇而上三万里",
    "菜鸡冲关大逆袭",
    "静水深流 · 稳拿高分",
  ];

  const state = {
    account: null,
    csrfToken: "",
    boot: null,
    tab: "today",
    libSub: "modules", // "modules" | "sources" | "dedup"
    profileMenuOpen: false,

    // 专注微卡状态
    focusMode: null, // null | "pack" | "blitz"
    session: null,
    cardRevealed: false,
    cardShownAt: 0,
    packJustDone: null,
    isSubmittingGrade: false,

    // 60 秒闪电快刷状态
    blitz: null,
    blitzTimer: null,
    blitzNextTimer: null,

    // 进度页数据缓存
    annData: null,

    // 模块浏览查询状态
    modQuery: { facet: "vocab", group: "", state: "", q: "", page: 1 },
    modData: null,
    activeReadingId: null,
    kpSpotlightEnabled: (() => {
      try {
        return localStorage.getItem("zx_kp_spotlight") !== "0";
      } catch (_) {
        return true;
      }
    })(),
    activeKpId: null,

    // 原始资料库查询状态（默认聚焦上海高考复习与名校模考，可随时切回全部来源）
    srcQuery: { source_org: "上海高考复习与名校模考", doc_type: "", exam_year: "", stage: "", is_integrated: "", min_stars: "", source_id: "", q: "", page: 1 },
    srcData: null,

    // 文档查重工作台状态
    dedupQuery: { kind: "exact_binary", source_org: "", q: "", page: 1 },
    dedupData: null,
    dedupAutoPicked: false,
    dedupMode: "db_only", // "db_only" | "trash_file"
    dedupKeepChoice: {},  // { [group_id]: source_id }
    dedupScanning: false,
    pendingUploadPayload: null,

    // 当前划词标注上下文
    selectionCtx: null, // { text, kp_id, source_id, context_title }

    // 异步请求序列号（防止切换孩子/切 Tab/快速翻页时旧请求覆盖新状态）
    reqSeq: { boot: 0, side: 0, ann: 0, mod: 0, src: 0, dedup: 0, kp: 0, preview: 0, dict: 0 },
    isComposingSearch: false,

    // 学完即练与 25 题分组随堂小测状态
    recentLearnedIds: [],
    quiz: null, // { title, questions, index, answers, finished, mode, submitting }
  };

  // ── 工具函数 ─────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg, durationMs) {
    const el = $("#toast");
    if (!el) return;
    const text = String(msg || "");
    el.textContent = text;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    const ms = durationMs || (text.length > 26 ? 4200 : 2600);
    toastTimer = setTimeout(() => el.classList.add("hidden"), ms);
  }

  function currentAccount() {
    return state.account || (state.boot && state.boot.account) || null;
  }

  function isSuperAdmin() {
    const acc = currentAccount();
    return Boolean(acc && acc.is_admin);
  }

  function canManageSourceItem(src) {
    const acc = currentAccount();
    if (!acc || !src) return false;
    if (acc.is_admin) return true;
    return src.visibility === "private" && src.owner_account_id === acc.id;
  }

  function canRateSourceItem(src) {
    const acc = currentAccount();
    if (!acc || !src) return false;
    if (acc.is_admin) return true;
    if (src.visibility === "private") return src.owner_account_id === acc.id;
    return Boolean(acc.can_rate);
  }

  function canBatchRateSources() {
    const acc = currentAccount();
    return Boolean(acc && (acc.is_admin || acc.can_rate));
  }

  function renderReadOnlyStarsHtml(rating) {
    const cur = Math.max(0, Math.min(5, Number(rating || 0)));
    if (!cur) return '<span class="star-readonly-none">未评级</span>';
    return `<span class="star-readonly" title="${cur} 星资料">${"★".repeat(cur)}${"☆".repeat(5 - cur)}</span>`;
  }

  async function api(url, opts = {}) {
    const method = (opts.method || "GET").toUpperCase();
    const cfg = { method, credentials: "same-origin", headers: {} };
    if (method !== "GET" && method !== "HEAD" && state.csrfToken) {
      cfg.headers["X-CSRF-Token"] = state.csrfToken;
    }
    if (opts.body !== undefined) {
      cfg.headers["Content-Type"] = "application/json";
      cfg.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, cfg);
    const data = await res.json().catch(() => ({ ok: false, error: "响应解析失败" }));
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      clearAllSensitiveSessionState();
      if (window.ZXAuth && window.ZXAuth.showAuthGate) {
        window.ZXAuth.showAuthGate("登录状态已失效，请重新登录");
      }
      throw new Error(data.error || "请先登录账号");
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function activePid() {
    return state.boot && state.boot.active_profile ? state.boot.active_profile.id : "";
  }

  function formatMinutes(sec) {
    const s = Number(sec || 0);
    if (s < 60) return `${s} 秒`;
    return `${Math.round(s / 60)} 分钟`;
  }

  function shortDay(iso) {
    if (!iso || iso.length < 10) return iso || "";
    return iso.slice(5);
  }

  function formatSourceRef(ref) {
    if (!ref) return "";
    if (typeof ref === "string") return ref;
    const org = ref.org || ref.source_org || "";
    const title = ref.short_title || ref.display_name || ref.title || ref.file_name || ref.file || ref.book || "";
    if (org && title) return `${org} · ${title}`;
    return title || org || "";
  }

  /**
   * 渲染资料的 1-5 星可点击评级条（点击当前星级可清零，供列表行与预览弹窗复用）。
   */
  function renderStarPickerHtml(sourceId, rating, compact = false) {
    const cur = Math.max(0, Math.min(5, Number(rating || 0)));
    const btns = [1, 2, 3, 4, 5].map((lv) => {
      const lit = lv <= cur;
      const nextVal = lv === cur ? 0 : lv;
      const title = lv === cur ? `当前 ${cur} 星，点击取消评级` : `评为 ${lv} 星高质量资料`;
      return `<button class="star-btn ${lit ? "is-lit" : ""}" data-action="rate-source" data-id="${sourceId}" data-rating="${nextVal}" type="button" title="${title}" aria-label="${title}">★</button>`;
    }).join("");
    return `<span class="star-picker ${compact ? "is-compact" : ""}" data-star-sid="${sourceId}" data-cur-star="${cur}" role="group" aria-label="资料星级">${btns}</span>`;
  }

  /**
   * 将知识点的出处数组渲染为可点击的来源链接，支持从任意子模块/微卡一键预览原件或跳回资料库。
   */
  function renderSourceRefsHtml(refs, opts = {}) {
    const list = Array.isArray(refs) ? refs : [];
    if (!list.length) return "";
    const limit = opts.limit || 2;
    const prefix = opts.prefix || "出处：";
    const shown = list.slice(0, limit);
    const itemsHtml = shown.map((ref) => {
      const label = formatSourceRef(ref);
      if (!label) return "";
      const sid = ref && typeof ref === "object" ? Number(ref.source_id || 0) : 0;
      const org = ref && typeof ref === "object" ? String(ref.org || ref.source_org || "") : "";
      const accessible = !(ref && typeof ref === "object" && ref.accessible === false);
      if (sid > 0 && accessible) {
        return `<button class="ref-jump-link" data-action="preview-source" data-id="${sid}" data-org="${esc(org)}" type="button" title="点击预览该原始资料并可打星或定位到资料库">${esc(label)}</button>`;
      }
      if (sid > 0 && !accessible) {
        const lockTip = org ? `该原件属于「${org}」，当前账号分区未开放原件预览` : "当前账号分区未开放该原件预览";
        return `<button class="ref-locked-tag" data-action="locked-source-tip" data-org="${esc(org)}" type="button" title="${esc(lockTip)}">${esc(label)}（未授权原件）</button>`;
      }
      return `<span>${esc(label)}</span>`;
    }).filter(Boolean).join('<span class="ref-sep">；</span>');
    if (!itemsHtml) return "";
    const more = list.length > limit ? `<span class="ref-more"> 等 ${list.length} 处</span>` : "";
    if (opts.inlineSpan) {
      return `<span>${esc(prefix)}${itemsHtml}${more}</span>`;
    }
    return `<div class="inline-refs">${esc(prefix)}${itemsHtml}${more}</div>`;
  }

  function highlightKeywordSafe(rawText, kwRe) {
    const s = String(rawText || "");
    if (!kwRe) return esc(s);
    kwRe.lastIndex = 0;
    let out = "";
    let last = 0;
    let m;
    while ((m = kwRe.exec(s)) !== null) {
      if (m.index > last) out += esc(s.slice(last, m.index));
      out += `<mark class="bi-key">${esc(m[0])}</mark>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (last < s.length) out += esc(s.slice(last));
    return out;
  }

  function renderExamplesHtml(examples, keyword = "") {
    if (!Array.isArray(examples) || !examples.length) return "";
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const cleanKw = String(keyword || "").replace(/[^A-Za-z0-9\s'-]/g, "").trim();
    const kwRe = cleanKw.length >= 2 ? new RegExp(`\\b(${escRe(cleanKw)}[a-z]*)\\b`, "gi") : null;
    return examples.map((ex) => {
      if (typeof ex === "string") return `<div class="inline-ex-row">${esc(ex)}</div>`;
      const enRaw = ex.en || ex.e || ex.text || "";
      const zh = ex.zh || ex.c || "";
      // 先在原文分词匹配再逐段转义，避免命中 &amp;/&quot; 等 HTML 实体
      const enHtml = enRaw
        ? (kwRe ? highlightKeywordSafe(enRaw, kwRe) : highlightBilingualEn(enRaw))
        : "";
      return `
        <div class="inline-ex-row">
          ${enHtml ? `<div class="inline-ex-en">${enHtml}<button class="bi-speak-btn" data-action="speak-card" data-text="${esc(enRaw)}" type="button" title="朗读例句">读</button></div>` : ""}
          ${zh ? `<div class="inline-ex-zh">${esc(zh)}</div>` : ""}
        </div>
      `;
    }).join("");
  }

  function renderNotesText(detail) {
    if (!detail) return "";
    if (Array.isArray(detail.notes) && detail.notes.length) return detail.notes.join("\n");
    const v = detail.tip || detail.note || detail.analysis || "";
    if (Array.isArray(v)) return v.map((x) => String(x || "").trim()).filter(Boolean).join("\n");
    return String(v || "");
  }

  // ── 通用学习文本语义高亮器（安全单遍分词：标签 / 术语荧光 / 流程箭头 / 英文词片 / 括号退后 / 警示强调） ──
  function classifyTagTone(tagText) {
    const t = String(tagText || "");
    if (/注意|提醒|易错|误区|指津|点睛|陷阱|叮嘱/.test(t)) return "warn";
    if (/方法|技巧|步骤|攻略|模板|思路|口诀|视角|策略/.test(t)) return "method";
    if (/答案|解析|详解|导语|印证|例题/.test(t)) return "detail";
    return "trait";
  }

  /**
   * 对纯学习正文做安全语义高亮（先词法切片再逐段 esc，绝不产生未转义 HTML，且保持英文词完整文本节点以兼容点词即译）。
   */
  function highlightStudyTextHtml(rawText, opts = {}) {
    const s = String(rawText || "");
    if (!s) return "";
    const suppressLeadLabel = Boolean(opts.suppressLeadLabel);
    const tokenRe = new RegExp(
      [
        // 1. 方括号/书名标签：【题型特点】 / [名师指津]
        "([\\[【][^\\]】]{1,14}[\\]】])",
        // 2. 流程推演箭头链：提出问题→分析问题→解决问题 / 提出问题——解决问题
        "([\\u4e00-\\u9fffA-Za-z]{2,10}(?:(?:→|⇒|->|——)[\\u4e00-\\u9fffA-Za-z]{2,10})+)",
        // 3. 中文双引号核心术语：“大环境” / “本本主义”
        "(“[^”]{2,18}”)",
        // 4. 含中文的括号补充解释：(作者的观点，也就是被证明的对象)
        "([（(][^()（）]{4,80}[）)])",
        // 5. 英文标志词/短语串（排除词性缩写 n./vt./vi./adj./adv./prep./conj./pron./num./art./aux./int.，避免把词性拆裂成蓝色药丸）
        "((?<![A-Za-z])[A-Za-z][A-Za-z'’\\-/_]*(?:(?:\\s+|\\s*[,，/]\\s*)[A-Za-z][A-Za-z'’\\-/_]*)*(?![A-Za-z])(?!\\.))",
        // 6. 高考高频警示词（暖琥珀加粗）
        "(切不可|不可断章取义|切忌|千万不要|不要急于|谨防|务必|一定要|永远把|易错点|高频陷阱|陷阱)",
        // 7. 核心策略术语（克制着重）
        "(解题原则|关键句|主旨大意|上下文语境|同义替换|同义归纳|语篇关联词|语篇标志词|逻辑关系|文章主线)",
      ].join("|"),
      "g"
    );

    let out = "";
    let last = 0;
    let m;
    while ((m = tokenRe.exec(s)) !== null) {
      if (m.index > last) {
        out += esc(s.slice(last, m.index));
      }
      const full = m[0];
      if (m[1]) {
        const tone = classifyTagTone(full);
        out += `<span class="sk-tag sk-tone-${tone}">${esc(full)}</span>`;
      } else if (m[2]) {
        const parts = full.split(/(→|⇒|->|——)/);
        out += `<span class="sk-hl-chain">${parts.map((p) => (
          /^(?:→|⇒|->|——)$/.test(p)
            ? `<span class="sk-hl-arrow">${esc(p === "->" ? "→" : p)}</span>`
            : `<span class="sk-hl-node">${esc(p)}</span>`
        )).join("")}</span>`;
      } else if (m[3]) {
        out += `<mark class="sk-hl-term">${esc(full)}</mark>`;
      } else if (m[4]) {
        // 仅对含中文的解释性括号做柔灰退后，避免把纯英文缩写/选项如 (A) 弱化
        if (/[\u4e00-\u9fff]{2,}/.test(full)) {
          out += `<span class="sk-hl-paren">${esc(full)}</span>`;
        } else {
          out += esc(full);
        }
      } else if (m[5]) {
        // 单字母非选项跳过，至少 2 个字母的词或短语才渲染英文词片
        const letters = (full.match(/[A-Za-z]/g) || []).length;
        if (letters >= 2) {
          out += `<span class="sk-hl-en">${esc(full)}</span>`;
        } else {
          out += esc(full);
        }
      } else if (m[6]) {
        out += `<strong class="sk-hl-warn">${esc(full)}</strong>`;
      } else if (m[7]) {
        out += `<strong class="sk-hl-key">${esc(full)}</strong>`;
      } else {
        out += esc(full);
      }
      last = m.index + full.length;
      if (full.length === 0) break;
    }
    if (last < s.length) out += esc(s.slice(last));

    // 行首中文引导前缀（如「表示逻辑关系的：」「常见的命题方式有：」「句意为：」）加粗区分
    if (!suppressLeadLabel && /^[\u4e00-\u9fff0-9A-Za-z、/·（）()]{2,16}[：:]/.test(s)) {
      out = out.replace(/^([^<：:]{2,18}[：:])/, '<strong class="sk-lead-prefix">$1</strong>');
    }
    return out;
  }

  /**
   * 拆分单段文本中挤在同一行的内联子项，如 "(1)表示逻辑关系的：...；(2)表示改变话题的：...；(3)..."
   */
  function splitInlineSubItems(text) {
    const s = String(text || "").trim();
    if (!s) return null;
    const matches = [...s.matchAll(/[（(](\d{1,2})[）)]/g)];
    if (matches.length < 2) return null;
    // 要求编号大致连续（1, 2...）避免误切普通括号
    if (Number(matches[0][1]) !== 1) return null;
    const intro = s.slice(0, matches[0].index).trim();
    const subs = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : s.length;
      const body = s.slice(start, end).trim().replace(/[；;]+$/, "");
      if (body) subs.push({ num: matches[i][1], text: body });
    }
    return subs.length >= 2 ? { intro, subs } : null;
  }

  /**
   * 解析扁平规则/攻略数组为多层结构化板块（分节 -> 总纲 / 编号步骤卡+配对解释 / 名师提醒卡 / 英文例句 / 紧凑词目网格）。
   */
  function parseStructuredRules(rawRules) {
    const lines = (Array.isArray(rawRules) ? rawRules : [])
      .map((x) => String(x || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (!lines.length) return [];

    const sections = [];
    let curSec = null;
    const ensureSec = (badge = "", title = "", tone = "trait") => {
      if (!curSec) {
        curSec = { badge, title, tone, items: [] };
        sections.push(curSec);
      }
      return curSec;
    };
    const startSec = (badge, title, tone) => {
      curSec = { badge, title, tone, items: [] };
      sections.push(curSec);
      return curSec;
    };

    const isMajorSecHeader = (ln) => {
      // 【题型特点】 / 【方法技巧】 / 【考点梳理】等
      let m = ln.match(/^【(题型特点|方法技巧|考点梳理|考点精讲|答题模板|思维导图|解题步骤|解题策略|规律总结|核心考点)】[：:\s]*(.*)$/);
      if (m) {
        const tag = m[1];
        const rest = (m[2] || "").trim();
        return { badge: tag, title: rest, tone: classifyTagTone(tag) };
      }
      // ㈠细节理解题常见设问方式 / ㈡细节理解题正确选项的特征
      m = ln.match(/^([㈠㈡㈢㈣㈤㈥㈦㈧㈨㈩])\s*(.{2,32})$/);
      if (m) {
        const rest = m[2].trim();
        return { badge: m[1], title: rest, tone: classifyTagTone(rest) };
      }
      // 一．xxx / 二、xxx（短小节标题）
      m = ln.match(/^([一二三四五六七八九十]+)[、.．]\s*(.{2,36})$/);
      if (m && !/[。！？]$/.test(ln)) {
        const rest = m[2].trim();
        return { badge: m[1], title: rest, tone: classifyTagTone(rest) };
      }
      // 短分组技巧标题，如 语法填空解题“三定向” / 短文改错解题“3视角” / “3视角”巧解语法填空题
      if (ln.length >= 6 && ln.length <= 28 && !/[。！？；：:]$/.test(ln) && !/^\d|^[(（①②③④⑤⑥⑦⑧⑨⑩]/.test(ln)
          && /(?:解题|视角|定向|攻略|技巧|规律|方法|原则|模板|辨析)/.test(ln)) {
        return { badge: "方法聚焦", title: ln, tone: "method" };
      }
      return null;
    };

    const isCalloutLine = (ln) => {
      let m = ln.match(/^[\[【](名师指津|特别提醒|特别注意|名师点睛|易错提醒|避坑指南|考场提醒|注意|提示)[\]】][：:\s]*(.*)$/);
      if (m) return { badge: m[1], text: (m[2] || "").trim() };
      m = ln.match(/^(叮嘱考生|特别注意|易错提醒|注意|提示)[：:]\s*(.+)$/);
      if (m) return { badge: m[1], text: m[2].trim() };
      return null;
    };

    const isStepLine = (ln) => {
      // 第一步 xxx / 第二步 xxx
      let m = ln.match(/^(第[一二三四五六七八九十]+步)[：:\s、.．]*(.+)$/);
      if (m) return { kind: "step", rawNum: m[1], numVal: null, isChineseStep: true, text: m[2].trim() };
      // 1. xxx / 1．xxx / 1、xxx
      m = ln.match(/^(\d{1,2})\s*[.．、]\s*(.+)$/);
      if (m) return { kind: "step", rawNum: m[1], numVal: Number(m[1]), isChineseStep: false, text: m[2].trim() };
      // ① xxx
      m = ln.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*(.+)$/);
      if (m) {
        const cMap = "①②③④⑤⑥⑦⑧⑨⑩";
        return { kind: "step", rawNum: String(cMap.indexOf(m[1]) + 1), numVal: cMap.indexOf(m[1]) + 1, isChineseStep: false, text: m[2].trim() };
      }
      return null;
    };

    const isSubNumberLine = (ln) => {
      const m = ln.match(/^[（(](\d{1,2})[）)]\s*(.+)$/);
      return m ? { num: m[1], text: m[2].trim() } : null;
    };

    const isCompactEnumLine = (ln) => {
      const m = ln.match(/^[（(]([一二三四五六七八九十]+)[）)]\s*(.{1,34})$/);
      return m ? { badge: m[1], text: m[2].trim() } : null;
    };

    const isPureEnglishLine = (ln) => {
      const en = (ln.match(/[A-Za-z]/g) || []).length;
      const zh = (ln.match(/[\u4e00-\u9fff]/g) || []).length;
      return en >= 8 && (zh === 0 || en > zh * 2.2) && !/^\d+[.．]/.test(ln);
    };

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];

      // 1) 检测连续并列词目如 (一)can, could / (二)may, might ... 归为紧凑芯片组
      const compFirst = isCompactEnumLine(ln);
      if (compFirst && i + 1 < lines.length && isCompactEnumLine(lines[i + 1])) {
        const sec = ensureSec();
        const chips = [compFirst];
        while (i + 1 < lines.length) {
          const nxt = isCompactEnumLine(lines[i + 1]);
          if (!nxt) break;
          chips.push(nxt);
          i++;
        }
        sec.items.push({ type: "chips", chips });
        continue;
      }

      // 2) 分节头
      const secH = isMajorSecHeader(ln);
      if (secH) {
        startSec(secH.badge, secH.title, secH.tone);
        continue;
      }

      // 3) 名师提醒 / 易错警示盒
      const callout = isCalloutLine(ln);
      if (callout) {
        const sec = ensureSec();
        let body = callout.text;
        // 如果标签单独成行，自动吸纳下一行说明
        if (!body && i + 1 < lines.length && !isMajorSecHeader(lines[i + 1]) && !isStepLine(lines[i + 1])) {
          body = lines[++i];
        }
        sec.items.push({ type: "callout", badge: callout.badge, text: body || callout.badge });
        continue;
      }

      // 4) 带编号步骤 / 要点卡（自动合并紧随其后的无编号解释段与子项）
      const st = isStepLine(ln);
      if (st) {
        const sec = ensureSec();
        let title = "";
        let descs = [];
        let subs = [];

        // 如果行首紧跟 "(1)..." 形式，直接拆成子项
        const inlineSub = splitInlineSubItems(st.text);
        const leadingSub = !inlineSub ? isSubNumberLine(st.text) : null;

        // 判断这一条自身是「纯短标题」还是「短词条。完整解释」还是「完整要点句」
        const looksLikeStepTitle = (
          st.isChineseStep ||
          (st.text.length <= 42 && !/[。！？]$/.test(st.text) && !leadingSub && !inlineSub)
        );

        if (looksLikeStepTitle) {
          title = st.text;
          // 吸收紧跟的无编号解释段落、子编号行或内联子项（最多吸纳 3 行）
          let absorbed = 0;
          while (i + 1 < lines.length && absorbed < 4) {
            const nxt = lines[i + 1];
            if (isMajorSecHeader(nxt) || isStepLine(nxt) || isCalloutLine(nxt) || isCompactEnumLine(nxt)) break;
            const inl = splitInlineSubItems(nxt);
            if (inl) {
              if (inl.intro) descs.push(inl.intro);
              subs.push(...inl.subs);
              i++;
              absorbed++;
              continue;
            }
            const subM = isSubNumberLine(nxt);
            if (subM) {
              subs.push(subM);
              i++;
              absorbed++;
              continue;
            }
            // 若前一行本身以冒号结尾，或当前是步骤标题的第一段解释，归入本步骤
            if (absorbed === 0 || (descs.length > 0 && /[：:]$/.test(descs[descs.length - 1])) || isPureEnglishLine(nxt)) {
              descs.push(nxt);
              i++;
              absorbed++;
              continue;
            }
            break;
          }
        } else if (leadingSub) {
          subs.push(leadingSub);
          while (i + 1 < lines.length) {
            const nxt = lines[i + 1];
            if (isMajorSecHeader(nxt) || isStepLine(nxt) || isCalloutLine(nxt)) break;
            const sm = isSubNumberLine(nxt);
            if (sm) {
              subs.push(sm);
              i++;
              continue;
            }
            if (!isStepLine(nxt) && nxt.length <= 80) {
              descs.push(nxt);
              i++;
              continue;
            }
            break;
          }
        } else if (inlineSub) {
          if (inlineSub.intro) title = inlineSub.intro;
          subs.push(...inlineSub.subs);
        } else {
          // 识别「短词条。后续解释」或「短词条：后续解释」，如「同义替换。对原文句子中的关键词...」
          const leadM = st.text.match(/^([^。！？：:]{2,18})([。：:])\s*(.{10,})$/);
          const isVerbColon = leadM && (leadM[2] === "：" || leadM[2] === ":") && /[为有是如指称]$/.test(leadM[1].trim());
          if (leadM && !/，/.test(leadM[1]) && !isVerbColon) {
            title = leadM[1].trim();
            descs.push(leadM[3].trim());
          } else {
            descs.push(st.text);
          }
          // 紧随的 (1)(2) 子项也收进来（优先拆同行多子项）
          while (i + 1 < lines.length) {
            const inlNext = splitInlineSubItems(lines[i + 1]);
            if (inlNext) {
              if (inlNext.intro) descs.push(inlNext.intro);
              subs.push(...inlNext.subs);
              i++;
              continue;
            }
            const sm = isSubNumberLine(lines[i + 1]);
            if (!sm) break;
            subs.push(sm);
            i++;
          }
        }

        sec.items.push({
          type: "step",
          rawNum: st.rawNum,
          numVal: st.numVal,
          isChineseStep: st.isChineseStep,
          title,
          descs,
          subs,
        });
        continue;
      }

      // 5) 独立子编号 (1) / (2)（先拆同行多子项，再匹配单条子编号）
      const inlSolo = splitInlineSubItems(ln);
      if (inlSolo) {
        const sec = ensureSec();
        if (inlSolo.intro) sec.items.push({ type: "lead", text: inlSolo.intro });
        inlSolo.subs.forEach((sb) => {
          sec.items.push({ type: "step", rawNum: sb.num, numVal: Number(sb.num), isChineseStep: false, title: "", descs: [sb.text], subs: [], isSubStep: true });
        });
        continue;
      }
      const subSolo = isSubNumberLine(ln);
      if (subSolo) {
        const sec = ensureSec();
        sec.items.push({
          type: "step",
          rawNum: subSolo.num,
          numVal: Number(subSolo.num),
          isChineseStep: false,
          title: "",
          descs: [subSolo.text],
          subs: [],
          isSubStep: true,
        });
        continue;
      }

      // 6) 纯英文例句/短语
      if (isPureEnglishLine(ln)) {
        const sec = ensureSec();
        sec.items.push({ type: "example", text: ln });
        continue;
      }

      // 7) 导语/总纲句（以冒号结尾，或位于分节最前且下一条是编号步骤，或是完整长原则句）
      const sec = ensureSec();
      const nextIsStep = i + 1 < lines.length && Boolean(isStepLine(lines[i + 1]) || isSubNumberLine(lines[i + 1]));
      if (/[：:]$/.test(ln) || (sec.items.length === 0 && nextIsStep)) {
        sec.items.push({ type: "lead", text: ln });
        continue;
      }

      // 8) 短独立小标题（无句末标点且下一行是正文说明，如「结合上下文」）
      if (ln.length <= 24 && !/[。！？；]$/.test(ln) && i + 1 < lines.length && !isMajorSecHeader(lines[i + 1]) && !isStepLine(lines[i + 1])) {
        const desc = lines[++i];
        sec.items.push({ type: "step", rawNum: "要点", numVal: null, isChineseStep: true, title: ln, descs: [desc], subs: [] });
        continue;
      }

      // 9) 普通独立说明段
      const inlPara = splitInlineSubItems(ln);
      if (inlPara) {
        if (inlPara.intro) sec.items.push({ type: "lead", text: inlPara.intro });
        inlPara.subs.forEach((sb) => {
          sec.items.push({ type: "step", rawNum: sb.num, numVal: Number(sb.num), isChineseStep: false, title: "", descs: [sb.text], subs: [], isSubStep: true });
        });
      } else {
        sec.items.push({ type: "para", text: ln });
      }
    }

    // 合并连续嵌套的空壳分节（如【题型特点】后紧跟「㈠...」），避免渲染无正文空卡片
    const compactSecs = [];
    let pendingParent = null;
    sections.forEach((sec) => {
      if (!sec.items.length) {
        // 优先保留语义最明确的大节标签（如「题型特点」「方法技巧」），丢弃无内容的次级空项
        if (!pendingParent || /^(题型特点|方法技巧|考点梳理|考点精讲|答题模板|解题步骤|解题策略|规律总结|核心考点)$/.test(sec.badge)) {
          pendingParent = sec;
        }
        return;
      }
      if (pendingParent) {
        if (/^[㈠㈡㈢㈣㈤㈥㈦㈧㈨㈩一二三四五六七八九十]$/.test(sec.badge || "")) {
          const subLabel = `${sec.badge} ${sec.title || ""}`.trim();
          sec.badge = pendingParent.badge || sec.badge;
          sec.title = pendingParent.title ? `${pendingParent.title} · ${subLabel}` : subLabel;
          sec.tone = pendingParent.tone || sec.tone;
        } else if (!sec.badge) {
          sec.badge = pendingParent.badge;
          sec.title = sec.title || pendingParent.title;
          sec.tone = pendingParent.tone || sec.tone;
        }
        pendingParent = null;
      }
      compactSecs.push(sec);
    });

    // 规范化每节内纯数字步骤序号：若一节内首条因原讲义漏印从 2 起连续编号（如 2,3,4），自动平滑顺排为 1,2,3
    compactSecs.forEach((sec) => {
      const numSteps = sec.items.filter((x) => x.type === "step" && !x.isChineseStep && !x.isSubStep && Number.isInteger(x.numVal) && x.numVal <= 10);
      if (numSteps.length >= 2 && numSteps[0].numVal > 1) {
        const isConsecutive = numSteps.every((st, idx) => idx === 0 || st.numVal === numSteps[idx - 1].numVal + 1);
        if (isConsecutive) {
          numSteps.forEach((st, idx) => { st.displayNum = String(idx + 1); });
        }
      }
    });

    return compactSecs;
  }

  function renderStructuredRulesHtml(rules, opts = {}) {
    const sections = parseStructuredRules(rules);
    if (!sections.length) return { html: "", sectionCount: 0, itemCount: 0 };

    const compact = Boolean(opts.compact);
    let itemCount = 0;

    const renderItemHtml = (item, secTone) => {
      itemCount++;
      if (item.type === "lead") {
        return `<div class="sk-lead sk-tone-${secTone}">${highlightStudyTextHtml(item.text)}</div>`;
      }
      if (item.type === "callout") {
        return `
          <div class="sk-callout">
            <span class="sk-callout-badge">${esc(item.badge)}</span>
            <div class="sk-callout-text">${highlightStudyTextHtml(item.text)}</div>
          </div>
        `;
      }
      if (item.type === "example") {
        return `<div class="sk-example">${highlightStudyTextHtml(item.text, { suppressLeadLabel: true })}</div>`;
      }
      if (item.type === "chips") {
        return `
          <div class="sk-chip-grid">
            ${item.chips.map((c) => `
              <div class="sk-chip-item">
                <span class="sk-chip-idx">${esc(c.badge)}</span>
                <span class="sk-chip-val">${highlightStudyTextHtml(c.text, { suppressLeadLabel: true })}</span>
              </div>
            `).join("")}
          </div>
        `;
      }
      if (item.type === "step") {
        const numLabel = item.displayNum || item.rawNum;
        const badgeCls = item.isChineseStep ? "sk-step-num is-pill" : (item.isSubStep ? "sk-step-num is-sub" : "sk-step-num");
        const titleHtml = item.title
          ? `<div class="sk-step-title">${highlightStudyTextHtml(item.title, { suppressLeadLabel: true })}</div>`
          : "";
        const descsHtml = (item.descs || []).length
          ? `<div class="sk-step-descs">${item.descs.map((d) => `<p class="sk-step-desc">${highlightStudyTextHtml(d)}</p>`).join("")}</div>`
          : "";
        const subsHtml = (item.subs || []).length
          ? `
            <div class="sk-sub-list">
              ${item.subs.map((sb) => `
                <div class="sk-sub-item">
                  <span class="sk-sub-idx tabular">(${esc(sb.num)})</span>
                  <div class="sk-sub-body">${highlightStudyTextHtml(sb.text)}</div>
                </div>
              `).join("")}
            </div>
          `
          : "";
        return `
          <div class="sk-step sk-tone-${secTone} ${item.title ? "has-title" : ""}">
            <span class="${badgeCls} tabular">${esc(numLabel)}</span>
            <div class="sk-step-content">
              ${titleHtml}
              ${descsHtml}
              ${subsHtml}
            </div>
          </div>
        `;
      }
      return `<p class="sk-para">${highlightStudyTextHtml(item.text)}</p>`;
    };

    const namedSecs = sections.filter((s) => s.badge || s.title).length;
    const html = `
      <div class="sk-doc ${compact ? "is-compact" : ""}">
        ${sections.map((sec) => {
          const hasHead = Boolean(sec.badge || sec.title);
          const tone = sec.tone || "trait";
          return `
            <section class="sk-sec ${hasHead ? `sk-sec-boxed sk-tone-${tone}` : ""}">
              ${hasHead ? `
                <div class="sk-sec-head">
                  ${sec.badge ? `<span class="sk-sec-badge sk-tone-${tone}">${esc(sec.badge)}</span>` : ""}
                  ${sec.title ? `<strong class="sk-sec-title">${highlightStudyTextHtml(sec.title, { suppressLeadLabel: true })}</strong>` : ""}
                </div>
              ` : ""}
              <div class="sk-sec-body">
                ${sec.items.map((it) => renderItemHtml(it, tone)).join("")}
              </div>
            </section>
          `;
        }).join("")}
      </div>
    `;
    return { html, sectionCount: namedSecs, itemCount };
  }

  /**
   * 将词汇/词组/长句的 detail.notes（可能是多行或含 1. 2. 的注意事项）渲染为结构化间距高亮块。
   * 当传入 ctx（卡片上下文）时，自动过滤掉与卡片标题、题干 summary、例句英文/中文或出处栏完全重复的冗余行。
   */
  function renderStructuredNotesHtml(detail, ctx) {
    const raw = String(renderNotesText(detail) || "");
    if (!raw.trim()) return "";
    const normCmp = (v) => String(v || "").replace(/[\s，。；：、！？,.!?;:'"“”‘’()（）\[\]【】|｜\-—–]+/g, "").toLowerCase();
    const shownPool = [];
    if (ctx) {
      if (ctx.title) shownPool.push(normCmp(ctx.title));
      if (ctx.summary) shownPool.push(normCmp(ctx.summary));
      if (ctx.subtitle) shownPool.push(normCmp(ctx.subtitle));
      (ctx.examples || []).forEach((ex) => {
        if (ex && ex.e) shownPool.push(normCmp(ex.e));
        if (ex && ex.z) shownPool.push(normCmp(ex.z));
      });
      (ctx.refs || []).forEach((rf) => {
        if (rf && rf.title) shownPool.push(normCmp(rf.title));
        if (rf && rf.short_title) shownPool.push(normCmp(rf.short_title));
      });
    }
    const isRedundantLine = (line) => {
      if (!ctx) return false;
      const m = line.match(/^(来源试卷|指定关键词\/句型|指定提示词|中文原句|参考英文译文|参考译文|英文译文)[：:]\s*(.+)$/);
      if (!m) return false;
      const label = m[1];
      const val = normCmp(m[2]);
      if (!val) return true;
      if (label === "来源试卷") {
        // 卡片底部或副标题已有出处时直接省略
        return shownPool.some((p) => p && (p.includes(val) || val.includes(p) || (val.length >= 6 && p.includes(val.slice(0, 6)))));
      }
      return shownPool.some((p) => p && (p === val || p.includes(val) || (val.length >= 8 && val.includes(p) && p.length >= 8)));
    };
    // 兼容单条字符串内拼接的 "1. xxx 2. xxx" 拆分
    const lines = [];
    raw.split(/\n+/).forEach((ln) => {
      const s = ln.trim();
      if (!s || isRedundantLine(s)) return;
      const parts = s.split(/(?=(?:^|\s)[1-9][.．、]\s*[\u4e00-\u9fff])/).map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) lines.push(...parts.filter((p) => !isRedundantLine(p)));
      else lines.push(s);
    });
    if (!lines.length) return "";
    const parsed = renderStructuredRulesHtml(lines, { compact: true });
    return `<div class="inline-notes sk-notes-wrap" data-annotatable="1">${parsed.html}</div>`;
  }

  // ── 长难句拆短句：按原文顺序标注修饰成分并逐段拆解 ──
  function parseLongSentMods(modifiers) {
    if (!Array.isArray(modifiers)) return [];
    return modifiers.map((raw, idx) => {
      const text = String(raw || "").trim();
      const m = text.match(/^(.*?)\s*[—–]\s*(.+)$/);
      return {
        idx: idx + 1,
        frag: m ? m[1].trim() : text,
        role: m ? m[2].trim() : "修饰/从句成分",
      };
    }).filter((x) => x.frag);
  }

  function findFragRangeInSentence(sentence, frag) {
    const s = String(sentence || "");
    const f = String(frag || "").trim();
    if (!s || !f) return null;

    // 1. 直接精确匹配（大小写敏感优先，再退化不敏感）
    let pos = s.indexOf(f);
    if (pos >= 0) return { start: pos, end: pos + f.length, exact: true };
    pos = s.toLowerCase().indexOf(f.toLowerCase());
    if (pos >= 0) return { start: pos, end: pos + f.length, exact: true };

    // 2. 含省略号的框式或截断修饰（如 "whose parents are so busy with their work that ..."）
    if (/\.{3}|…/.test(f)) {
      const parts = f.split(/\s*(?:\.{3}|…)\s*/).map((p) => p.trim()).filter((p) => p.length >= 2);
      if (parts.length === 1) {
        const p = s.toLowerCase().indexOf(parts[0].toLowerCase());
        if (p >= 0) {
          // 截断型修饰：延伸到最近的句末标点或逗号
          const tail = s.slice(p + parts[0].length);
          const stop = tail.search(/[,.!?;]/);
          const end = stop >= 0 ? p + parts[0].length + stop : s.length;
          return { start: p, end, exact: false };
        }
      } else if (parts.length >= 2) {
        // 框式结构（如 so ... that ... / Not only ... but also ...）：只定位提示，不把整句吞掉
        const p1 = s.toLowerCase().indexOf(parts[0].toLowerCase());
        const p2 = p1 >= 0 ? s.toLowerCase().indexOf(parts[1].toLowerCase(), p1 + parts[0].length) : -1;
        if (p1 >= 0 && p2 > p1) {
          return { start: p1, end: p2 + parts[1].length, frame: true, anchors: parts };
        }
      }
    }

    // 3. 斜杠并列形式（如 "who praise us / who stay with us..."）：取第一段定位
    if (f.includes(" / ")) {
      const sub = f.split(" / ")[0].trim();
      const p = s.toLowerCase().indexOf(sub.toLowerCase());
      if (p >= 0) return { start: p, end: p + sub.length, exact: false };
    }
    return null;
  }

  function buildLongSentSegments(sentence, mods) {
    const s = String(sentence || "").trim();
    if (!s) return { segments: [], extraMods: [] };

    // 只把非框式、能唯一切出连续片段的修饰按原句位置排布，确保与原文顺序 100% 一致
    const located = [];
    const extraMods = [];
    mods.forEach((m) => {
      const rng = findFragRangeInSentence(s, m.frag);
      if (!rng || rng.frame) {
        extraMods.push(m);
        return;
      }
      located.push({ ...m, start: rng.start, end: rng.end });
    });

    located.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const chosen = [];
    let cursor = 0;
    located.forEach((item) => {
      if (item.start >= cursor) {
        chosen.push(item);
        cursor = item.end;
      } else {
        extraMods.push(item);
      }
    });

    const segments = [];
    let pos = 0;
    chosen.forEach((m) => {
      if (m.start > pos) {
        const corePart = s.slice(pos, m.start);
        if (corePart.trim()) {
          segments.push({ kind: "core", text: corePart, role: "主干成分" });
        }
      }
      segments.push({
        kind: "mod",
        modIdx: m.idx,
        text: s.slice(m.start, m.end),
        role: m.role,
      });
      pos = m.end;
    });
    if (pos < s.length) {
      const rest = s.slice(pos);
      if (rest.trim()) {
        segments.push({ kind: "core", text: rest, role: "主干成分" });
      }
    }
    return { segments, extraMods };
  }

  function renderLongSentenceHtml(it, compact = false) {
    const detail = it.detail || {};
    const sentence = String(detail.sentence || "").trim();
    if (!sentence) return "";
    const core = String(detail.core || "").trim();
    const mods = parseLongSentMods(detail.modifiers);
    const { segments, extraMods } = buildLongSentSegments(sentence, mods);
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];

    // 第一步：完整原句（不截断），原位高亮修饰成分并与下方拆短句编号一一对应
    const annotatedHtml = segments.map((seg) => {
      if (seg.kind === "core") {
        return `<span class="ls-span-core">${esc(seg.text)}</span>`;
      }
      return `<span class="ls-span-mod"><sup class="ls-tag-num">${seg.modIdx}</sup>${esc(seg.text)}</span>`;
    }).join("");

    // 第二步：按原文从左到右顺序拆短句
    const stepRowsHtml = segments
      .filter((seg) => seg.text.replace(/^[,.\s]+|[,.\s]+$/g, "").length > 0)
      .map((seg, idx) => {
        const cleanSeg = seg.text.trim().replace(/^,\s*/, "");
        const isCore = seg.kind === "core";
        return `
          <tr class="${isCore ? "is-core-row" : "is-mod-row"}">
            <td class="ls-idx tabular">${idx + 1}</td>
            <td class="ls-kind">
              ${isCore
                ? '<span class="ls-pill ls-pill-core">主干</span>'
                : `<span class="ls-pill ls-pill-mod">修饰 ${seg.modIdx}</span>`}
            </td>
            <td class="ls-seg-en" data-annotatable="1">
              ${esc(cleanSeg)}
              <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(cleanSeg)}" type="button" title="朗读这一段">读</button>
            </td>
            <td class="ls-seg-role" data-annotatable="1">${esc(seg.role)}</td>
          </tr>
        `;
      }).join("");

    const extraHtml = extraMods.length ? `
      <div class="ls-extra-mods">
        ${extraMods.map((m) => `
          <div class="ls-extra-item">
            <span class="ls-pill ls-pill-mod">结构 ${m.idx}</span>
            <code class="ls-extra-frag">${esc(m.frag)}</code>
            <span class="ls-extra-role">${esc(m.role)}</span>
          </div>
        `).join("")}
      </div>
    ` : "";

    const transHtml = detail.translation
      ? `<div class="ls-trans" data-annotatable="1"><span class="ls-step-label">整句译文</span><span>${esc(detail.translation)}</span></div>`
      : "";

    const refsHtml = !compact && refs.length ? renderSourceRefsHtml(refs, { limit: 2 }) : "";

    return `
      <div class="ls-panel">
        <div class="ls-block ls-origin">
          <div class="ls-block-head">
            <span class="ls-step-label">① 完整原句（原位标出修饰成分）</span>
            <div class="ls-legend">
              <span class="ls-pill ls-pill-core">主干</span>
              <span class="ls-pill ls-pill-mod">修饰/从句</span>
              <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(sentence)}" type="button" title="朗读完整原句">读全句</button>
            </div>
          </div>
          <div class="ls-origin-text" data-annotatable="1">${annotatedHtml}</div>
        </div>

        <div class="ls-block ls-steps">
          <div class="ls-block-head">
            <span class="ls-step-label">② 按原文顺序拆短句（保留原句语序与结构）</span>
          </div>
          <div class="ls-table-wrap">
            <table class="ls-table">
              <thead>
                <tr>
                  <th class="ls-idx">#</th>
                  <th class="ls-kind">成分</th>
                  <th>原句切片</th>
                  <th>语法功能说明</th>
                </tr>
              </thead>
              <tbody>${stepRowsHtml}</tbody>
            </table>
          </div>
          ${extraHtml}
        </div>

        ${core ? `
          <div class="ls-block ls-core-box">
            <span class="ls-step-label">③ 去修饰提炼主干</span>
            <div class="ls-core-text" data-annotatable="1">
              <span>${esc(core)}</span>
              <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(core)}" type="button" title="朗读句子主干">读主干</button>
            </div>
          </div>
        ` : ""}
        ${transHtml}
        ${refsHtml}
      </div>
    `;
  }

  // ── 句子翻译专属渲染（中译英题干 + 提示词 + 可切换遮挡的英文参考译文与考点解析） ──
  function extractTranslationFields(it) {
    const d = it.detail || {};
    const notes = Array.isArray(d.notes) ? d.notes.map((x) => String(x || "").trim()).filter(Boolean) : [];
    const examples = Array.isArray(d.examples) ? d.examples : [];
    const rawSum = String(it.summary || "").trim();
    const rawTr = String(d.translation || "").trim();

    let hintWord = "";
    const mHintSum = rawSum.match(/指定提示词[：:]\s*([^\s｜|]+)/);
    if (mHintSum) hintWord = mHintSum[1].trim();
    if (!hintWord) {
      const nHint = notes.find((ln) => /^指定关键词\/句型[：:]/.test(ln));
      if (nHint) hintWord = nHint.replace(/^指定关键词\/句型[：:]\s*/, "").trim();
    }

    let zhPrompt = rawSum
      .replace(/^中译英(?:题干)?[：:]\s*/, "")
      .replace(/\s*[｜|]\s*指定提示词[：:].*$/, "")
      .trim();
    if (!zhPrompt) zhPrompt = rawTr || String(it.title || "").trim();

    let examTag = String(it.subtitle || "").trim();
    const mExam = zhPrompt.match(/^[（(]\s*(20\d{2}[^）)]{2,26})\s*[）)]\s*/);
    if (mExam) {
      if (!examTag || examTag.length > 26) examTag = mExam[1].trim();
      zhPrompt = zhPrompt.slice(mExam[0].length).trim() || zhPrompt;
    }

    let enRef = String(d.sentence || "").trim();
    if (!enRef && examples.length) {
      const ex0 = examples[0];
      if (ex0 && typeof ex0 === "object") enRef = String(ex0.e || ex0.en || "").trim();
    }
    if (!enRef) {
      const nEn = notes.find((ln) => /^参考英文译文[：:]/.test(ln));
      if (nEn) enRef = nEn.replace(/^参考英文译文[：:]\s*/, "").trim();
    }

    const tipLines = notes
      .filter((ln) => !/^(?:完整英文原句|来源试卷|中文原句|参考英文译文|指定关键词\/句型|中译英题干)[：:]/.test(ln))
      .map((ln) => ln.replace(/^解析要点[：:]\s*/, "").trim())
      .filter((ln) => ln && ln !== enRef && ln !== zhPrompt);

    return { zhPrompt, enRef, hintWord, examTag, tipLines };
  }

  function renderTranslationCardHtml(it, compact = false) {
    const { enRef, hintWord, tipLines } = extractTranslationFields(it);
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];
    const refsHtml = !compact ? renderSourceRefsHtml(refs, { limit: 2 }) : "";
    return `
      <div class="tr-panel ${compact ? "is-compact" : ""}">
        ${hintWord ? `
          <div class="tr-hint-row">
            <span class="tr-hint-badge">提示词 / 句型：${esc(hintWord)}</span>
          </div>
        ` : ""}
        ${enRef ? `
          <div class="tr-ans-box">
            <div class="tr-ans-head">
              <span class="tr-ans-label">参考英文译文</span>
              <div class="tr-ans-actions">
                <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(enRef)}" type="button" title="朗读英文译文">朗读</button>
                <button class="tr-mask-btn" data-action="tr-toggle-ans" type="button" title="点击切换自测遮挡/显示译文">遮挡自测</button>
              </div>
            </div>
            <div class="tr-ans-en" data-annotatable="1">${esc(enRef)}</div>
          </div>
        ` : ""}
        ${tipLines.length ? `
          <div class="tr-tip-box" data-annotatable="1">
            <span class="tr-tip-label">考点与解析</span>
            <div class="tr-tip-text">${tipLines.map((ln) => `<div>${esc(ln)}</div>`).join("")}</div>
          </div>
        ` : ""}
        ${refsHtml}
      </div>
    `;
  }

  // ── 写作素材与模板：完整展示常用句式（开头/主体/结尾）、高频表达与作文样例 ──
  function renderWritingTemplateHtml(it, compact = false) {
    const d = it.detail || {};
    const openings = Array.isArray(d.openings) ? d.openings.filter(Boolean) : [];
    const bodies = Array.isArray(d.bodies) ? d.bodies.filter(Boolean) : [];
    const endings = Array.isArray(d.endings) ? d.endings.filter(Boolean) : [];
    const vocab = Array.isArray(d.vocab) ? d.vocab.filter(Boolean) : [];
    const transitions = Array.isArray(d.transitions) ? d.transitions.filter(Boolean) : [];
    const sample = String(d.sample || "").trim();
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];

    const renderGroup = (title, tagCls, list) => {
      if (!list.length) return "";
      const rows = list.map((s, idx) => `
        <li class="wr-sent-item">
          <span class="wr-sent-idx tabular">${idx + 1}</span>
          <span class="wr-sent-text" data-annotatable="1">${esc(s)}</span>
          <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(s)}" type="button" title="朗读这一句">读</button>
        </li>
      `).join("");
      return `
        <div class="wr-part">
          <div class="wr-part-head">
            <span class="wr-pill ${tagCls}">${title}</span>
            <span class="wr-part-count tabular">${list.length} 句</span>
          </div>
          <ol class="wr-sent-list">${rows}</ol>
        </div>
      `;
    };

    const phrases = [...vocab, ...transitions];
    const vocabHtml = phrases.length ? `
      <div class="wr-block wr-vocab-block">
        <div class="ls-block-head">
          <span class="ls-step-label">高频加分表达与衔接词（${phrases.length} 个）</span>
        </div>
        <div class="wr-vocab-list" data-annotatable="1">
          ${phrases.map((v) => `<span class="wr-vocab-chip">${esc(v)}</span>`).join("")}
        </div>
      </div>
    ` : "";

    // 作文样例按句分行，方便高中生对照背诵和划选荧光笔
    const sampleSents = sample ? splitEnglishSentences(sample) : [];
    const sampleHtml = sample ? `
      <div class="wr-block wr-sample-block">
        <div class="ls-block-head">
          <span class="ls-step-label">完整作文样例（可直接套用仿写）</span>
          <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(sample)}" type="button" title="朗读完整范文">读范文</button>
        </div>
        <div class="wr-sample-body" data-annotatable="1">
          ${sampleSents.length
            ? sampleSents.map((sent, i) => `
                <div class="wr-sample-line">
                  <span class="wr-sent-idx tabular">${i + 1}</span>
                  <span>${highlightBilingualEn(sent)}</span>
                </div>
              `).join("")
            : `<p style="margin:0">${esc(sample)}</p>`}
        </div>
      </div>
    ` : "";

    const extraSamples = Array.isArray(d.extra_samples) ? d.extra_samples.filter((x) => x && x.sample) : [];
    const extraPid = `wr-ex-${it.id || Math.random().toString(36).slice(2, 7)}`;
    const extraHtml = (!compact && extraSamples.length) ? `
      <div class="wr-block wr-extra-wrap sb-wrap sb-hide-ans" id="${extraPid}">
        <div class="sb-cloze-bar">
          <div class="sb-mode-group">
            <button class="btn btn-sm btn-primary" type="button" data-action="ex-ans-mode" data-target="${extraPid}" data-mode="hide">范文遮挡（先构思）</button>
            <button class="btn btn-sm btn-secondary" type="button" data-action="ex-ans-mode" data-target="${extraPid}" data-mode="show">显示全部范文</button>
          </div>
          <span style="font-size:12px;color:var(--muted-foreground)">${activeStage() === "junior" ? "中考写作真题范文演练" : "高考20专题真题演练"} · 共 ${extraSamples.length} 篇（点单题看范文与思路）</span>
        </div>
        <div class="wr-extra-list">
          ${extraSamples.map((ex, eIdx) => {
            const eSents = splitEnglishSentences(ex.sample);
            return `
              <div class="wr-extra-item">
                <div class="wr-extra-head">
                  <span class="wr-sent-idx tabular">${eIdx + 1}</span>
                  <span class="badge">${esc(ex.tag || "真题演练")}</span>
                  <span class="wr-extra-prompt" data-annotatable="1">${esc(ex.prompt || "")}</span>
                </div>
                <div class="sb-ans-inline">
                  <span class="sb-ans-mask" data-action="sb-reveal-one" title="点击查看本题写作思路与参考范文">范文已遮挡 · 点击查看写作思路与参考范文</span>
                  <div class="sb-ans-real wr-extra-sample">
                    <div class="sb-ans-real-head">
                      <span class="sb-ans-badge">参考范文</span>
                      <div style="display:flex;gap:6px;align-items:center">
                        <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(ex.sample)}" type="button" title="朗读范文">读范文</button>
                        <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
                      </div>
                    </div>
                    ${ex.guide ? `<div class="wr-extra-guide" data-annotatable="1"><span class="sk-tag sk-tone-method">写作思路</span><div class="wr-guide-body">${highlightStudyTextHtml(ex.guide)}</div></div>` : ""}
                    <div class="wr-sample-body" data-annotatable="1">
                      ${eSents.length
                        ? eSents.map((sent, si) => `<div class="wr-sample-line"><span class="wr-sent-idx tabular">${si + 1}</span><span>${highlightBilingualEn(sent)}</span></div>`).join("")
                        : `<p style="margin:0;white-space:pre-line">${esc(ex.sample)}</p>`}
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    const refsHtml = !compact && refs.length ? renderSourceRefsHtml(refs, { limit: 2 }) : "";

    return `
      <div class="wr-panel">
        <div class="wr-block">
          <div class="ls-block-head">
            <span class="ls-step-label">常用句式模板（开头 · 主体 · 结尾）</span>
          </div>
          <div class="wr-parts-grid">
            ${renderGroup("开头引入", "wr-pill-open", openings)}
            ${renderGroup("主体展开", "wr-pill-body", bodies)}
            ${renderGroup("结尾收束", "wr-pill-end", endings)}
          </div>
        </div>
        ${vocabHtml}
        ${sampleHtml}
        ${extraHtml}
        ${refsHtml}
      </div>
    `;
  }

  // ── 核心词汇多维拓展：时态变形 · 派生词族 · 构词法 · 熟词僻义 · 易混词辨析 ──
  function renderVocabEnrichHtml(it) {
    const d = it.detail || {};
    const blocks = [];

    // 1. 动词时态变形（过去式 / 过去分词 / 现在分词 / 三单）
    if (d.verb_forms && typeof d.verb_forms === "object") {
      const vf = d.verb_forms;
      const isIrr = String(vf.pattern || "").includes("不规则");
      blocks.push(`
        <div class="ve-block ve-tense">
          <div class="ve-head">
            <span class="ve-pill ve-pill-tense">动词时态变形</span>
            <span class="ve-sub">${esc(vf.pattern || "")}</span>
          </div>
          <div class="ve-tense-grid">
            <div class="ve-tense-cell"><span>过去式</span><strong class="${isIrr ? "is-irr" : ""}">${esc(vf.past || "-")}</strong></div>
            <div class="ve-tense-cell"><span>过去分词</span><strong class="${isIrr ? "is-irr" : ""}">${esc(vf.pp || "-")}</strong></div>
            <div class="ve-tense-cell"><span>现在分词</span><strong>${esc(vf.ing || "-")}</strong></div>
            <div class="ve-tense-cell"><span>第三人称单数</span><strong>${esc(vf.third || "-")}</strong></div>
          </div>
        </div>
      `);
    }

    // 2. 派生词与词性转换（兼容核心词的 word_forms 与专题卡的 forms）
    const forms = Array.isArray(d.word_forms) && d.word_forms.length
      ? d.word_forms
      : (it.module_group === "词性转换与派生" && Array.isArray(d.forms) ? d.forms : []);
    if (forms.length) {
      blocks.push(`
        <div class="ve-block ve-deriv">
          <div class="ve-head">
            <span class="ve-pill ve-pill-deriv">派生词与词性转换</span>
            <span class="ve-sub">同族 ${forms.length} 词</span>
          </div>
          <div class="ve-deriv-list" data-annotatable="1">
            ${forms.map((f) => `
              <div class="ve-deriv-item">
                <strong class="ve-deriv-word">${esc(f.w || "")}</strong>
                ${f.p ? `<span class="ve-deriv-pos">${esc(f.p)}</span>` : ""}
                <span class="ve-deriv-cn">${esc(f.c || "")}</span>
                ${f.w ? `<button class="bi-speak-btn" data-action="speak-card" data-text="${esc(f.w)}" type="button" title="朗读">读</button>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      `);
    }

    // 3. 上海高考构词法前后缀提示
    if (Array.isArray(d.affix_info) && d.affix_info.length) {
      blocks.push(`
        <div class="ve-block ve-affix">
          <div class="ve-head">
            <span class="ve-pill ve-pill-deriv">构词法拆解</span>
            <span class="ve-sub">上海高考高频词缀</span>
          </div>
          <div class="ve-affix-list">
            ${d.affix_info.map((a) => `
              <div class="ve-affix-item">
                <code class="ve-affix-code">${esc(a.affix)}</code>
                <span class="ve-affix-mean">表「${esc(a.affix_meaning)}」</span>
                ${a.tip ? `<span class="ve-affix-tip">· ${esc(a.tip)}</span>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      `);
    }

    // 4. 上海高考熟词僻义 / 熟词生义
    if (d.rare_meaning && typeof d.rare_meaning === "object") {
      const rm = d.rare_meaning;
      blocks.push(`
        <div class="ve-block ve-rare">
          <div class="ve-head">
            <span class="ve-pill ve-pill-rare">上海高考 · 熟词僻义</span>
            ${rm.familiar ? `<span class="ve-sub">熟义：${esc(rm.familiar)}</span>` : ""}
          </div>
          <div class="ve-rare-main" data-annotatable="1"><strong>高考僻义：</strong>${esc(rm.rare || "")}</div>
          ${rm.example_en ? `
            <div class="ve-rare-ex" data-annotatable="1">
              <div>${highlightBilingualEn(rm.example_en)} <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(rm.example_en)}" type="button" title="朗读例句">读</button></div>
              ${rm.example_zh ? `<div class="ve-rare-zh">${esc(rm.example_zh)}</div>` : ""}
            </div>
          ` : ""}
        </div>
      `);
    }

    // 5. 形近易混词辨析（含上海 100 组专题卡 & 核心词反向挂载 & 旧 200 组）
    const confList = [];
    if (d.confusable_group && typeof d.confusable_group === "object") {
      confList.push(d.confusable_group);
    } else if (Array.isArray(d.confusables) && d.confusables.length) {
      confList.push(...d.confusables);
    } else if (d.word_a && d.word_b) {
      confList.push({
        words: [d.word_a, d.word_b],
        meanings: `${d.word_a}：${d.cn_a || ""}\n${d.word_b}：${d.cn_b || ""}`,
        examples: [],
        mnemonic: "",
      });
    }
    if (confList.length) {
      blocks.push(`
        <div class="ve-block ve-conf">
          <div class="ve-head">
            <span class="ve-pill ve-pill-conf">形近易混词辨析</span>
            <span class="ve-sub">对比速记</span>
          </div>
          ${confList.map((cg) => {
            const lines = String(cg.meanings || "").split(/\n+/).filter(Boolean);
            return `
              <div class="ve-conf-group" data-annotatable="1">
                <div class="ve-conf-words">${(cg.words || []).map((w) => `<strong>${esc(w)}</strong>`).join(' <span class="ve-vs">vs</span> ')}</div>
                <div class="ve-conf-lines">${lines.map((ln) => `<div>${esc(ln)}</div>`).join("")}</div>
                ${cg.mnemonic ? `<div class="ve-conf-tip">速记口诀：${esc(cg.mnemonic)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `);
    }

    if (!blocks.length) return "";
    return `<div class="ve-wrap">${blocks.join("")}</div>`;
  }

  // 通用模块表格渲染（语法/阅读附表共用）：自动去全空列、识别真假表头、处理单格通栏行、支持换行，并按列宽智能开启手机竖屏条目卡片
  function renderModuleTableHtml(rawRows, wrapCls = "gr-table-wrap", annotatable = true) {
    const srcRows = (Array.isArray(rawRows) ? rawRows : [])
      .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : [String(r ?? "").trim()]))
      .filter((r) => r.some((c) => c.length > 0));
    if (!srcRows.length) return "";

    const rawMax = Math.max(1, ...srcRows.map((r) => r.length));
    const keepCols = [];
    for (let ci = 0; ci < rawMax; ci += 1) {
      if (srcRows.some((r) => ci < r.length && r[ci].length > 0)) {
        keepCols.push(ci);
      }
    }
    if (!keepCols.length) return "";

    const rows = srcRows.map((r) => {
      // 若原始行本身就是单格通栏说明（如阅读海报底栏），保留单元素以便 colspan 占满整行
      if (r.length === 1 && keepCols.length > 1) return [r[0]];
      return keepCols.map((ci) => (ci < r.length ? r[ci] : ""));
    });
    const colCount = keepCols.length;
    const annAttr = annotatable ? ' data-annotatable="1"' : "";

    // 仅当首行每格简短且不含句末标点或换行时才视作表头，避免把第一条语法规则或整段阅读误染成灰底表头
    const r0 = rows[0];
    const hasHeader = rows.length >= 2
      && colCount >= 2
      && r0.length === colCount
      && r0.filter((c) => c.length > 0).length >= Math.max(2, colCount - 1)
      && r0.every((c) => c.length <= 18 && !/[。？！\n]/.test(c) && !/\.\s/.test(c));

    const colLabels = hasHeader ? r0.map((c) => c.slice(0, 14)) : [];
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const cellLens = dataRows.flatMap((r) => r.map((c) => c.length)).filter((n) => n > 0);
    const maxCellLen = cellLens.length ? Math.max(...cellLens) : 0;
    const avgCellLen = cellLens.length ? (cellLens.reduce((a, b) => a + b, 0) / cellLens.length) : 0;

    // 4 列及以上宽表、3 列长说明表或双栏超长海报，在手机竖屏转为竖向条目卡片，避免挤压成一字一行或右侧截断
    const isMobileCardTbl = colCount >= 4
      || (colCount === 3 && (avgCellLen >= 22 || maxCellLen >= 48))
      || (colCount === 2 && maxCellLen >= 90);

    const fmtCell = (txt) => esc(txt).replace(/\n/g, "<br />");

    const headHtml = hasHeader
      ? `<thead><tr class="doc-tbl-head-row">${r0.map((c) => `<th${annAttr}>${fmtCell(c)}</th>`).join("")}</tr></thead>`
      : "";

    const bodyHtml = dataRows.map((r) => {
      const nonEmptyIdxs = [];
      r.forEach((c, ci) => { if (c.length > 0) nonEmptyIdxs.push(ci); });
      if ((r.length === 1 && colCount > 1) || (nonEmptyIdxs.length === 1 && colCount > 1)) {
        const singleTxt = r.length === 1 ? r[0] : r[nonEmptyIdxs[0]];
        return `<tr class="doc-tbl-banner"><td colspan="${colCount}"${annAttr}>${fmtCell(singleTxt)}</td></tr>`;
      }
      const tds = [];
      for (let ci = 0; ci < colCount; ci += 1) {
        const txt = ci < r.length ? r[ci] : "";
        const cls = [];
        if (!txt) cls.push("doc-cell-empty");
        if (ci === 0 && txt && isMobileCardTbl) cls.push("doc-card-lead");
        const lbl = colLabels[ci] || "";
        const attrs = [
          cls.length ? `class="${cls.join(" ")}"` : "",
          lbl ? `data-col-label="${esc(lbl)}"` : "",
          annotatable ? 'data-annotatable="1"' : "",
        ].filter(Boolean).join(" ");
        tds.push(`<td ${attrs}>${fmtCell(txt)}</td>`);
      }
      return `<tr>${tds.join("")}</tr>`;
    }).join("");

    return `
      <div class="${wrapCls}"${annotatable ? ' data-annotatable="1"' : ""}>
        <table class="doc-table mod-doc-table ${isMobileCardTbl ? "is-mobile-card-tbl" : ""} ${!hasHeader ? "is-headless" : ""}" data-cols="${colCount}">
          ${headHtml}
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  // ── 常规语法 / 题型方法攻略卡片（规则要点 + 规则对照表 + 例句 + 自测真题演练） ──
  function renderGrammarRulesHtml(it, inFocus = false) {
    const d = it.detail || {};
    const rules = Array.isArray(d.rules) ? d.rules : [];
    const tables = Array.isArray(d.tables) ? d.tables.filter((t) => t && Array.isArray(t.rows) && t.rows.length) : [];
    const examples = Array.isArray(d.examples) ? d.examples : [];
    const drills = Array.isArray(d.drills) ? d.drills.filter((q) => q && q.q) : [];
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];
    if (!rules.length && !tables.length && !drills.length) return "";

    const tablesHtml = tables.length
      ? tables.map((tbl) => renderModuleTableHtml(tbl.rows, "gr-table-wrap", true)).filter(Boolean).join("")
      : "";

    const renderDrillItem = (dr, idx) => `
      <div class="gr-drill-item">
        <div class="gr-drill-row">
          <span class="gr-drill-idx tabular">${dr.no || idx + 1}</span>
          <div class="gr-drill-body">
            <div class="gr-drill-q" data-annotatable="1">
              ${dr.type ? `<span class="gr-drill-type">${esc(dr.type)}</span>` : ""}
              <span>${esc(dr.q)}</span>
            </div>
            <div class="sb-ans-inline">
              <span class="sb-ans-mask" data-action="sb-reveal-one" title="点击查看本题答案与解析">答案已遮挡 · 点击查看本题答案与解析</span>
              <div class="sb-ans-real">
                <div class="sb-ans-real-head">
                  <span class="sb-ans-badge">答案：${esc(dr.a || "")}</span>
                  <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
                </div>
                ${dr.exp ? `<span class="sb-ans-exp">${esc(dr.exp)}</span>` : ""}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    let drillsHtml = "";
    if (drills.length) {
      const pid = `gr-dr-${it.id || Math.random().toString(36).slice(2, 7)}`;
      const visibleLimit = inFocus ? 3 : 6;
      const headDrills = drills.slice(0, visibleLimit);
      const tailDrills = drills.slice(visibleLimit);
      drillsHtml = `
        <div class="gr-drills-wrap sb-wrap sb-hide-ans" id="${pid}">
          <div class="sb-cloze-bar">
            <div class="sb-mode-group">
              <button class="btn btn-sm btn-primary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="hide">答案不可见（自测）</button>
              <button class="btn btn-sm btn-secondary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="show">答案可见（解析）</button>
            </div>
            <span style="font-size:12px;color:var(--muted-foreground)">配套高考真题与演练 · 共 ${drills.length} 题（点英文单词可即译）</span>
          </div>
          <div class="gr-drill-list">${headDrills.map(renderDrillItem).join("")}</div>
          ${tailDrills.length ? `
            <details class="gr-drill-more">
              <summary>展开其余 ${tailDrills.length} 道演练题（共 ${drills.length} 题）</summary>
              <div class="gr-drill-list" style="margin-top:8px">${tailDrills.map((dr, i) => renderDrillItem(dr, i + visibleLimit)).join("")}</div>
            </details>
          ` : ""}
        </div>
      `;
    }

    const pillLabel = it.facet === "grammar" ? "核心规则与考点梳理" : "高考题型解题方法与攻略";
    const structured = rules.length ? renderStructuredRulesHtml(rules, { compact: inFocus }) : null;
    const subSummary = structured
      ? (structured.sectionCount >= 2 ? `${structured.sectionCount} 大板块 · ${structured.itemCount} 项要点` : `共 ${structured.itemCount} 项核心要点`)
      : "";
    return `
      <div class="gr-panel">
        ${structured && structured.html ? `
          <div class="gr-rules" data-annotatable="1">
            <div class="ve-head gr-rules-head">
              <span class="ve-pill ve-pill-tense">${pillLabel}</span>
              <span class="ve-sub">${subSummary}</span>
            </div>
            ${structured.html}
          </div>
        ` : ""}
        ${tablesHtml}
        ${examples.length ? `<div class="inline-examples" data-annotatable="1">${renderExamplesHtml(examples.slice(0, 4))}</div>` : ""}
        ${drillsHtml}
        ${renderSourceRefsHtml(refs, { limit: 2 })}
      </div>
    `;
  }

  // ── 阅读理解 / 完形填空 刷题与解析直展视图 ──
  function renderExamPassageHtml(it, inFocus) {
    const d = it.detail || {};
    const paras = Array.isArray(d.paragraphs) ? d.paragraphs : [];
    const parasZh = Array.isArray(d.paragraphs_zh) ? d.paragraphs_zh : [];
    const qs = Array.isArray(d.questions) ? d.questions : [];
    const analysis = Array.isArray(d.analysis) ? d.analysis : [];
    const isCloze = it.facet === "cloze" || d.passage_type === "cloze";
    const isGap7to5 = d.passage_type === "gap_fill_7to5" && Array.isArray(d.options) && d.options.length > 0;
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];

    // 专题19 七选五 / 全新英语阅读 六选四：正文彩色空位高亮 + 左英右中对照（可隐藏译文） + 备选句 + 自测遮挡与逐空解析
    if (isGap7to5 && paras.length) {
      const pid = `ex-g75-${it.id || Math.random().toString(36).slice(2, 7)}`;
      const opts7 = d.options;
      const optMap = new Map(opts7.map((o) => [String(o.key || ""), String(o.text || "")]));
      const gapTitle = d.gap_label || (opts7.length === 6 ? "六选四（段落补全）" : "阅读七选五原文");
      const optRangeLabel = opts7.length === 6 ? "A–F 六个备选句" : "A–G 七个备选句";
      const hasZh = parasZh.some((z) => z && String(z).trim());
      const hasOptZh = opts7.some((o) => o && o.zh && String(o.zh).trim());
      const hasAnyZh = hasZh || hasOptZh;
      const parasHtml = hasZh
        ? `
          <div class="sb-bi-table">
            <div class="sb-bi-head">
              <div>原文段落（单击单词即译）</div>
              <div class="sb-col-zh-head">对应中文翻译</div>
            </div>
            ${paras.map((p, idx) => `
              <div class="sb-bi-row">
                <div class="sb-bi-en" data-annotatable="1">
                  <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${highlightClozeBlanks(p, qs, false)}</p>
                </div>
                <div class="sb-bi-zh" data-annotatable="1">
                  <p class="sb-p">${highlightClozeBlanks(String(parasZh[idx] || ""), qs, true)}</p>
                </div>
              </div>
            `).join("")}
          </div>
        `
        : paras.map((p, idx) => `
          <p class="ex-para" data-annotatable="1"><span class="ex-pno tabular">P${idx + 1}</span>${highlightClozeBlanks(p, qs, false)}</p>
        `).join("");
      const opts7Html = opts7.map((o) => `
        <div class="g75-opt-row">
          <span class="g75-opt-key">${esc(o.key)}</span>
          <div class="g75-opt-main">
            <span class="g75-opt-text" data-annotatable="1">${esc(o.text)}</span>
            ${o.zh ? `<div class="g75-opt-zh sb-zh-only" data-annotatable="1">${esc(o.zh)}</div>` : ""}
          </div>
          <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(o.text)}" type="button" title="朗读本句">读</button>
        </div>
      `).join("");
      const ansCardsHtml = qs.map((q) => {
        const c = clozeColorIdx(q.no);
        const matchedText = optMap.get(String(q.answer || "")) || "";
        return `
          <div class="ex-rc-q sb-q-card">
            <div class="g75-q-head">
              <span class="cloze-blank cb-c${c}">空 [${esc(q.no)}]</span>
              <span style="font-size:12.5px;color:var(--muted-foreground)">请从上方${optRangeLabel}中选出最契合语篇逻辑的一句</span>
            </div>
            <div class="sb-ans-inline">
              <span class="sb-ans-mask" data-action="sb-reveal-one" title="点击查看本空答案与解析">答案已遮挡 · 点击查看空 [${esc(q.no)}] 答案与解析</span>
              <div class="sb-ans-real">
                <div class="sb-ans-real-head">
                  <span class="sb-ans-badge">答案：${esc(q.answer || "")}${matchedText ? ` · ${esc(matchedText.slice(0, 68))}${matchedText.length > 68 ? "…" : ""}` : ""}</span>
                  <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
                </div>
                ${q.explain ? `<div class="sb-ans-exp">${renderExplainLinesHtml(q.explain)}</div>` : ""}
              </div>
            </div>
          </div>
        `;
      }).join("");
      const ansSummary = qs.map((q) => `${q.no}.${q.answer}`).join("  ");
      return `
        <div class="ex-panel sb-wrap sb-hide-ans ${inFocus ? "in-focus" : ""}" id="${pid}">
          <div class="sb-cloze-bar">
            <div class="sb-mode-group" role="group" aria-label="段落补全答案模式">
              <button class="btn btn-sm btn-primary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="hide">答案不可见（自测遮挡）</button>
              <button class="btn btn-sm btn-secondary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="show">答案可见（对照解析）</button>
            </div>
            ${hasAnyZh ? `
              <div class="sb-mode-group sb-zh-group" role="group" aria-label="中文翻译显示开关">
                <button class="btn btn-sm btn-primary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="show">中文翻译：显示</button>
                <button class="btn btn-sm btn-secondary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="hide">隐藏译文</button>
              </div>
            ` : ""}
            <span style="font-size:12px;color:var(--muted-foreground)">先读正文空位再匹配备选句，点击任意英文单词即译</span>
          </div>
          <div class="ex-passage">
            <div class="ve-head">
              <span class="ve-pill ve-pill-tense">${esc(gapTitle)}</span>
              <span class="ve-sub">共 ${paras.length} 段 · ${qs.length} 处设空</span>
            </div>
            ${parasHtml}
          </div>
          <div class="g75-opts-box">
            <div class="ve-head">
              <span class="ve-pill ve-pill-deriv">${esc(optRangeLabel)}</span>
              <span class="ve-sub">点击单词查译 · 右侧按钮朗读</span>
            </div>
            <div class="g75-opts-list">${opts7Html}</div>
          </div>
          <div class="ex-questions">
            <div class="ve-head">
              <span class="ve-pill ve-pill-tense">逐空自测与精析</span>
              <span class="ve-sub">单击单空展开验证，或点击顶部一键全显</span>
            </div>
            <div class="ex-rc-list">${ansCardsHtml}</div>
          </div>
          ${analysis.length ? `
            <details class="ex-ans-box">
              <summary>查看全文导语与汇总解析</summary>
              <div class="ex-ans-body" data-annotatable="1">
                ${ansSummary ? `<div class="ex-ans-line"><strong>参考答案汇总：</strong>${esc(ansSummary)}</div>` : ""}
                ${analysis.map((ln) => `<div class="ex-ans-p">${renderExplainLinesHtml(ln)}</div>`).join("")}
              </div>
            </details>
          ` : ""}
          ${renderSourceRefsHtml(refs, { limit: 2 })}
        </div>
      `;
    }

    // 完形填空全站统一三栏对照模式：左原文段落（彩色空位）｜中本段空位选项与前置答案｜右对应中文翻译（默认可见，可一键隐藏）
    if (isCloze && paras.length && qs.length) {
      const hasZh = parasZh.some((z) => z && String(z).trim());
      const normParas = paras.map((en, i) => ({ en: String(en || ""), zh: String(parasZh[i] || "") }));
      const normQs = qs.map((q) => ({
        no: q.no,
        options: (q.options || []).map((o) => ({ k: o.k || o.key || "", t: o.t || o.text || "" })),
        answer: q.answer || "",
        explain: q.explain || "",
      }));
      const buckets = assignClozeQuestionsToParagraphs(normParas, normQs);
      const pid = `ex-cloze-${it.id || Math.random().toString(36).slice(2, 7)}`;

      const middleHtml = `
        <div class="sb-bi-table sb-cloze-table is-middle ex-cloze-view-middle">
          <div class="${hasZh ? "sb-tri-head" : "sb-bi-head"}">
            <div>原文段落（单击单词即译）</div>
            <div>本段空位选项与前置答案</div>
            ${hasZh ? '<div class="sb-col-zh-head">对应中文翻译</div>' : ""}
          </div>
          ${normParas.map((para, idx) => `
            <div class="${hasZh ? "sb-tri-row" : "sb-bi-row"}">
              <div class="sb-bi-en" data-annotatable="1">
                <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${highlightClozeBlanks(para.en, buckets[idx], false)}</p>
              </div>
              <div class="sb-tri-opts">
                ${buckets[idx].length ? buckets[idx].map(renderClozeMiniCard).join("") : '<span class="sb-no-blank">本段无空位</span>'}
              </div>
              ${hasZh ? `<div class="sb-bi-zh" data-annotatable="1"><p class="sb-p">${highlightClozeBlanks(para.zh, buckets[idx], true)}</p></div>` : ""}
            </div>
          `).join("")}
        </div>
      `;

      const wbHtml = (d.word_bank || []).length ? `
        <div class="sb-wb">
          <span class="sb-wb-label">Word Bank</span>
          <div class="sb-wb-list">
            ${d.word_bank.map((w) => `<span class="sb-wb-chip"><strong>${esc(w.w)}</strong> <span class="sb-wb-ipa">${esc(w.ipa || "")}</span> ${esc(w.m || "")}</span>`).join("")}
          </div>
        </div>
      ` : "";

      return `
        <div class="ex-panel sb-wrap sb-hide-ans ${inFocus ? "in-focus" : ""}" id="${pid}">
          <div class="sb-cloze-bar">
            <div class="sb-mode-group">
              <button class="btn btn-sm btn-primary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="hide">答案不可见（自测）</button>
              <button class="btn btn-sm btn-secondary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="show">答案可见（解析）</button>
            </div>
            ${hasZh ? `
              <div class="sb-mode-group sb-zh-group" role="group" aria-label="中文翻译显示开关">
                <button class="btn btn-sm btn-primary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="show">中文翻译：显示</button>
                <button class="btn btn-sm btn-secondary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="hide">隐藏译文</button>
              </div>
            ` : ""}
            <span style="font-size:12px;color:var(--muted-foreground)">三栏对照：左原文 · 中本段选项 · 右中文译文（可隐藏）</span>
          </div>
          ${middleHtml}
          ${wbHtml}
          ${renderSourceRefsHtml(refs, { limit: 2 })}
        </div>
      `;
    }

    const pid = `ex-rc-${it.id || Math.random().toString(36).slice(2, 7)}`;
    const hasZh = parasZh.some((z) => z && String(z).trim());
    const mediaImages = Array.isArray(d.media_images) ? d.media_images.filter(Boolean) : [];
    const mediaTables = Array.isArray(d.media_tables) ? d.media_tables.filter((t) => Array.isArray(t) && t.length) : [];
    const mediaHtml = (mediaImages.length || mediaTables.length) ? `
      <div class="rc-media-block">
        ${mediaImages.length ? `
          <div class="rc-media-imgs">
            ${mediaImages.map((src, mi) => `<img class="rc-media-img" src="${esc(src)}" alt="阅读原文插图 ${mi + 1}" loading="lazy" />`).join("")}
          </div>
        ` : ""}
        ${mediaTables.map((tbl) => renderModuleTableHtml(tbl, "doc-table-wrap rc-media-tbl-wrap", true)).join("")}
      </div>
    ` : "";
    const parasHtml = (hasZh
      ? `
        <div class="sb-bi-table">
          <div class="sb-bi-head">
            <div>原文段落（单击单词即译）</div>
            <div class="sb-col-zh-head">对应中文翻译</div>
          </div>
          ${paras.map((p, idx) => `
            <div class="sb-bi-row">
              <div class="sb-bi-en" data-annotatable="1">
                <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${esc(p)}</p>
              </div>
              <div class="sb-bi-zh" data-annotatable="1">
                <p class="sb-p">${esc(String(parasZh[idx] || ""))}</p>
              </div>
            </div>
          `).join("")}
        </div>
      `
      : paras.map((p, idx) => `
        <p class="ex-para" data-annotatable="1"><span class="ex-pno tabular">P${idx + 1}</span>${esc(p)}</p>
      `).join("")) + mediaHtml;

    const qsHtml = `<div class="ex-rc-list">${qs.map((q, qIdx) => {
      const qExplain = q.explain || analysis[qIdx] || "";
      return `
      <div class="ex-rc-q sb-q-card">
        <div class="ex-rc-stem sb-q-stem" data-annotatable="1"><strong class="tabular">${q.no}.</strong> ${esc(q.stem || "")}</div>
        <div class="ex-rc-opts">
          ${(q.options || []).map((o) => `
            <div class="ex-opt ${q.answer === o.key ? "sb-correct-opt" : ""}"><strong>${esc(o.key)}.</strong> ${esc(o.text)}</div>
          `).join("")}
        </div>
        ${(q.answer || qExplain) ? `
          <div class="sb-ans-inline">
            <span class="sb-ans-mask" data-action="sb-reveal-one" title="点击偷看本题答案与解析">答案已遮挡 · 点击查看本题答案与解析</span>
            <div class="sb-ans-real">
              <div class="sb-ans-real-head">
                <span class="sb-ans-badge">答案：${esc(q.answer || "")}</span>
                <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
              </div>
              ${qExplain ? `<div class="sb-ans-exp">${renderExplainLinesHtml(qExplain)}</div>` : ""}
            </div>
          </div>
        ` : ""}
      </div>
    `;
    }).join("")}</div>`;

    const ansSummary = qs.filter((q) => q.answer).map((q) => `${q.no}.${q.answer}`).join("  ");

    return `
      <div class="ex-panel sb-wrap sb-hide-ans ${inFocus ? "in-focus" : ""}" id="${pid}">
        <div class="sb-cloze-bar">
          <div class="sb-mode-group" role="group" aria-label="阅读答案模式">
            <button class="btn btn-sm btn-primary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="hide">答案不可见（自测遮挡）</button>
            <button class="btn btn-sm btn-secondary" type="button" data-action="ex-ans-mode" data-target="${pid}" data-mode="show">答案可见（对照解析）</button>
          </div>
          ${hasZh ? `
            <div class="sb-mode-group sb-zh-group" role="group" aria-label="中文翻译显示开关">
              <button class="btn btn-sm btn-primary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="show">中文翻译：显示</button>
              <button class="btn btn-sm btn-secondary" type="button" data-action="ex-zh-mode" data-target="${pid}" data-mode="hide">隐藏译文</button>
            </div>
          ` : ""}
          <span style="font-size:12px;color:var(--muted-foreground)">自测模式下可单击单题查看答案，支持点击原文单词即译</span>
        </div>
        <div class="ex-passage">
          <div class="ve-head">
            <span class="ve-pill ve-pill-tense">${isCloze ? "完形填空原文" : "阅读理解原文"}</span>
            <span class="ve-sub">共 ${paras.length} 段 · ${qs.length} 题${hasZh ? " · 已配逐段中文翻译" : ""}</span>
          </div>
          ${parasHtml}
        </div>
        <div class="ex-questions">
          <div class="ve-head">
            <span class="ve-pill ve-pill-deriv">${isCloze ? "15 空词汇辨析选项" : "阅读选择题"}</span>
            <span class="ve-sub">每题下方可单独偷看解析，或点击顶部一键切换</span>
          </div>
          ${qsHtml}
        </div>
        ${analysis.length ? `
          <details class="ex-ans-box">
            <summary>查看全文综合导语与逐题详解</summary>
            <div class="ex-ans-body" data-annotatable="1">
              ${ansSummary ? `<div class="ex-ans-line"><strong>参考答案汇总：</strong>${esc(ansSummary)}</div>` : ""}
              ${analysis.map((ln) => `<div class="ex-ans-p">${renderExplainLinesHtml(ln)}</div>`).join("")}
            </div>
          </details>
        ` : ""}
        ${renderSourceRefsHtml(refs, { limit: 2 })}
      </div>
    `;
  }

  // ── 双语语篇结构化拆分与中英文逐句对照渲染 ──────────
  function splitEnglishSentences(text) {
    if (!text) return [];
    const cleaned = String(text).replace(/\s+/g, " ").trim();
    if (!cleaned) return [];
    // 保护常见缩写（Mr./Mrs./Dr./e.g./i.e./U.S. 等）避免误切
    const safe = cleaned.replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e|U\.S|U\.K|No)\./gi, "$1__DOT__");
    const raw = [];
    let buf = "";
    let inQuote = false;
    for (let i = 0; i < safe.length; i += 1) {
      const ch = safe[i];
      buf += ch;
      if (ch === "“") {
        inQuote = true;
      } else if (ch === "”") {
        inQuote = false;
      } else if (ch === '"') {
        inQuote = !inQuote;
      }
      // 仅在引号外部遇到句末标点时断句，避免把 “Congratulations! You survived!” 拆成两行
      if (!inQuote && (ch === "." || ch === "!" || ch === "?")) {
        while (i + 1 < safe.length && /["'”’)\].!?]/.test(safe[i + 1])) {
          i += 1;
          buf += safe[i];
          if (safe[i] === "”") inQuote = false;
          else if (safe[i] === '"') inQuote = !inQuote;
        }
        const s = buf.replace(/__DOT__/g, ".").trim();
        if (s) raw.push(s);
        buf = "";
      }
    }
    const tail = buf.replace(/__DOT__/g, ".").trim();
    if (tail) raw.push(tail);
    return raw;
  }

  function splitChineseSentences(text) {
    if (!text) return [];
    const cleaned = String(text).replace(/\s+/g, "").trim();
    if (!cleaned) return [];
    const raw = cleaned.match(/[^。！？；]+(?:[。！？；]+[”’"」』）\)]*|$)/g) || [cleaned];
    return raw.map((s) => s.trim()).filter(Boolean);
  }

  function alignBilingualSentences(enSents, zhSents) {
    const n = enSents.length;
    const m = zhSents.length;
    if (n === 0 && m === 0) return [];
    if (n === 0) return [{ en: "", zh: zhSents.join("") }];
    if (m === 0) return [{ en: enSents.join(" "), zh: "" }];
    if (n === m) {
      return enSents.map((en, i) => ({ en, zh: zhSents[i] }));
    }

    // 英文与中文标点断句常有 2 句合译为 1 句或 1 句拆译为 2 句，按字符体量比例做 DP 对齐，杜绝末尾空行
    const enLen = enSents.map((s) => Math.max(1, s.length));
    const zhLen = zhSents.map((s) => Math.max(1, s.length));
    const totalEn = enLen.reduce((a, b) => a + b, 0);
    const totalZh = zhLen.reduce((a, b) => a + b, 0);
    const scale = totalEn / totalZh;

    const enPref = [0];
    for (let i = 0; i < n; i += 1) enPref.push(enPref[i] + enLen[i]);
    const zhPref = [0];
    for (let j = 0; j < m; j += 1) zhPref.push(zhPref[j] + zhLen[j]);

    const INF = 1e18;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF));
    const parent = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
    dp[0][0] = 0;

    const moves = [
      [1, 1, 0.0],
      [2, 1, 0.12],
      [1, 2, 0.12],
      [3, 1, 0.35],
      [1, 3, 0.35],
      [4, 1, 0.70],
      [1, 4, 0.70],
    ];

    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= m; j += 1) {
        const cur = dp[i][j];
        if (cur >= INF) continue;
        for (let k = 0; k < moves.length; k += 1) {
          const [di, dj, pen] = moves[k];
          const ni = i + di;
          const nj = j + dj;
          if (ni > n || nj > m) continue;
          const eChunk = enPref[ni] - enPref[i];
          const zChunk = (zhPref[nj] - zhPref[j]) * scale;
          const diff = Math.abs(eChunk - zChunk) / Math.max(eChunk, zChunk, 1);
          const cost = cur + diff + pen;
          if (cost < dp[ni][nj]) {
            dp[ni][nj] = cost;
            parent[ni][nj] = [i, j];
          }
        }
      }
    }

    if (!parent[n][m]) {
      return [{ en: enSents.join(" "), zh: zhSents.join("") }];
    }

    const res = [];
    let ci = n;
    let cj = m;
    while (ci > 0 || cj > 0) {
      const prev = parent[ci][cj];
      if (!prev) break;
      const [pi, pj] = prev;
      res.push({
        en: enSents.slice(pi, ci).join(" "),
        zh: zhSents.slice(pj, cj).join(""),
      });
      ci = pi;
      cj = pj;
    }
    res.reverse();
    return res;
  }

  function buildBilingualPairs(detail, fallbackSummary) {
    const enParas = Array.isArray(detail && detail.en_paras) ? detail.en_paras.filter(Boolean) : [];
    const zhParas = Array.isArray(detail && detail.zh_paras) ? detail.zh_paras.filter(Boolean) : [];
    const pairs = [];
    const pCount = Math.max(enParas.length, zhParas.length);
    for (let p = 0; p < pCount; p += 1) {
      const enSents = splitEnglishSentences(enParas[p] || "");
      const zhSents = splitChineseSentences(zhParas[p] || "");
      if (!enSents.length && !zhSents.length) continue;
      alignBilingualSentences(enSents, zhSents).forEach((item) => {
        pairs.push({ para: p + 1, en: item.en, zh: item.zh });
      });
    }
    if (!pairs.length && fallbackSummary) {
      splitChineseSentences(fallbackSummary).forEach((s) => pairs.push({ para: 1, en: "", zh: s }));
    }
    return pairs;
  }

  const BASIC_LONG_WORDS = new Set([
    "something", "everything", "everyone", "anything", "somebody", "everybody",
    "different", "important", "together", "children", "remember", "question",
    "business", "possible", "tomorrow", "yesterday", "afternoon", "beautiful",
    "wonderful", "sometimes", "interesting", "understand", "hundreds", "thousands",
    "yourself", "ourselves", "themselves", "anything", "anywhere", "everyone",
  ]);

  function highlightBilingualEn(enText) {
    if (!enText) return "";
    // 单遍在纯文本上同步识别逻辑衔接词与非基础高考长词，彻底杜绝双重包裹并避免破坏 HTML 实体
    const tokenRe = /\b(However|Therefore|Moreover|Furthermore|Nevertheless|Meanwhile|Although|Though|Because|Unless|Instead|Otherwise|Besides|Finally|Eventually|Actually|Suddenly|Gradually|Immediately|Fortunately|Unfortunately|At present|As a result|In addition|For example|In fact|In order to|On the other hand|Not only|Even though)\b|\b([A-Za-z]{8,})\b/gi;
    let out = "";
    let last = 0;
    let keyCount = 0;
    let m;
    while ((m = tokenRe.exec(enText)) !== null) {
      if (m.index > last) out += esc(enText.slice(last, m.index));
      if (m[1]) {
        out += `<span class="bi-conn">${esc(m[1])}</span>`;
      } else if (m[2]) {
        const lw = m[2].toLowerCase();
        if (keyCount < 3 && !BASIC_LONG_WORDS.has(lw)) {
          keyCount += 1;
          out += `<mark class="bi-key">${esc(m[2])}</mark>`;
        } else {
          out += esc(m[2]);
        }
      }
      last = m.index + m[0].length;
    }
    if (last < enText.length) out += esc(enText.slice(last));
    return out;
  }

  function renderBilingualTableHtml(it, compact = false) {
    const detail = it.detail || {};
    const pairs = buildBilingualPairs(detail, it.summary);
    const total = pairs.length;
    const list = compact ? pairs.slice(0, 6) : pairs;
    const rowsHtml = list.map((row, idx) => `
      <tr>
        <td class="bi-idx tabular">${idx + 1}</td>
        <td class="bi-en" data-annotatable="1">
          ${highlightBilingualEn(row.en)}
          ${row.en ? `<button class="bi-speak-btn" data-action="speak-card" data-text="${esc(row.en)}" type="button" title="朗读这一句">读</button>` : ""}
        </td>
        <td class="bi-zh" data-annotatable="1">${esc(row.zh)}</td>
      </tr>
    `).join("");

    return `
      <div class="bi-panel">
        <div class="bi-legend">
          <div class="bi-legend-left">
            <span class="badge badge-primary">共 ${total} 句 · 逐句双语对照</span>
            <span class="bi-tag-sample"><span class="bi-conn">逻辑衔接词</span></span>
            <span class="bi-tag-sample"><mark class="bi-key">高考核心长词</mark></span>
          </div>
          <span class="bi-legend-tip">划选任意英文/中文即可用四色荧光笔标注</span>
        </div>
        <div class="bi-table-wrap ${compact ? "is-compact" : ""}">
          <table class="bi-table">
            <thead>
              <tr>
                <th class="bi-idx">#</th>
                <th>英文原句（独立分行）</th>
                <th>中文对照</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        ${compact && total > list.length ? `
          <div class="bi-more-note">微卡模式先展示前 ${list.length} 句（共 ${total} 句），可在详情中查看完整逐句对照表。</div>
        ` : ""}
      </div>
    `;
  }

  function speakText(text) {
    if (!text) return;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.rate = 0.94;
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }
  }

  // ── 固定浅灰浅色模式（禁止自动或误触切回深色） ──
  function initTheme() {
    document.documentElement.setAttribute("data-theme", "light");
    document.documentElement.classList.remove("dark");
    localStorage.setItem("zzxt_theme", "light");
  }

  // ── 字号自适应与手动调节（50%–200%，记忆到本地，电脑端与手机端及预览弹窗同步） ──
  const FONT_MIN = 0.50;
  const FONT_MAX = 2.00;
  const FONT_STEP = 0.05;

  function calcAutoFontScale() {
    const w = window.innerWidth || 1440;
    const h = window.innerHeight || 900;
    // 手机横屏时自动缩小字号，一屏展示更多双栏与知识点内容
    if (isMobileFocusMode() && w > h) return 0.85;
    if (w >= 1920) return 1.08;
    if (w >= 1600) return 1.04;
    if (w <= 1100) return 0.96;
    return 1.0;
  }

  function syncFontControlWidgets(clamped, isManual) {
    const pct = Math.round(clamped * 100);
    document.querySelectorAll("#fontResetBtn, .js-font-pct").forEach((btn) => {
      btn.textContent = `${pct}%`;
      btn.title = isManual
        ? `当前手动字号 ${pct}%，点击恢复屏幕自适应`
        : `当前屏幕自适应 ${pct}%`;
    });
    document.querySelectorAll("#fontDecBtn, [data-action='font-dec']").forEach((btn) => {
      btn.disabled = clamped <= FONT_MIN;
    });
    document.querySelectorAll("#fontIncBtn, [data-action='font-inc']").forEach((btn) => {
      btn.disabled = clamped >= FONT_MAX;
    });
  }

  function renderFontControlHtml(extraCls = "") {
    const pct = Math.round(currentFontScale() * 100);
    const cur = currentFontScale();
    return `
      <div class="font-control ${extraCls}" role="group" aria-label="字号调节">
        <button class="font-step-btn" data-action="font-dec" type="button" title="缩小字号" aria-label="缩小字号" ${cur <= FONT_MIN ? "disabled" : ""}>A-</button>
        <button class="font-reset-btn js-font-pct" data-action="font-reset" type="button" title="点击恢复自适应字号" aria-label="当前字号比例">${pct}%</button>
        <button class="font-step-btn" data-action="font-inc" type="button" title="放大字号" aria-label="放大字号" ${cur >= FONT_MAX ? "disabled" : ""}>A+</button>
      </div>
    `;
  }

  function applyFontScale(scale, isManual = false, silent = false) {
    const clamped = Math.round(Math.min(FONT_MAX, Math.max(FONT_MIN, scale)) * 100) / 100;
    document.documentElement.style.setProperty("--font-scale", String(clamped));
    const pct = Math.round(clamped * 100);
    syncFontControlWidgets(clamped, isManual);
    if (isManual) {
      localStorage.setItem("zzxt_font_scale", String(clamped));
    } else {
      localStorage.removeItem("zzxt_font_scale");
    }
    if (!silent) {
      showToast(isManual ? `字号已调为 ${pct}%` : `已恢复屏幕自适应字号（${pct}%）`);
    }
  }

  function currentFontScale() {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--font-scale"));
    return Number.isFinite(v) ? v : 1;
  }

  function initFontScale() {
    const saved = parseFloat(localStorage.getItem("zzxt_font_scale") || "");
    if (Number.isFinite(saved) && saved >= FONT_MIN && saved <= FONT_MAX) {
      applyFontScale(saved, true, true);
    } else {
      applyFontScale(calcAutoFontScale(), false, true);
    }

    const decBtn = $("#fontDecBtn");
    const incBtn = $("#fontIncBtn");
    const resetBtn = $("#fontResetBtn");
    if (decBtn) {
      decBtn.addEventListener("click", () => applyFontScale(currentFontScale() - FONT_STEP, true));
    }
    if (incBtn) {
      incBtn.addEventListener("click", () => applyFontScale(currentFontScale() + FONT_STEP, true));
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", () => applyFontScale(calcAutoFontScale(), false));
    }

    // 仅在窗口宽度明显变化或横竖屏真正切换时重算布局/字号，过滤手机上下滑动隐藏地址栏引起的高度 resize 抖动
    let resizeTimer = null;
    let lastVpW = window.innerWidth || 0;
    let lastLand = (window.innerWidth || 0) > (window.innerHeight || 0);
    const onViewportChange = (force = false) => {
      const curW = window.innerWidth || 0;
      const curLand = curW > (window.innerHeight || 0);
      if (!force && curLand === lastLand && Math.abs(curW - lastVpW) < 20) return;
      lastVpW = curW;
      lastLand = curLand;
      syncMobileBodyClass();
      if (localStorage.getItem("zzxt_font_scale")) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => applyFontScale(calcAutoFontScale(), false, true), 120);
    };
    window.addEventListener("resize", () => onViewportChange(false));
    window.addEventListener("orientationchange", () => setTimeout(() => onViewportChange(true), 160));
  }

  // ── 统一滚动锁定：弹窗或专注全屏打开时锁定底层页面，避免双层滚动条 ──
  function syncScrollLock() {
    const modalOpen = !$("#modalBackdrop").classList.contains("hidden");
    const focusOpen = !$("#focusOverlay").classList.contains("hidden");
    const lock = modalOpen || focusOpen;
    document.documentElement.classList.toggle("scroll-locked", lock);
    document.body.classList.toggle("scroll-locked", lock);
  }

  // ── 切换孩子档案时彻底重置所有档案相关前端缓存与进行中请求 ──
  function resetProfileScopedState() {
    Object.keys(state.reqSeq).forEach((k) => {
      state.reqSeq[k] += 1;
    });
    clearTimeout(readingHoverTimer);
    clearInterval(state.blitzTimer);
    clearTimeout(state.blitzNextTimer);
    state.blitzTimer = null;
    state.blitzNextTimer = null;
    state.annData = null;
    state.modData = null;
    state.activeReadingId = null;
    state.activeKpId = null;
    state.session = null;
    state.focusMode = null;
    state.blitz = null;
    state.packJustDone = null;
    state.cardRevealed = false;
    state.isSubmittingGrade = false;
    state.selectionCtx = null;
    state.modQuery.group = "";
    state.modQuery.state = "";
    state.modQuery.q = "";
    state.modQuery.page = 1;
    state.profileMenuOpen = false;
    $("#profileMenu").classList.add("hidden");
    $("#profileBtn").setAttribute("aria-expanded", "false");
    hidePenPopover();
    hideDictPopover();
    $("#focusOverlay").classList.add("hidden");
    $("#modalBackdrop").classList.add("hidden");
    $("#modalBackdrop").innerHTML = "";
    syncScrollLock();
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  // ── 统一主视图显隐同步（防退出登录/切换账号时旧视图残留或 #viewToday 保持 hidden 导致白屏） ──
  function syncViewVisibility() {
    const tab = state.tab || "today";
    const vToday = $("#viewToday");
    const vProg = $("#viewProgress");
    const vLib = $("#viewLibrary");
    const vAdmin = $("#viewAdmin");
    if (vToday) vToday.classList.toggle("hidden", tab !== "today");
    if (vProg) vProg.classList.toggle("hidden", tab !== "progress");
    if (vLib) vLib.classList.toggle("hidden", tab !== "library");
    if (vAdmin) vAdmin.classList.toggle("hidden", tab !== "admin");
  }

  // ── 稳健复制工具：优先 Clipboard API，在 HTTP 局域网/受限预览框自动降级 execCommand ──
  async function copyTextRobust(text, inputEl) {
    const val = String(text || "");
    if (!val) return false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(val);
        return true;
      } catch (_) {}
    }
    try {
      if (inputEl && typeof inputEl.select === "function") {
        inputEl.focus();
        inputEl.select();
        if (inputEl.setSelectionRange) inputEl.setSelectionRange(0, val.length);
        if (document.execCommand && document.execCommand("copy")) return true;
      }
      const host = document.querySelector("#modalBackdrop .modal-box") || document.body;
      const ta = document.createElement("textarea");
      ta.value = val;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;font-size:16px;";
      host.appendChild(ta);
      ta.focus();
      ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, val.length);
      const ok = Boolean(document.execCommand && document.execCommand("copy"));
      host.removeChild(ta);
      if (ok) return true;
    } catch (_) {}
    if (inputEl && typeof inputEl.select === "function") {
      try {
        inputEl.focus();
        inputEl.select();
        if (inputEl.setSelectionRange) inputEl.setSelectionRange(0, val.length);
      } catch (_) {}
    }
    return false;
  }

  // ── 退出登录或会话失效时彻底清除全站敏感视图 DOM 与内存态（防共享电脑残留） ──
  function clearAllSensitiveSessionState() {
    state.account = null;
    state.csrfToken = "";
    state.boot = null;
    state.tab = "today";
    state.libSub = "modules";
    state.srcData = null;
    state.dedupData = null;
    state.quiz = null;
    state.recentLearnedIds = [];
    state.pendingUploadPayload = null;
    resetProfileScopedState();
    closeCustomSelectMenu();
    ["#viewToday", "#viewProgress", "#viewLibrary", "#viewAdmin", "#profileMenu"].forEach((sel) => {
      const el = $(sel);
      if (el) el.innerHTML = "";
    });
    syncViewVisibility();
    const topBadge = $("#topbarHeroBadge");
    if (topBadge) {
      topBadge.textContent = "";
      topBadge.className = "topbar-hero-badge hidden";
    }
    if (window.ZXAuth && window.ZXAuth.clearAdminCache) {
      window.ZXAuth.clearAdminCache();
    }
    syncKpSpotlightUI();
  }

  function activeStage() {
    return (state.boot && state.boot.active_profile && state.boot.active_profile.stage === "junior") ? "junior" : "senior";
  }

  // ── 引导数据加载 ─────────────────────────────────────
  function applyBootstrapData(data) {
    if (!data) return;
    if (data.account) state.account = data.account;
    if (data.csrf_token) state.csrfToken = data.csrf_token;
    const prevStage = state.boot && state.boot.active_profile ? state.boot.active_profile.stage : "";
    state.boot = data;
    const nextStage = data.active_profile ? data.active_profile.stage : "senior";
    if (!prevStage || prevStage !== nextStage || state.srcQuery.stage !== nextStage) {
      applyDefaultSrcQueryForStage(nextStage);
    }
    syncViewVisibility();
    renderTopbar();
    renderCurrentTab();
    syncKpSpotlightUI();
  }

  async function loadBootstrap(pidOverride) {
    const seq = ++state.reqSeq.boot;
    const pid = pidOverride !== undefined ? pidOverride : activePid();
    const qs = pid ? `?profile_id=${encodeURIComponent(pid)}` : "";
    const data = await api(`/api/bootstrap${qs}`);
    if (seq !== state.reqSeq.boot) return;
    applyBootstrapData(data);
  }

  // ── 手机专注学习版模式识别：
  // 1) isMobileFocusMode() 仅按真实手机窄屏/横屏视口判定（决定是否启用紧凑手机排版与 85% 横屏字号），避免电脑大宽屏打开 /m 出现弹窗撑满或表格塌陷；
  // 2) isMobileContentPreset() 额外涵盖 /m 路径（决定默认 5★ 精选资料筛选策略）。
  function isMobileFocusMode() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // 竖屏 <= 768px 或手机横屏（短边 <= 520px 且宽 <= 960px）均识别为手机窄屏布局
    return w <= 768 || (h <= 520 && w <= 960);
  }

  function isMobileContentPreset() {
    return Boolean(window.__ZX_MOBILE_ENTRY__) || /\/m(?:\.html)?\/?$/i.test(window.location.pathname) || new URLSearchParams(window.location.search).get("m") === "1" || isMobileFocusMode();
  }

  function syncMobileBodyClass() {
    const mobile = isMobileFocusMode();
    const landscape = mobile && window.innerWidth > window.innerHeight;
    document.body.classList.toggle("is-mobile-mode", mobile);
    document.body.classList.toggle("is-mobile-landscape", landscape);
    return mobile;
  }

  function applyDefaultSrcQueryForStage(stage) {
    const acc = currentAccount();
    const minStarBase = acc && Number(acc.min_star_rating || 0) > 0 ? String(acc.min_star_rating) : "";
    const minStars = isMobileContentPreset() ? "5" : minStarBase;
    const accOrgs = (acc && Array.isArray(acc.allowed_orgs)) ? acc.allowed_orgs : ["*"];
    const hasShOrg = accOrgs.includes("*") || accOrgs.includes("上海高考复习与名校模考");
    if (stage === "junior") {
      state.srcQuery = { source_org: "", doc_type: "", exam_year: "", stage: "junior", is_integrated: "", min_stars: minStars, source_id: "", q: "", page: 1 };
    } else {
      const defOrg = (!isMobileContentPreset() && hasShOrg) ? "上海高考复习与名校模考" : "";
      state.srcQuery = { source_org: defOrg, doc_type: "", exam_year: "", stage: "senior", is_integrated: "", min_stars: minStars, source_id: "", q: "", page: 1 };
    }
    state.srcData = null;
  }

  function syncMobileTabbarActive() {
    const bar = $("#mobileTabbar");
    if (!bar) return;
    let activeKey = "today";
    if (state.tab === "progress") activeKey = "progress";
    else if (state.tab === "library") activeKey = (state.libSub === "sources") ? "sources" : "modules";
    bar.querySelectorAll(".m-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mtab === activeKey);
    });
  }

  // ── 随堂小测（单点即练 + 25 题分组混合填空/词义四选一） ────────
  function renderQuizBatchBanner() {
    const el = $("#quizBatchBanner");
    if (!el) return;
    const cnt = state.recentLearnedIds.length;
    if (!cnt) {
      el.innerHTML = "";
      return;
    }
    const ready = cnt >= 25;
    el.innerHTML = `
      <div class="quiz-batch-bar ${ready ? "is-ready" : ""}">
        <div class="quiz-batch-info">
          <strong>${ready ? "本组已学满 25 个！" : `刚标为已学 ${cnt} / 25 个`}</strong>
          <span>${ready ? "建议立刻做一组随堂小测，答错自动进重点巩固池" : "可随时点击右侧马上测，或学满 25 个整组测"}</span>
        </div>
        <div class="quiz-batch-actions">
          <button class="btn btn-primary btn-sm" data-action="start-learned-quiz" type="button">开测这 ${Math.min(25, cnt)} 个</button>
          <button class="btn btn-ghost btn-sm" data-action="clear-recent-learned" type="button">清零</button>
        </div>
      </div>
    `;
  }

  async function openQuizSession(opts) {
    openModal(`
      <div class="modal-head">
        <h3>${esc(opts.title || "随堂小测")}</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <div style="padding:28px 12px;text-align:center;color:var(--muted-foreground)">正在生成填空与词义选择混合练习…</div>
    `, false);
    try {
      const data = await api("/api/quiz/generate", {
        method: "POST",
        body: {
          profile_id: activePid(),
          kp_ids: opts.kp_ids,
          facet: opts.facet || state.modQuery.facet,
          group: opts.group || "",
          size: opts.size || 25,
          mode: opts.mode || "mixed",
        },
      });
      if (!data.questions || !data.questions.length) {
        showToast("没有找到可出题的知识点");
        closeModal();
        return;
      }
      state.quiz = {
        title: opts.title || `随堂小测（${data.questions.length} 题）`,
        questions: data.questions,
        index: 0,
        answers: [],
        currentAnswer: null,
        finished: false,
        clearRecentOnFinish: Boolean(opts.clearRecentOnFinish),
      };
      renderQuizModal();
    } catch (e) {
      showToast(e.message || "生成随堂小测失败");
      closeModal();
    }
  }

  function renderQuizModal() {
    const qz = state.quiz;
    if (!qz) return;
    if (qz.finished) {
      const total = qz.questions.length;
      const okCnt = qz.answers.filter((a) => a.correct).length;
      const wrongList = qz.answers.filter((a) => !a.correct);
      const pct = total ? Math.round((okCnt / total) * 100) : 0;
      openModal(`
        <div class="modal-head">
          <h3>${esc(qz.title)} · 成绩单</h3>
          <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">完成</button>
        </div>
        <div class="quiz-result-box">
          <div class="quiz-score-big">${okCnt} / ${total} <span class="quiz-score-pct">(${pct}%)</span></div>
          <p class="quiz-score-note">答对的 ${okCnt} 题已计入记忆曲线${wrongList.length ? `，答错的 ${wrongList.length} 题已自动加入「重点巩固池」` : "，全部掌握！"}。</p>
          ${wrongList.length ? `
            <div class="quiz-wrong-list">
              <div class="quiz-wrong-title">本次错题速览</div>
              ${wrongList.map((w) => `
                <div class="quiz-wrong-item">
                  <strong>${esc(w.title)}</strong>
                  <span>你的作答：${esc(w.userAnswer || "未作答")} ｜ 正确答案：${esc(w.expected)}</span>
                </div>
              `).join("")}
            </div>
          ` : ""}
          <div class="quiz-result-actions">
            ${wrongList.length ? `<button class="btn btn-primary btn-sm" data-action="quiz-retry-wrong" type="button">错题再练 (${wrongList.length})</button>` : ""}
            <button class="btn btn-secondary btn-sm" data-action="close-modal" type="button">返回继续学习</button>
          </div>
        </div>
      `, false);
      return;
    }

    const q = qz.questions[qz.index];
    const curAns = qz.currentAnswer;
    const progressPct = Math.round(((qz.index + (curAns ? 1 : 0)) / qz.questions.length) * 100);
    let bodyHtml = "";

    if (q.kind === "fill") {
      bodyHtml = `
        <div class="quiz-prompt">${esc(q.prompt)}</div>
        ${q.context_zh ? `<div class="quiz-ctx-zh">${esc(q.context_zh)}</div>` : ""}
        <div class="quiz-hint">${esc(q.hint || "")}</div>
        <div class="quiz-fill-row">
          <input class="input quiz-fill-input" id="quizFillInput" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="请输入英文单词或短语..." value="${esc(curAns ? curAns.userAnswer : "")}" ${curAns ? "disabled" : ""} />
          ${!curAns ? `<button class="btn btn-primary btn-sm" data-action="quiz-check-fill" type="button">提交</button>
          <button class="btn btn-ghost btn-sm" data-action="quiz-reveal-fill" type="button">看答案</button>` : ""}
        </div>
      `;
    } else {
      const letters = ["A", "B", "C", "D"];
      bodyHtml = `
        <div class="quiz-prompt">${esc(q.prompt)}</div>
        ${q.context_zh ? `<div class="quiz-ctx-zh">${esc(q.context_zh)}</div>` : ""}
        <div class="quiz-opts">
          ${(q.options || []).map((opt, idx) => {
            let cls = "";
            if (curAns) {
              if (opt === q.answer) cls = "is-correct";
              else if (curAns.userAnswer === opt) cls = "is-wrong";
            }
            return `
              <button class="quiz-opt-btn ${cls}" data-action="quiz-pick-opt" data-opt-idx="${idx}" type="button" ${curAns ? "disabled" : ""}>
                <span class="quiz-opt-key">${letters[idx] || idx + 1}</span>
                <span class="quiz-opt-text">${esc(opt)}</span>
              </button>
            `;
          }).join("")}
        </div>
      `;
    }

    const feedbackHtml = curAns ? `
      <div class="quiz-feedback ${curAns.correct ? "is-ok" : "is-bad"}">
        <strong>${curAns.correct ? "✓ 回答正确" : `✗ 正确答案：${esc(q.answer)}`}</strong>
        <div>${esc(q.explain || "")}</div>
      </div>
      <div class="quiz-next-row">
        <button class="btn btn-primary btn-sm" data-action="quiz-next" type="button">${qz.index + 1 < qz.questions.length ? "下一题 →" : "查看成绩单"}</button>
      </div>
    ` : "";

    openModal(`
      <div class="modal-head">
        <h3>${esc(qz.title)}</h3>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
          ${renderFontControlHtml("modal-font-ctrl")}
          <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">退出</button>
        </div>
      </div>
      <div class="quiz-wrap">
        <div class="quiz-top-meta">
          <span class="badge badge-primary">${esc(q.tag || "随堂练习")}</span>
          <span class="quiz-step-text">第 ${qz.index + 1} / ${qz.questions.length} 题</span>
        </div>
        <div class="quiz-prog-track"><div class="quiz-prog-fill" style="width:${progressPct}%"></div></div>
        ${bodyHtml}
        ${feedbackHtml}
      </div>
    `, false);

    if (q.kind === "fill" && !curAns) {
      const inp = $("#quizFillInput");
      if (inp) {
        inp.focus();
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            handleQuizFillCheck(false);
          }
        });
      }
    }
  }

  function handleQuizMcqPick(optIdx) {
    const qz = state.quiz;
    if (!qz || qz.currentAnswer) return;
    const q = qz.questions[qz.index];
    const picked = (q.options || [])[optIdx] || "";
    const ok = picked === q.answer;
    qz.currentAnswer = { kp_id: q.kp_id, title: q.title, userAnswer: picked, expected: q.answer, correct: ok };
    qz.answers.push(qz.currentAnswer);
    renderQuizModal();
  }

  function handleQuizFillCheck(revealOnly = false) {
    const qz = state.quiz;
    if (!qz || qz.currentAnswer) return;
    const q = qz.questions[qz.index];
    const inp = $("#quizFillInput");
    const raw = revealOnly ? "" : String((inp && inp.value) || "").trim();
    const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
    const ok = !revealOnly && raw.length > 0 && norm(raw) === norm(q.answer);
    qz.currentAnswer = { kp_id: q.kp_id, title: q.title, userAnswer: raw, expected: q.answer, correct: ok };
    qz.answers.push(qz.currentAnswer);
    renderQuizModal();
  }

  async function finishQuizSession() {
    const qz = state.quiz;
    if (!qz) return;
    qz.finished = true;
    qz.currentAnswer = null;
    try {
      await api("/api/quiz/submit", {
        method: "POST",
        body: {
          profile_id: activePid(),
          results: qz.answers.map((a) => ({ kp_id: a.kp_id, correct: a.correct })),
        },
      });
      if (qz.clearRecentOnFinish) {
        const doneIds = new Set(qz.answers.map((a) => a.kp_id));
        state.recentLearnedIds = state.recentLearnedIds.filter((id) => !doneIds.has(id));
      }
      refreshBoot();
      if (state.tab === "library" && state.libSub === "modules") {
        loadModules();
      }
    } catch (e) {
      showToast(e.message || "提交练习成绩失败");
    }
    renderQuizModal();
  }

  async function openMobileConnectModal() {
    openModal(`
      <div class="modal-head">
        <h3>手机专注学习版 · 同步连接</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <div style="padding:20px 8px;text-align:center;color:var(--muted-foreground)">正在获取局域网同步地址…</div>
    `, false);
    try {
      const info = await api("/api/mobile-info");
      const mUrl = info.mobile_url || `${window.location.origin}/m`;
      const c5 = info.five_star_counts || {};
      openModal(`
        <div class="modal-head">
          <h3>手机专注学习版 · 同步连接</h3>
          <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
        </div>
        <div class="mconn-body">
          <div class="mconn-url-card">
            <div class="mconn-label">同 Wi-Fi 手机浏览器直连地址（点「复制地址」或按 Ctrl+C / ⌘+C 复制）</div>
            <div class="mconn-url-row">
              <input class="mconn-url-code" id="mobileSyncUrl" type="text" readonly value="${esc(mUrl)}" aria-label="同 Wi-Fi 手机浏览器直连地址" />
              <button class="btn btn-primary btn-sm" data-action="copy-mobile-url" data-url="${esc(mUrl)}" type="button">复制地址</button>
              <a class="btn btn-secondary btn-sm" href="./m.html" target="_blank" rel="noopener">本机预览手机版</a>
            </div>
          </div>
          <div class="mconn-grid">
            <div class="mconn-item">
              <strong>默认过滤范围</strong>
              <p>手机端默认只显示 <strong>5★ 核心精选</strong>（高考 ${Number(c5.senior || 0)} 份 / 中考 ${Number(c5.junior || 0)} 份），隐藏上传与查重等管理项。</p>
            </div>
            <div class="mconn-item">
              <strong>实时双向同步</strong>
              <p>与电脑端共用同一份 <code>study.db</code>：电脑新增资料、改星级，手机刷新即现；孩子手机刷卡和标注，电脑进度立刻更新。</p>
            </div>
            <div class="mconn-item">
              <strong>像 App 一样全屏用</strong>
              <p>手机浏览器打开后点「添加到主屏幕」（iOS 点分享 → 添加到主屏幕；Android 点右上角菜单 → 添加到主屏幕），桌面上会生成「专注学堂」图标。</p>
            </div>
          </div>
        </div>
      `, false);
    } catch (e) {
      showToast(e.message || "获取手机连接地址失败");
    }
  }

  function getProfileBannerConfig(prof) {
    const rawTheme = String((prof && prof.hero_theme) || "kunpeng").trim().toLowerCase();
    const theme = Object.prototype.hasOwnProperty.call(HERO_BANNER_MAP, rawTheme) ? rawTheme : "kunpeng";
    const preset = HERO_BANNER_MAP[theme];
    const layout = (prof && prof.hero_layout === "both") ? "both" : "banner";
    const customSlogan = String((prof && prof.hero_slogan) || "").trim().slice(0, 32);
    const displaySlogan = customSlogan || preset.defaultSlogan;
    return { theme, layout, customSlogan, displaySlogan, preset };
  }

  function renderHeroBannerArtSvg(theme) {
    if (theme === "kunpeng") {
      return `
        <svg class="hb-art-svg hb-art-kunpeng" viewBox="0 0 260 120" fill="none" aria-hidden="true">
          <path class="hb-cloud-back" d="M22 96C52 80 94 74 142 82C184 89 220 79 252 60" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.26"/>
          <path class="hb-cloud-mid" d="M8 110C48 96 106 96 164 104C202 109 234 100 256 88" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.2"/>
          <g class="hb-wing-group">
            <path d="M58 76C94 42 146 20 218 14C190 36 168 52 140 62C176 58 206 49 236 35C204 66 164 80 116 82C136 86 154 88 176 85C138 100 94 96 58 76Z" fill="currentColor" opacity="0.22"/>
            <path d="M68 74C106 43 154 24 214 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.58"/>
            <path d="M104 79C144 68 186 54 228 38" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.4"/>
          </g>
          <circle class="hb-star hb-star-1" cx="228" cy="18" r="2.6" fill="currentColor" opacity="0.72"/>
          <circle class="hb-star hb-star-2" cx="182" cy="14" r="1.8" fill="currentColor" opacity="0.55"/>
          <circle class="hb-star hb-star-3" cx="240" cy="52" r="2" fill="currentColor" opacity="0.48"/>
        </svg>
      `;
    }
    if (theme === "underdog") {
      return `
        <svg class="hb-art-svg hb-art-underdog" viewBox="0 0 260 120" fill="none" aria-hidden="true">
          <g class="hb-steps-group">
            <rect class="hb-step hb-step-1" x="62" y="84" width="32" height="24" rx="5" fill="currentColor" opacity="0.18"/>
            <rect class="hb-step hb-step-2" x="102" y="66" width="32" height="42" rx="5" fill="currentColor" opacity="0.24"/>
            <rect class="hb-step hb-step-3" x="142" y="46" width="32" height="62" rx="5" fill="currentColor" opacity="0.30"/>
            <rect class="hb-step hb-step-4" x="182" y="24" width="36" height="84" rx="6" fill="currentColor" opacity="0.38"/>
          </g>
          <g class="hb-rocket-arrow">
            <path d="M58 84L118 56L150 62L218 16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
            <path d="M203 15L220 15L217 31" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"/>
          </g>
          <circle class="hb-star hb-star-1" cx="232" cy="24" r="2.8" fill="currentColor" opacity="0.75"/>
          <circle class="hb-star hb-star-2" cx="166" cy="24" r="2" fill="currentColor" opacity="0.55"/>
        </svg>
      `;
    }
    if (theme === "glacier") {
      return `
        <svg class="hb-art-svg hb-art-glacier" viewBox="0 0 260 120" fill="none" aria-hidden="true">
          <circle class="hb-ripple hb-ripple-1" cx="192" cy="60" r="24" stroke="currentColor" stroke-width="1.6" opacity="0.36"/>
          <circle class="hb-ripple hb-ripple-2" cx="192" cy="60" r="44" stroke="currentColor" stroke-width="1.3" opacity="0.24"/>
          <circle class="hb-ripple hb-ripple-3" cx="192" cy="60" r="66" stroke="currentColor" stroke-width="1.1" opacity="0.16"/>
          <polygon points="192,28 214,60 192,92 170,60" fill="currentColor" opacity="0.16"/>
          <polygon points="192,38 206,60 192,82 178,60" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>
        </svg>
      `;
    }
    return "";
  }

  function renderTopbarHeroBadge(prof) {
    const badge = $("#topbarHeroBadge");
    if (!badge) return;
    if (!prof) {
      badge.className = "topbar-hero-badge hidden";
      badge.textContent = "";
      return;
    }
    const cfg = getProfileBannerConfig(prof);
    const shouldShow = cfg.layout === "both";
    if (!shouldShow) {
      badge.className = "topbar-hero-badge hidden";
      badge.textContent = "";
      return;
    }
    badge.className = `topbar-hero-badge hb-badge-${cfg.theme}`;
    badge.title = `${cfg.preset.name} · ${cfg.displaySlogan}`;
    badge.innerHTML = `<span class="topbar-hb-dot" aria-hidden="true"></span><span class="topbar-hb-text">${esc(cfg.displaySlogan)}</span>`;
  }

  function renderTodayHeroBannerHtml(prof, stats, today, totalKp, pct) {
    const cfg = getProfileBannerConfig(prof);
    const statsLine = `累计学习 <strong class="tabular">${stats.active_days_total || 0}</strong> 天 · 已入记忆曲线 <strong class="tabular">${stats.learned_count || 0}</strong> / <span class="tabular">${totalKp.toLocaleString()}</span> 个考点 · 稳固 <strong class="tabular">${stats.mastered_count || 0}</strong> 个`;

    return `
      <section class="today-hero-banner hb-theme-${esc(cfg.theme)}" id="todayHeroBanner" data-hero-theme="${esc(cfg.theme)}" data-hero-layout="${esc(cfg.layout)}" aria-label="个人专属表头">
        <div class="hb-sheen" aria-hidden="true"></div>
        <div class="hb-art" aria-hidden="true">${renderHeroBannerArtSvg(cfg.theme)}</div>
        <div class="hb-inner">
          <div class="hb-main">
            <h1 class="hb-slogan" id="todayHeroSloganText">${esc(cfg.displaySlogan)}</h1>
            <p class="hb-sub-line">${esc(cfg.preset.sub)}</p>
            <p class="hb-stats-line">${statsLine}</p>
          </div>
          <div class="hb-side">
            <div class="hb-goal-glass tabular">
              <span class="hb-goal-label">今日专注 <strong>${formatMinutes(today.focus_seconds)}</strong> / ${prof.daily_minutes} 分钟</span>
              <span class="hb-goal-pct ${pct >= 100 ? "is-done" : ""}">${pct}%</span>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function updateHeroModalPreview() {
    const form = $("#heroBannerForm");
    const box = $("#hbPreviewBox");
    if (!form || !box) return;
    const theme = (form.querySelector('input[name="hero_theme"]:checked')?.value) || "kunpeng";
    const layout = (form.querySelector('input[name="hero_layout"]:checked')?.value) || "banner";
    const sloganInput = $("#hbSloganInput");
    const rawSlogan = sloganInput ? sloganInput.value.trim().slice(0, 32) : "";
    const preset = HERO_BANNER_MAP[theme] || HERO_BANNER_PRESETS[0];
    const displaySlogan = rawSlogan || preset.defaultSlogan;
    const counter = $("#hbSloganCount");
    if (counter) counter.textContent = `${rawSlogan.length} / 32`;

    // 选中卡片高亮同步
    form.querySelectorAll(".hb-theme-card").forEach((c) => {
      c.classList.toggle("is-selected", c.dataset.theme === theme);
    });
    form.querySelectorAll(".hb-layout-card").forEach((c) => {
      c.classList.toggle("is-selected", c.dataset.layout === layout);
    });

    box.className = `hb-preview-stage today-hero-banner hb-theme-${esc(theme)} is-preview`;
    box.innerHTML = `
      <div class="hb-sheen" aria-hidden="true"></div>
      <div class="hb-art" aria-hidden="true">${renderHeroBannerArtSvg(theme)}</div>
      <div class="hb-preview-content">
        <span class="hb-preview-mode-tag">${layout === "both" ? "首页横幅 + 顶栏徽章" : "仅首页立体横幅"}</span>
        <div class="hb-slogan hb-preview-slogan"></div>
        <div class="hb-sub-line">${esc(preset.sub)}</div>
      </div>
    `;
    const sloganNode = box.querySelector(".hb-preview-slogan");
    if (sloganNode) sloganNode.textContent = displaySlogan;
  }

  /**
   * 生成内嵌于「个人信息与账号设置」页的个性表头选择区（鲲鹏 / 菜鸡 / 静水 3 选 1 + 展示方式 + 自定义标语）。
   */
  function renderHeroBannerSectionHtml(prof) {
    if (!prof) return "";
    const cfg = getProfileBannerConfig(prof);

    const themeCardsHtml = HERO_BANNER_PRESETS.map((p) => `
      <label class="hb-theme-card ${cfg.theme === p.id ? "is-selected" : ""}" data-theme="${esc(p.id)}">
        <input type="radio" name="hero_theme" value="${esc(p.id)}" ${cfg.theme === p.id ? "checked" : ""} />
        <span class="hb-swatch hb-swatch-${esc(p.id)}" aria-hidden="true"></span>
        <span class="hb-theme-info">
          <span class="hb-theme-name">${esc(p.name)}</span>
          <span class="hb-theme-meta">${esc(p.tag)}</span>
          <span class="hb-theme-sample">「${esc(p.defaultSlogan)}」</span>
        </span>
      </label>
    `).join("");

    const quickChipsHtml = HERO_QUICK_SLOGANS.map((s) => `
      <button class="hb-slogan-chip" data-action="pick-hero-slogan" data-slogan="${esc(s)}" type="button">${esc(s)}</button>
    `).join("");

    return `
      <div class="sec-section-head">
        <h4>个性表头设置</h4>
        <span>按当前学习档案（${esc(prof.name)}）独立保存，电脑端与手机端 /m 实时同步</span>
      </div>

      <div id="hbPreviewBox" class="hb-preview-stage" aria-live="polite"></div>

      <form id="heroBannerForm" class="hb-modal-form">
        <div class="hb-form-sec">
          <div class="hb-form-label">1. 选择主题风格（3 种可选）</div>
          <div class="hb-theme-grid">${themeCardsHtml}</div>
        </div>

        <div class="hb-form-sec">
          <div class="hb-form-label">2. 展示方式（2 种可选）</div>
          <div class="hb-layout-grid">
            <label class="hb-layout-card ${cfg.layout === "banner" ? "is-selected" : ""}" data-layout="banner">
              <input type="radio" name="hero_layout" value="banner" ${cfg.layout === "banner" ? "checked" : ""} />
              <span class="hb-layout-title">仅「今天」首页立体横幅 <span class="badge badge-primary">推荐</span></span>
              <span class="hb-layout-desc">顶栏保持极简清爽，刷题背词零干扰</span>
            </label>
            <label class="hb-layout-card ${cfg.layout === "both" ? "is-selected" : ""}" data-layout="both">
              <input type="radio" name="hero_layout" value="both" ${cfg.layout === "both" ? "checked" : ""} />
              <span class="hb-layout-title">首页立体横幅 + 顶栏小徽章</span>
              <span class="hb-layout-desc">切到模块、资料库与进度页也能看到专属称号</span>
            </label>
          </div>
        </div>

        <div class="hb-form-sec">
          <div class="hb-form-label-row">
            <label class="hb-form-label" for="hbSloganInput">3. 个人专属标语（留空则使用所选主题默认口号）</label>
            <span class="hb-slogan-count tabular" id="hbSloganCount">${cfg.customSlogan.length} / 32</span>
          </div>
          <div class="hb-slogan-input-row">
            <input class="input grow" id="hbSloganInput" name="hero_slogan" type="text" maxlength="32" value="${esc(cfg.customSlogan)}" placeholder="例如：鲲鹏扶摇而上三万里 / 菜鸡冲关大逆袭" />
            <button class="btn btn-ghost btn-sm" data-action="clear-hero-slogan" type="button">用主题默认</button>
          </div>
          <div class="hb-slogan-chips">${quickChipsHtml}</div>
        </div>

        <div class="sec-actions">
          <button class="btn btn-primary btn-sm" id="hbSaveBtn" type="submit">保存表头设置</button>
        </div>
      </form>
    `;
  }

  function openHeroBannerModal() {
    if (!state.boot || !state.boot.active_profile) return;
    if (window.ZXAuth && window.ZXAuth.openAccountSecurityModal) {
      window.ZXAuth.openAccountSecurityModal("banner");
      return;
    }
    const secHtml = renderHeroBannerSectionHtml(state.boot.active_profile);
    openModal(`
      <div class="modal-head">
        <h3>个性表头设置</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      ${secHtml}
    `, false);
    updateHeroModalPreview();
  }

  function renderTopbar() {
    syncMobileBodyClass();
    syncMobileTabbarActive();
    if (!state.boot || !state.boot.active_profile) return;
    const prof = state.boot.active_profile;
    const acc = currentAccount();
    const allowedStages = (acc && Array.isArray(acc.allowed_stages) && acc.allowed_stages.length)
      ? acc.allowed_stages
      : ["senior", "junior"];

    $("#activeAvatar").textContent = (prof.name || "学").slice(0, 1);
    $("#activeAvatar").style.background = prof.avatar_color || "#2b6cb0";
    $("#activeName").textContent = `${prof.name} · ${prof.grade}`;
    renderTopbarHeroBadge(prof);
    const sw = $("#subjectPill");
    if (sw) {
      sw.querySelectorAll(".stage-sw-btn").forEach((btn) => {
        const allow = allowedStages.includes(btn.dataset.stage);
        btn.classList.toggle("hidden", !allow);
        btn.classList.toggle("active", btn.dataset.stage === prof.stage);
      });
    }

    const adminBtn = $("#navAdminBtn");
    if (adminBtn) adminBtn.classList.toggle("hidden", !isSuperAdmin());

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === state.tab);
    });
    syncMobileBodyClass();
    syncMobileTabbarActive();
    renderProfileMenu();
  }

  function renderProfileMenu() {
    const menu = $("#profileMenu");
    if (!state.boot) return;
    const pid = activePid();
    const acc = currentAccount();
    const identTags = [];
    if (acc) {
      if (acc.phone_masked) identTags.push(`手机 ${acc.phone_masked}`);
      if (acc.wechat_id) identTags.push(`微信 ${acc.wechat_id}`);
      if (acc.email_masked) identTags.push(`邮箱 ${acc.email_masked}`);
      if (!identTags.length && acc.username) identTags.push(`账号 ${acc.username}`);
    }
    const accHeadHtml = acc ? `
      <div class="profile-acc-card">
        <div class="profile-acc-top">
          <strong>${esc(acc.display_name || acc.username || "当前账号")}</strong>
          <span class="badge ${acc.is_admin ? "badge-primary" : ""}">${acc.is_admin ? "超级管理员" : esc(acc.partition_name || "学习分区")}</span>
        </div>
        ${identTags.length ? `<div class="profile-acc-idents">${esc(identTags.join(" · "))}</div>` : ""}
      </div>
      <div class="profile-menu-sep"></div>
    ` : "";

    const listHtml = state.boot.profiles.map((p) => {
      const isCur = p.id === pid;
      return `
        <button class="profile-option ${isCur ? "active" : ""}" data-action="switch-profile" data-pid="${esc(p.id)}" type="button" role="menuitem">
          <span class="profile-option-main">
            <span class="avatar-dot" style="background:${esc(p.avatar_color || "#2b6cb0")}">${esc((p.name || "学").slice(0, 1))}</span>
            <span>
              <div style="font-weight:600;line-height:1.25">${esc(p.name)}</div>
              <div class="profile-option-meta">${esc(p.grade)} · 每天 ${esc(p.daily_minutes)} 分钟</div>
            </span>
          </span>
          ${isCur ? '<span class="badge badge-primary">当前</span>' : ""}
        </button>
      `;
    }).join("");

    menu.innerHTML = `
      ${accHeadHtml}
      <div class="profile-menu-label">本账号下的学习档案（进度完全隔离）</div>
      ${listHtml}
      <div class="profile-menu-sep"></div>
      <button class="profile-option" data-action="edit-current-profile" type="button" role="menuitem">
        <span>修改当前档案设置</span>
      </button>
      <button class="profile-option" data-action="new-profile" type="button" role="menuitem">
        <span style="color:var(--primary);font-weight:600">+ 新建学习档案</span>
      </button>
      <div class="profile-menu-sep"></div>
      <button class="profile-option" data-action="open-account-security" type="button" role="menuitem">
        <span>个人信息与设置（个性表头 / 绑定 / 改密）</span>
      </button>
      ${isSuperAdmin() ? `
        <button class="profile-option" data-action="open-admin-panel" type="button" role="menuitem">
          <span style="color:var(--primary);font-weight:600">账号与分区管理后台</span>
        </button>
      ` : ""}
      <button class="profile-option profile-option-danger" data-action="auth-logout" type="button" role="menuitem">
        <span>退出登录</span>
      </button>
    `;
  }

  function switchTab(tab) {
    if (tab === "admin" && !isSuperAdmin()) {
      showToast("仅超级管理员可访问账号与分区管理");
      return;
    }
    state.tab = tab;
    syncViewVisibility();
    renderTopbar();
    renderCurrentTab();
    syncKpSpotlightUI();
  }

  function renderCurrentTab() {
    if (!state.boot) return;
    if (state.tab === "today") {
      renderToday();
      loadTodaySidePanel();
    } else if (state.tab === "progress") {
      renderProgress();
      loadAnnotations();
    } else if (state.tab === "library") {
      if (state.libSub === "dedup" && !isSuperAdmin()) state.libSub = "sources";
      renderLibraryShell();
      if (state.libSub === "modules") loadModules();
      else if (state.libSub === "dedup") loadDedup();
      else loadSources();
    } else if (state.tab === "admin") {
      if (window.ZXAuth && window.ZXAuth.renderAdminPanel) {
        window.ZXAuth.renderAdminPanel(false);
      }
    }
  }

  // ── 视图一：「今天」（高考/中考备考工作台：任务队列 + 五大模块直达 + 记忆曲线与重点标注） ──
  function renderToday() {
    const { active_profile: prof, active_session: sess, today, stats, facets, forecast_7d } = state.boot;
    const goalSec = Math.max(60, Number(prof.daily_minutes || 15) * 60);
    const pct = Math.min(100, Math.round((Number(today.focus_seconds || 0) / goalSec) * 100));
    const hasResume = !!(sess && sess.cards && sess.index < sess.cards.length);
    const totalCards = hasResume ? sess.cards.length : Number(prof.micro_pack_size || 8);
    const maxDue = Math.max(1, ...(forecast_7d || []).map((d) => d.due));

    const primaryBtnText = hasResume
      ? `继续刚才第 ${sess.index + 1} / ${sess.cards.length} 张`
      : `开始今日专练（${totalCards} 张微卡 · 约 4 分钟）`;
    const primaryAction = hasResume ? "resume-pack" : "start-smart-pack";
    const descText = hasResume
      ? `断点已保存：「${sess.title || "今日智能微卡包"}」可直接续学，无需重来。`
      : `系统按 SM-2 记忆曲线自动混排：优先推送重点巩固与到期复习，再穿插考纲高频新知。`;

    const modKeys = ["vocab", "phrase", "grammar", "longsent", "translation", "reading_comp", "cloze", "reading", "writing"];
    const totalKp = modKeys.reduce((sum, k) => sum + Number((facets && facets[k] && facets[k].total) || 0), 0);
    const moduleCardsHtml = modKeys.map((k) => {
      const m = FACET_META[k];
      const f = (facets && facets[k]) || { total: 0, touched: 0, steady: 0 };
      const touchedPct = f.total ? Math.min(100, Math.round((f.touched / f.total) * 100)) : 0;
      return `
        <article class="module-deck-card">
          <div>
            <div class="module-deck-head">
              <span class="module-deck-title">${esc(m.label)}</span>
              <span class="badge tabular">${f.touched} / ${f.total}</span>
            </div>
            <div class="module-deck-desc">${esc(prof.stage === "junior" && m.juniorDesc ? m.juniorDesc : m.desc)}</div>
          </div>
          <div class="today-progress-track">
            <div class="today-progress-fill" style="width:${touchedPct}%"></div>
          </div>
          <div class="module-deck-foot">
            <span class="tabular" style="font-size:12px;color:var(--muted-foreground)">稳固 ${f.steady} · 覆盖 ${touchedPct}%</span>
            <div style="display:flex;gap:6px">
              <button class="btn btn-ghost btn-sm" data-action="browse-facet" data-facet="${k}" type="button">目录</button>
              <button class="btn btn-secondary btn-sm" data-action="start-facet-pack" data-facet="${k}" type="button">开刷</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    const fcHtml = (forecast_7d || []).map((d, idx) => {
      const h = Math.max(8, Math.round((d.due / maxDue) * 100));
      return `
        <div class="fc-col tabular">
          <span class="fc-num">${d.due}</span>
          <div class="fc-bar-track">
            <div class="fc-bar ${idx === 0 ? "is-today" : ""}" style="height:${h}%"></div>
          </div>
          <span class="fc-label">${idx === 0 ? "今天" : shortDay(d.day)}</span>
        </div>
      `;
    }).join("");

    const acc = currentAccount();
    const mustChgBanner = acc && acc.must_change_password ? `
      <div class="sec-warn-banner" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span><strong>安全建议：</strong>你正在使用初始或重置密码，建议修改为自己的专属密码并绑定手机号 / 微信 ID。</span>
        <button class="btn btn-primary btn-sm" data-action="open-account-security" type="button">立即设置</button>
      </div>
    ` : "";
    const canUp = isSuperAdmin() || Boolean(acc && acc.can_upload);
    const upLabel = isSuperAdmin() ? "+ 新增资料并整合" : "+ 上传我的私有资料";

    $("#viewToday").innerHTML = `
      <div class="today-wrap">
        ${mustChgBanner}
        ${renderTodayHeroBannerHtml(prof, stats, today, totalKp, pct)}

        <div class="workbench-grid">
          <div class="workbench-main">
            <section class="hero-focus-card">
              <div class="hero-focus-top">
                <div>
                  <span class="badge ${hasResume ? "badge-success" : "badge-primary"}">
                    ${hasResume ? "已保存断点 · 原位继续" : "今日记忆曲线任务"}
                  </span>
                  <h2 class="hero-focus-title">${hasResume ? esc(sess.title || "未完成的微卡包") : "无干扰专注微卡 · 一次只处理一个考点"}</h2>
                  <p class="hero-focus-desc">${esc(descText)}</p>
                </div>
              </div>

              <div class="queue-stats-row tabular">
                <div class="q-stat">
                  <div class="q-stat-label">今日到期复习</div>
                  <div class="q-stat-val">${stats.due_count || 0}</div>
                </div>
                <div class="q-stat">
                  <div class="q-stat-label">重点巩固池</div>
                  <div class="q-stat-val">${stats.focus_count || 0}</div>
                </div>
                <div class="q-stat">
                  <div class="q-stat-label">今日已完成</div>
                  <div class="q-stat-val">${today.cards_done || 0} <span style="font-size:12px;font-weight:500;color:var(--muted-foreground)">张</span></div>
                </div>
                <div class="q-stat">
                  <div class="q-stat-label">彩笔标注本</div>
                  <div class="q-stat-val">${stats.annotation_count || 0}</div>
                </div>
              </div>

              <div class="today-progress-track" aria-label="今日目标进度">
                <div class="today-progress-fill" style="width:${pct}%"></div>
              </div>

              <div class="hero-actions">
                <button class="btn btn-primary btn-lg" data-action="${primaryAction}" type="button">
                  ${esc(primaryBtnText)}
                </button>
                ${hasResume ? `<button class="btn btn-secondary" data-action="restart-smart-pack" type="button">换一组新包</button>` : ""}
                <button class="btn btn-secondary" data-action="start-blitz" type="button">60 秒词义速刷</button>
                <button class="btn btn-secondary" data-action="start-focus-pool" type="button" ${stats.focus_count === 0 ? "disabled" : ""}>
                  重点巩固（${stats.focus_count || 0}）
                </button>
              </div>
            </section>

            <section class="panel card-pad">
              <div class="section-bar">
                <h2>${prof.stage === "junior" ? "九大中考英语模块" : "九大高考英语模块"}（已整合 ${totalKp.toLocaleString()} 个考点）</h2>
                <button class="btn btn-ghost btn-sm" data-action="go-library-modules" type="button">查看全部目录</button>
              </div>
              <div class="module-deck-grid">${moduleCardsHtml}</div>
            </section>
          </div>

          <aside class="workbench-side">
            <section class="panel card-pad">
              <div class="section-bar">
                <h2>未来 7 天复习曲线负荷</h2>
                <span class="badge">SM-2</span>
              </div>
              <div class="forecast-bars compact">${fcHtml}</div>
            </section>

            <section class="panel card-pad">
              <div class="section-bar">
                <h2>重点巩固与最近标注</h2>
                <button class="btn btn-ghost btn-sm" data-action="go-progress" type="button">全部</button>
              </div>
              <div class="mini-list" id="todaySideList">
                <div style="font-size:13px;color:var(--muted-foreground)">加载中...</div>
              </div>
            </section>

            <section class="panel card-pad">
              <div class="section-bar">
                <h2>原始资料库与增量整合</h2>
                <button class="btn btn-ghost btn-sm" data-action="go-library-sources" type="button">浏览</button>
              </div>
              <div class="source-quick-grid tabular">
                <div class="source-quick-stat">
                  <span style="font-size:12px;color:var(--muted-foreground)">已分类登记资料</span>
                  <strong>${Number(stats.sources_total || 0).toLocaleString()} 份</strong>
                </div>
                <div class="source-quick-stat">
                  <span style="font-size:12px;color:var(--muted-foreground)">已拆解整合入库</span>
                  <strong>${Number(stats.sources_integrated || 0).toLocaleString()} 份</strong>
                </div>
              </div>
              <div style="margin-top:10px;display:flex;gap:8px">
                ${canUp ? `<button class="btn btn-secondary btn-sm" style="flex:1" data-action="open-upload-modal" type="button">${upLabel}</button>` : ""}
                <button class="btn btn-ghost btn-sm" style="${canUp ? "" : "flex:1"}" data-action="go-library-sources" type="button">按学校/年份查</button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    `;
  }

  function renderTodaySidePanelData(box, data) {
    const focusItems = (data.focus_items || []).slice(0, 3);
    const anns = (data.annotations || []).slice(0, 3);
    if (!focusItems.length && !anns.length) {
      box.innerHTML = `<div style="font-size:13px;color:var(--muted-foreground);line-height:1.55">暂无积压重点。刷卡或看讲义时，划选词句用四色荧光笔标注，或点「再见几次」都会自动汇入此处。</div>`;
      return;
    }
    const parts = [];
    focusItems.forEach((it) => {
      parts.push(`
        <div class="mini-item">
          <div class="mini-item-top">
            <strong class="kp-title-cell" data-action="open-kp" data-kp-id="${it.id}">${esc(it.title)}</strong>
            <span class="badge">待巩固</span>
          </div>
          <div class="mini-item-sub">${esc(it.summary)}</div>
        </div>
      `);
    });
    anns.forEach((a) => {
      parts.push(`
        <div class="mini-item">
          <div class="mini-item-top">
            <span class="ann-quote pen-${esc(a.pen_color || "yellow")}" style="font-size:12.5px">${esc(a.quote_text)}</span>
            ${a.kp_id ? `<button class="btn btn-ghost btn-sm" style="height:24px;padding:0 6px;font-size:12px" data-action="open-kp" data-kp-id="${a.kp_id}" type="button">详情</button>` : ""}
          </div>
          ${a.note_text ? `<div class="mini-item-sub">${esc(a.note_text)}</div>` : ""}
        </div>
      `);
    });
    box.innerHTML = parts.join("");
  }

  async function loadTodaySidePanel() {
    const box = $("#todaySideList");
    if (!box) return;
    // 首屏若已随 bootstrap 一并下发 today_side，直接同步渲染，省去一次串行请求（使用后清除以保证切回时可刷新）
    if (state.boot && state.boot.today_side) {
      const inlineSide = state.boot.today_side;
      state.boot.today_side = null;
      renderTodaySidePanelData(box, inlineSide);
      return;
    }
    const seq = ++state.reqSeq.side;
    const pid = activePid();
    try {
      const data = await api(`/api/annotations?profile_id=${encodeURIComponent(pid)}`);
      if (seq !== state.reqSeq.side || activePid() !== pid || state.tab !== "today") return;
      state.annData = data;
      renderTodaySidePanelData(box, data);
    } catch (_) {}
  }

  // ── 专注微卡流（隐藏主导航，单屏单卡，支持键盘与划词标注） ──
  async function startPack({ facet = "", module_group = "", mode = "smart" } = {}) {
    try {
      const res = await api("/api/session/start", {
        method: "POST",
        body: { profile_id: activePid(), facet: facet || null, module_group: module_group || null, mode },
      });
      if (!res.session || !res.session.cards || res.session.cards.length === 0) {
        showToast("这一组暂时没有可学的卡片");
        return;
      }
      openPackOverlay(res.session);
    } catch (e) {
      showToast(e.message);
    }
  }

  function openPackOverlay(sessionObj) {
    state.focusMode = "pack";
    state.session = sessionObj;
    state.cardRevealed = false;
    state.packJustDone = null;
    state.isSubmittingGrade = false;
    state.cardShownAt = Date.now();
    $("#focusOverlay").classList.remove("hidden");
    syncScrollLock();
    try {
      renderFocusOverlay();
    } catch (err) {
      closeFocusOverlay(false);
      showToast(`微卡渲染失败：${err.message || err}`);
    }
  }

  function closeFocusOverlay(refresh = true) {
    if (state.blitzTimer) {
      clearInterval(state.blitzTimer);
      state.blitzTimer = null;
    }
    if (state.blitzNextTimer) {
      clearTimeout(state.blitzNextTimer);
      state.blitzNextTimer = null;
    }
    state.focusMode = null;
    state.blitz = null;
    state.packJustDone = null;
    state.isSubmittingGrade = false;
    hidePenPopover();
    hideDictPopover();
    const fo = $("#focusOverlay");
    fo.classList.add("hidden");
    fo.innerHTML = "";
    syncScrollLock();
    if (refresh) loadBootstrap();
  }

  function renderFocusOverlay() {
    const box = $("#focusOverlay");
    if (state.focusMode === "blitz") {
      renderBlitzOverlay(box);
      return;
    }
    if (state.packJustDone) {
      const done = state.packJustDone;
      box.innerHTML = `
        <div class="focus-topbar">
          <span class="badge badge-success">本包已完成</span>
          <button class="btn btn-ghost btn-sm" data-action="exit-focus" type="button">返回首页</button>
        </div>
        <div class="focus-stage">
          <div class="micro-card done-card">
            <img class="done-illus" src="./empty-done.png" alt="完成微卡包插画" />
            <h2 style="margin:0;font-size:24px">太稳了，这一包已经收完</h2>
            <p style="margin:0;color:var(--muted-foreground)">
              刚刚完成「${esc(done.title)}」，共 ${done.count} 次记忆推进。随时可以歇口气，或者再来一包。
            </p>
            <div class="hero-actions" style="justify-content:center">
              <button class="btn btn-primary btn-lg" data-action="start-smart-pack" type="button">再来一包微卡</button>
              <button class="btn btn-secondary btn-lg" data-action="exit-focus" type="button">先休息一下</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const s = state.session;
    if (!s || !s.cards || s.index >= s.cards.length) {
      closeFocusOverlay(true);
      return;
    }
    const card = s.cards[s.index];
    const detail = card.detail || {};
    const total = s.cards.length;
    const pct = Math.round((s.index / total) * 100);
    const fMeta = FACET_META[card.facet] || { label: card.facet };
    const isTranslation = card.facet === "translation";
    const isLongSent = (card.facet === "longsent" || card.facet === "grammar") && detail && detail.sentence;
    const trFields = isTranslation ? extractTranslationFields(card) : null;
    const cardDisplayTitle = isTranslation ? (trFields.zhPrompt || card.title) : (isLongSent ? detail.sentence : card.title);
    const isLong = (cardDisplayTitle || "").length > 26;
    const examples = Array.isArray(detail.examples) ? detail.examples : (detail.example ? [detail.example] : []);
    const refs = Array.isArray(card.source_refs) ? card.source_refs : [];

    box.innerHTML = `
      <div class="focus-topbar">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-secondary btn-sm" data-action="pause-focus" type="button">暂停并保存断点</button>
          <span style="font-size:13px;color:var(--muted-foreground)">${esc(s.title || "专注微卡")}</span>
        </div>
        <div class="tabular" style="font-size:13.5px;font-weight:600;color:var(--muted-foreground)">
          第 ${s.index + 1} / ${total} 张
        </div>
      </div>

      <div class="focus-bar-wrap">
        <div class="today-progress-track">
          <div class="today-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="focus-stage">
        <article class="micro-card ${card.facet === "reading" ? "is-reading" : ""}" data-kp-id="${card.id}" data-context-title="${esc(cardDisplayTitle)}">
          <div class="micro-card-meta">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="badge badge-primary">${esc(card.queue_reason || "微卡")}</span>
              <span class="badge">${esc(fMeta.label)}</span>
              ${card.module_group ? `<span class="badge">${esc(card.module_group)}</span>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <button class="btn btn-ghost btn-sm" data-action="speak-card" data-text="${esc(cardDisplayTitle)}" type="button">朗读</button>
              <button class="btn btn-ghost btn-sm" data-action="quick-annotate-card" type="button">荧光笔标注</button>
            </div>
          </div>

          <div>
            <h1 class="micro-word ${isLong ? "long-title" : ""}" data-annotatable="1">${esc(cardDisplayTitle)}</h1>
            <div class="micro-sub">
              ${card.subtitle ? `<span>${esc(card.subtitle)}</span>` : ""}
              ${card.box > 0
                ? `<span>· 记忆档位 Lv.${card.box}</span>`
                : (card.needs_focus || card.reps > 0)
                  ? "<span>· 重点巩固中</span>"
                  : "<span>· 新接触</span>"}
            </div>
          </div>

          ${!state.cardRevealed ? `
            <div style="padding-top:12px">
              <button class="btn btn-primary btn-lg" style="width:100%" data-action="reveal-card" type="button">
                先想一想，点击查看解析（空格键）
              </button>
            </div>
          ` : `
            <div class="reveal-box">
              ${card.facet === "reading"
                ? renderBilingualTableHtml(card, true)
                : isTranslation
                  ? renderTranslationCardHtml(card, true)
                  : isLongSent
                    ? renderLongSentenceHtml(card, true)
                    : ((card.facet === "reading_comp" || card.facet === "cloze") && Array.isArray(detail.paragraphs) && detail.paragraphs.length)
                      ? renderExamPassageHtml(card, true)
                      : (Array.isArray(detail.rules) && detail.rules.length)
                        ? renderGrammarRulesHtml(card, true)
                        : card.facet === "writing"
                          ? renderWritingTemplateHtml(card, true)
                          : `<div class="meaning-main" data-annotatable="1">${esc(card.summary || "（暂无简明释义）")}</div>${card.facet === "vocab" ? renderVocabEnrichHtml(card) : ""}`}

              ${examples.length ? `
                <div class="example-block" data-annotatable="1">
                  ${renderExamplesHtml(examples.slice(0, 3))}
                </div>
              ` : ""}

              ${renderNotesText(detail) ? `
                <div class="example-block" data-annotatable="1" style="white-space:pre-line">
                  ${esc(renderNotesText(detail))}
                </div>
              ` : ""}

              ${refs.length ? `
                <div class="selectable-hint">
                  ${renderSourceRefsHtml(refs, { limit: 2, prefix: "资料出处：", inlineSpan: true })}
                  <span>单击例句单词查释义 · 划选任意词句用四色荧光笔标注</span>
                </div>
              ` : `
                <div class="selectable-hint">
                  <span>单击例句单词查释义 · 划选任意词句用四色荧光笔标注</span>
                </div>
              `}

              <div class="grade-row">
                <button class="grade-btn g-again" data-action="grade-card" data-grade="1" type="button">
                  <span class="g-title">再见几次</span>
                  <span class="g-sub">键 1 · 本包尾再看一次</span>
                </button>
                <button class="grade-btn g-fuzzy" data-action="grade-card" data-grade="2" type="button">
                  <span class="g-title">有点印象</span>
                  <span class="g-sub">键 2 · 明天再巩固</span>
                </button>
                <button class="grade-btn g-solid" data-action="grade-card" data-grade="3" type="button">
                  <span class="g-title">稳了</span>
                  <span class="g-sub">键 3 · 按记忆曲线延后</span>
                </button>
              </div>
            </div>
          `}
        </article>
      </div>
    `;
  }

  async function answerCurrentCard(grade) {
    if (state.isSubmittingGrade || !state.session || !state.session.cards) return;
    const card = state.session.cards[state.session.index];
    if (!card) return;
    state.isSubmittingGrade = true;
    const elapsed = Math.max(1, Math.round((Date.now() - state.cardShownAt) / 1000));
    const reqPid = activePid();
    hidePenPopover();
    try {
      const res = await api("/api/session/answer", {
        method: "POST",
        body: {
          profile_id: reqPid,
          kp_id: card.id,
          grade,
          seconds: elapsed,
          session_id: state.session.session_id || "",
          card_index: state.session.index,
        },
      });
      if (activePid() !== reqPid || state.focusMode !== "pack") return;
      if (res.pack_completed) {
        state.packJustDone = {
          title: state.session.title || "今日微卡包",
          count: state.session.cards.length,
        };
        state.session = null;
      } else if (res.session) {
        state.session = res.session;
        state.cardRevealed = false;
        state.cardShownAt = Date.now();
      }
      renderFocusOverlay();
    } catch (e) {
      showToast(e.message);
    } finally {
      state.isSubmittingGrade = false;
    }
  }

  // ── 60 秒闪电快刷 ────────────────────────────────────
  async function startBlitz() {
    try {
      const res = await api(`/api/blitz?profile_id=${encodeURIComponent(activePid())}`);
      if (!res.questions || !res.questions.length) {
        showToast("暂无可用快刷题库");
        return;
      }
      state.focusMode = "blitz";
      state.blitz = {
        questions: res.questions,
        index: 0,
        leftSec: 60,
        results: [],
        locked: false,
        picked: null,
        finished: false,
      };
      $("#focusOverlay").classList.remove("hidden");
      syncScrollLock();
      renderFocusOverlay();

      clearInterval(state.blitzTimer);
      state.blitzTimer = setInterval(() => {
        if (!state.blitz || state.blitz.finished) return;
        state.blitz.leftSec -= 1;
        const tEl = $("#blitzSecText");
        if (tEl) tEl.textContent = `${state.blitz.leftSec}s`;
        if (state.blitz.leftSec <= 0) finishBlitz();
      }, 1000);
    } catch (e) {
      showToast(e.message);
    }
  }

  function renderBlitzOverlay(box) {
    const b = state.blitz;
    if (!b) return;
    if (b.finished) {
      const correct = b.results.filter((r) => r.correct).length;
      box.innerHTML = `
        <div class="focus-topbar">
          <span class="badge badge-success">60 秒热身完成</span>
          <button class="btn btn-ghost btn-sm" data-action="exit-focus" type="button">返回首页</button>
        </div>
        <div class="focus-stage">
          <div class="micro-card done-card">
            <img class="done-illus" src="./empty-done.png" alt="热身完成插画" />
            <h2 style="margin:0;font-size:24px">60 秒过招 <span class="tabular">${b.results.length}</span> 词，稳稳拿下 <span class="tabular">${correct}</span> 个</h2>
            <p style="margin:0;color:var(--muted-foreground)">没选对的词已经温和放入「重点巩固池」，随时可以再刷。</p>
            <div class="hero-actions" style="justify-content:center">
              <button class="btn btn-primary btn-lg" data-action="start-smart-pack" type="button">趁热打铁：来一包微卡</button>
              <button class="btn btn-secondary btn-lg" data-action="exit-focus" type="button">回到今天</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const q = b.questions[b.index];
    box.innerHTML = `
      <div class="focus-topbar">
        <button class="btn btn-secondary btn-sm" data-action="exit-focus" type="button">结束热身</button>
        <div class="tabular" style="display:flex;align-items:center;gap:12px;font-weight:700">
          <span>已刷 ${b.results.length} 题</span>
          <span class="badge badge-primary" id="blitzSecText">${b.leftSec}s</span>
        </div>
      </div>
      <div class="focus-stage">
        <article class="micro-card">
          <div class="micro-card-meta">
            <span class="badge badge-primary">60 秒闪电快刷</span>
            <button class="btn btn-ghost btn-sm" data-action="speak-card" data-text="${esc(q.title)}" type="button">朗读</button>
          </div>
          <div>
            <h1 class="micro-word">${esc(q.title)}</h1>
            ${q.subtitle ? `<div class="micro-sub">${esc(q.subtitle)}</div>` : ""}
          </div>
          <div class="blitz-choices">
            ${q.choices.map((ch, idx) => {
              let cls = "choice-btn";
              if (b.locked) {
                if (ch === q.answer) cls += " is-correct";
                else if (ch === b.picked) cls += " is-wrong";
              }
              return `<button class="${cls}" data-action="pick-blitz" data-idx="${idx}" type="button" ${b.locked ? "disabled" : ""}><span class="choice-key tabular">${idx + 1}</span><span>${esc(ch)}</span></button>`;
            }).join("")}
          </div>
        </article>
      </div>
    `;
  }

  function pickBlitzChoice(choiceIdx) {
    const b = state.blitz;
    if (!b || b.locked || b.finished) return;
    const q = b.questions[b.index];
    const picked = q.choices[choiceIdx];
    const ok = picked === q.answer;
    b.locked = true;
    b.picked = picked;
    b.results.push({ kp_id: q.id, correct: ok });
    renderFocusOverlay();

    clearTimeout(state.blitzNextTimer);
    state.blitzNextTimer = setTimeout(() => {
      state.blitzNextTimer = null;
      if (!state.blitz || state.blitz.finished || state.focusMode !== "blitz") return;
      b.index += 1;
      b.locked = false;
      b.picked = null;
      if (b.index >= b.questions.length) finishBlitz();
      else renderFocusOverlay();
    }, ok ? 320 : 650);
  }

  async function finishBlitz() {
    if (!state.blitz || state.blitz.finished) return;
    state.blitz.finished = true;
    clearInterval(state.blitzTimer);
    clearTimeout(state.blitzNextTimer);
    state.blitzTimer = null;
    state.blitzNextTimer = null;
    try {
      if (state.blitz.results.length) {
        await api("/api/blitz/finish", {
          method: "POST",
          body: { profile_id: activePid(), results: state.blitz.results },
        });
      }
    } catch (_) {}
    renderFocusOverlay();
  }

  // ── 视图二：「我的进度」 ──────────────────────────────
  function renderProgress() {
    const { active_profile: prof, stats, footprint_14d, forecast_7d, facets } = state.boot;
    const maxDue = Math.max(1, ...forecast_7d.map((d) => d.due));

    const fpHtml = footprint_14d.map((d) => {
      const c = Number(d.cards_done || 0);
      const lv = c === 0 ? "" : c < 6 ? "lv-1" : c < 16 ? "lv-2" : "lv-3";
      return `
        <div class="fp-cell" title="${esc(d.day)}：完成 ${c} 张微卡">
          <div class="fp-box ${lv}"></div>
          <span class="fp-day tabular">${esc(d.day.slice(8))}</span>
        </div>
      `;
    }).join("");

    const fcHtml = forecast_7d.map((d, idx) => {
      const h = Math.max(8, Math.round((d.due / maxDue) * 100));
      return `
        <div class="fc-col tabular">
          <span class="fc-num">${d.due}</span>
          <div class="fc-bar-track">
            <div class="fc-bar ${idx === 0 ? "is-today" : ""}" style="height:${h}%"></div>
          </div>
          <span class="fc-label">${idx === 0 ? "今天" : shortDay(d.day)}</span>
        </div>
      `;
    }).join("");

    const modKeys = ["vocab", "phrase", "grammar", "longsent", "translation", "reading_comp", "cloze", "reading", "writing"];
    const modHtml = modKeys.map((k) => {
      const m = FACET_META[k];
      const f = facets[k] || { total: 0, touched: 0, steady: 0 };
      const pct = f.total ? Math.min(100, Math.round((f.touched / f.total) * 100)) : 0;
      return `
        <div class="mod-stat-card">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <span class="mod-stat-title">${esc(m.label)}</span>
            <span class="badge tabular">${pct}%</span>
          </div>
          <div class="today-progress-track">
            <div class="today-progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="mod-stat-nums tabular">已接触 ${f.touched} / ${f.total} · 稳固 ${f.steady}</div>
        </div>
      `;
    }).join("");

    $("#viewProgress").innerHTML = `
      <div class="section-stack">
        <div class="kpi-grid tabular">
          <div class="panel kpi-card">
            <div class="kpi-label">累计点亮天数（永不清零）</div>
            <div class="kpi-value">${stats.active_days_total}</div>
            <div class="kpi-note">${esc(prof.name)} 的专属成长记录</div>
          </div>
          <div class="panel kpi-card">
            <div class="kpi-label">已接触 / 稳固掌握</div>
            <div class="kpi-value">${stats.learned_count} / ${stats.mastered_count}</div>
            <div class="kpi-note">达到 Lv.4 以上计为稳固</div>
          </div>
          <div class="panel kpi-card">
            <div class="kpi-label">到期复习 + 重点巩固</div>
            <div class="kpi-value">${stats.due_count + stats.focus_count}</div>
            <div class="kpi-note">按艾宾浩斯记忆曲线自动排期</div>
          </div>
          <div class="panel kpi-card">
            <div class="kpi-label">个人彩笔标注</div>
            <div class="kpi-value" id="progressAnnKpiVal">${stats.annotation_count}</div>
            <div class="kpi-note">标注自动关联重点巩固池</div>
          </div>
        </div>

        <div class="two-col">
          <section class="panel card-pad">
            <div class="card-head">
              <h2>最近 14 天成长足迹</h2>
              <span class="badge">零惩罚 · 只记录进步</span>
            </div>
            <div class="footprint-grid">${fpHtml}</div>
          </section>

          <section class="panel card-pad">
            <div class="card-head">
              <h2>未来 7 天记忆曲线待复习预测</h2>
              <span class="badge">SM-2 动态间隔</span>
            </div>
            <div class="forecast-bars">${fcHtml}</div>
          </section>
        </div>

        <section class="panel card-pad">
          <div class="card-head">
            <h2>九大英语学习模块进度</h2>
            <button class="btn btn-ghost btn-sm" data-action="go-library-modules" type="button">去模块列表看看</button>
          </div>
          <div class="module-progress-list">${modHtml}</div>
        </section>

        <div class="two-col">
          <section class="panel card-pad">
            <div class="card-head">
              <h2>我的荧光笔标注本</h2>
              <span class="badge" id="annCountBadge">加载中</span>
            </div>
            <div class="ann-list" id="annListBox"></div>
          </section>

          <section class="panel card-pad">
            <div class="card-head">
              <h2>重点巩固池</h2>
              <button class="btn btn-secondary btn-sm" data-action="start-focus-pool" type="button" ${stats.focus_count === 0 ? "disabled" : ""}>立即巩固</button>
            </div>
            <div class="ann-list" id="focusPoolBox"></div>
          </section>
        </div>
      </div>
    `;
  }

  async function loadAnnotations() {
    const seq = ++state.reqSeq.ann;
    const pid = activePid();
    try {
      const data = await api(`/api/annotations?profile_id=${encodeURIComponent(pid)}`);
      if (seq !== state.reqSeq.ann || activePid() !== pid || state.tab !== "progress") return;
      state.annData = data;
      renderAnnotationBoxes();
    } catch (e) {
      showToast(e.message);
    }
  }

  function renderAnnotationBoxes() {
    const annBox = $("#annListBox");
    const focusBox = $("#focusPoolBox");
    if (!annBox || !focusBox || !state.annData) return;

    const anns = state.annData.annotations || [];
    const focusItems = state.annData.focus_items || [];
    const badge = $("#annCountBadge");
    if (badge) badge.textContent = `${anns.length} 条`;
    const kpiAnn = $("#progressAnnKpiVal");
    if (kpiAnn) kpiAnn.textContent = String(anns.length);
    if (state.boot && state.boot.stats) {
      state.boot.stats.annotation_count = anns.length;
    }

    if (!anns.length) {
      annBox.innerHTML = `<div style="color:var(--muted-foreground);font-size:13.5px;padding:12px 0">还没有标注。学习微卡或阅读资料时，用鼠标划选任意词句即可用四色荧光笔记录。</div>`;
    } else {
      annBox.innerHTML = anns.map((a) => `
        <div class="ann-item">
          <div>
            <span class="ann-quote pen-${esc(a.pen_color || "yellow")}">${esc(a.quote_text)}</span>
          </div>
          ${a.note_text ? `<div style="font-size:13.5px">${esc(a.note_text)}</div>` : ""}
          <div class="ann-foot">
            <span>${esc(PEN_LABEL[a.pen_color] || "标注")}${a.context_title ? ` · 来自 ${esc(a.context_title)}` : ""}</span>
            <div style="display:flex;gap:8px;align-items:center">
              ${a.kp_id ? `<button class="btn btn-ghost btn-sm" data-action="open-kp" data-kp-id="${a.kp_id}" type="button">看知识点</button>` : ""}
              <button class="btn btn-ghost btn-sm" data-action="del-ann" data-id="${a.id}" type="button">删除</button>
            </div>
          </div>
        </div>
      `).join("");
    }

    if (!focusItems.length) {
      focusBox.innerHTML = `<div style="color:var(--muted-foreground);font-size:13.5px;padding:12px 0">当前没有积压的重点巩固项，保持得很好。</div>`;
    } else {
      focusBox.innerHTML = focusItems.map((it) => `
        <div class="ann-item">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
            <strong class="kp-title-cell" data-action="open-kp" data-kp-id="${it.id}">${esc(it.title)}</strong>
            <span class="badge">${esc((FACET_META[it.facet] || {}).short || it.facet)}</span>
          </div>
          <div style="font-size:13px;color:var(--muted-foreground)">${esc(it.summary)}</div>
        </div>
      `).join("");
    }
  }

  // ── 视图三：「内容与资料库」 ──────────────────────────
  function renderLibraryShell() {
    const stats = state.boot.stats;
    const acc = currentAccount();
    const isAdmin = isSuperAdmin();
    const canUp = isAdmin || Boolean(acc && acc.can_upload);
    const dedupTotal = state.dedupData && state.dedupData.summary
      ? Number(state.dedupData.summary.total_groups || 0)
      : null;
    $("#viewLibrary").innerHTML = `
      <div class="section-stack">
        <div class="subtab-bar">
          <div class="seg-group" role="tablist">
            <button class="seg-btn ${state.libSub === "modules" ? "active" : ""}" data-action="switch-lib" data-sub="modules" type="button">
              九大英语学习模块
            </button>
            <button class="seg-btn ${state.libSub === "sources" ? "active" : ""}" data-action="switch-lib" data-sub="sources" type="button">
              分类原始资料库（${stats.sources_total.toLocaleString()} 份）
            </button>
            ${isAdmin ? `
              <button class="seg-btn ${state.libSub === "dedup" ? "active" : ""}" data-action="switch-lib" data-sub="dedup" type="button">
                文档查重${dedupTotal !== null ? `（${dedupTotal.toLocaleString()} 组）` : ""}
              </button>
            ` : ""}
          </div>
          ${canUp ? `
            <button class="btn btn-primary" data-action="open-upload-modal" type="button">
              ${isAdmin ? "+ 新增资料并整合进学习模块" : "+ 上传我的私有资料"}
            </button>
          ` : ""}
        </div>

        <div class="panel" id="libraryContent"></div>
      </div>
    `;
  }

  async function loadModules() {
    const seq = ++state.reqSeq.mod;
    const pid = activePid();
    const q = state.modQuery;
    const qs = new URLSearchParams({
      profile_id: pid,
      facet: q.facet,
      group: q.group,
      state: q.state,
      q: q.q,
      page: String(q.page),
      page_size: q.facet === "reading" ? "60" : "25",
    });
    try {
      const data = await api(`/api/modules?${qs.toString()}`);
      if (seq !== state.reqSeq.mod || activePid() !== pid || state.tab !== "library" || state.libSub !== "modules") return;
      state.modData = data;
      if (q.facet === "reading") {
        const items = state.modData.items || [];
        if (!items.some((x) => x.id === state.activeReadingId)) {
          state.activeReadingId = items.length ? items[0].id : null;
        }
        state.activeKpId = null;
      } else {
        const items = state.modData.items || [];
        if (state.kpSpotlightEnabled && items.length) {
          if (!items.some((x) => x.id === state.activeKpId)) {
            state.activeKpId = pickDefaultActiveKpId(items);
          }
        } else {
          state.activeKpId = null;
        }
      }
      renderModulesPanel();
    } catch (e) {
      showToast(e.message);
    }
  }

  // ── 知识点原位聚光高亮（方案 A：当前条纯白拎起，周围退淡轻柔化，零高度变化不晃动） ──
  function isKpSpotlightContext() {
    return (
      state.tab === "library" &&
      state.libSub === "modules" &&
      state.modQuery.facet !== "reading" &&
      Boolean(state.modData && Array.isArray(state.modData.items) && state.modData.items.length > 0)
    );
  }

  function pickDefaultActiveKpId(items) {
    if (!Array.isArray(items) || !items.length) return null;
    const firstUnseen = items.find((x) => Number(x.box) < 0);
    return firstUnseen ? firstUnseen.id : items[0].id;
  }

  function scrollKpCardIntoView(kpId) {
    if (!kpId) return;
    const card = document.querySelector(`.kp-inline-list .kp-inline-card[data-kp-id="${kpId}"]`);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const topbar = $("#topbar");
    const topbarH = (topbar && !topbar.classList.contains("auth-hidden") && !document.body.classList.contains("is-mobile-mode"))
      ? topbar.getBoundingClientRect().height
      : 0;
    const safeTop = topbarH + 18;
    const safeBottom = window.innerHeight - (document.body.classList.contains("is-mobile-mode") ? 130 : 88);
    // 仅当卡片顶部越出舒适视野，或卡片主体大部分落在屏外时平滑滚动，避免轻微移动引发晃动感
    if (rect.top < safeTop || rect.top > safeBottom || rect.bottom < safeTop + 60) {
      const targetY = Math.max(0, window.scrollY + rect.top - safeTop - 8);
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: targetY, behavior: reduced ? "auto" : "smooth" });
    }
  }

  function pickVisibleOrDefaultKpId(items) {
    if (!Array.isArray(items) || !items.length) return null;
    const cards = Array.from(document.querySelectorAll("#modResultsHost .kp-inline-list > .kp-inline-card"));
    if (cards.length) {
      const anchorY = Math.min(window.innerHeight * 0.36, 260);
      let bestId = null;
      let bestDist = Infinity;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        if (rect.bottom < 40 || rect.top > window.innerHeight - 40) continue;
        const dist = Math.abs(rect.top - anchorY);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = Number(card.dataset.kpId || 0) || null;
        }
      }
      if (bestId && items.some((x) => x.id === bestId)) return bestId;
    }
    return pickDefaultActiveKpId(items);
  }

  function syncKpSpotlightUI() {
    const eligible = isKpSpotlightContext();
    const items = eligible ? state.modData.items : [];
    const activeIdx = (eligible && state.kpSpotlightEnabled && state.activeKpId != null)
      ? items.findIndex((x) => x.id === state.activeKpId)
      : -1;
    const isSpotlightActive = activeIdx >= 0;

    document.body.classList.toggle("has-kp-spotlight", isSpotlightActive);
    document.body.classList.toggle("has-kp-dock", eligible);

    const listEl = document.querySelector("#modResultsHost .kp-inline-list");
    if (listEl) {
      listEl.classList.toggle("has-spotlight", isSpotlightActive);
      listEl.querySelectorAll(":scope > .kp-inline-card").forEach((card) => {
        const isCur = isSpotlightActive && Number(card.dataset.kpId) === state.activeKpId;
        card.classList.toggle("is-spotlight", isCur);
        if (isCur) card.setAttribute("aria-current", "true");
        else card.removeAttribute("aria-current");
      });
    }

    const modeSwitch = $("#kpModeSwitch");
    if (modeSwitch) {
      const showSwitch = state.tab === "library" && state.libSub === "modules" && state.modQuery.facet !== "reading";
      modeSwitch.classList.toggle("hidden", !showSwitch);
      const isFocus = Boolean(state.kpSpotlightEnabled && (isSpotlightActive || !eligible));
      const fBtn = $("#kpModeFocusBtn");
      const nBtn = $("#kpModeNormalBtn");
      if (fBtn) {
        fBtn.classList.toggle("is-active", isFocus);
        fBtn.setAttribute("aria-pressed", String(isFocus));
      }
      if (nBtn) {
        nBtn.classList.toggle("is-active", !isFocus);
        nBtn.setAttribute("aria-pressed", String(!isFocus));
      }
    }

    const dock = $("#kpSpotlightDock");
    if (dock) {
      dock.classList.toggle("hidden", !eligible);
      dock.classList.toggle("is-focus-mode", isSpotlightActive);
      const stepGrp = $("#kpDockStepGroup");
      if (stepGrp) stepGrp.classList.toggle("hidden", !isSpotlightActive);
      if (isSpotlightActive) {
        const posEl = $("#kpDockPos");
        if (posEl) posEl.textContent = `${activeIdx + 1} / ${items.length}`;
        const prevBtn = $("#kpDockPrev");
        const nextBtn = $("#kpDockNext");
        if (prevBtn) prevBtn.disabled = activeIdx <= 0;
        if (nextBtn) nextBtn.disabled = activeIdx >= items.length - 1;
      }
      const dFocus = $("#kpDockModeFocus");
      const dNormal = $("#kpDockModeNormal");
      if (dFocus) {
        dFocus.classList.toggle("is-active", isSpotlightActive);
        dFocus.setAttribute("aria-pressed", String(isSpotlightActive));
      }
      if (dNormal) {
        dNormal.classList.toggle("is-active", !isSpotlightActive);
        dNormal.setAttribute("aria-pressed", String(!isSpotlightActive));
      }
    }
  }

  function setActiveKpSpotlight(kpId, opts = {}) {
    if (!isKpSpotlightContext()) return;
    const items = state.modData.items;
    if (kpId == null) {
      state.activeKpId = null;
      syncKpSpotlightUI();
      return;
    }
    if (!items.some((x) => x.id === kpId)) return;
    if (!state.kpSpotlightEnabled && !opts.forceEnable) return;
    if (opts.forceEnable && !state.kpSpotlightEnabled) {
      state.kpSpotlightEnabled = true;
      try { localStorage.setItem("zx_kp_spotlight", "1"); } catch (_) {}
    }
    if (state.activeKpId === kpId && !opts.forceScroll) {
      syncKpSpotlightUI();
      return;
    }
    state.activeKpId = kpId;
    syncKpSpotlightUI();
    if (opts.scroll) {
      requestAnimationFrame(() => scrollKpCardIntoView(kpId));
    }
  }

  function stepKpSpotlight(delta) {
    if (!isKpSpotlightContext()) return;
    const items = state.modData.items;
    if (!items.length) return;
    const curIdx = items.findIndex((x) => x.id === state.activeKpId);
    let nextIdx;
    if (curIdx < 0) {
      nextIdx = delta >= 0 ? 0 : items.length - 1;
    } else {
      nextIdx = Math.max(0, Math.min(items.length - 1, curIdx + delta));
    }
    if (nextIdx === curIdx && curIdx >= 0) {
      showToast(delta > 0 ? "已是本页最后一条，可点下方「下一页」继续" : "已是本页第一条");
      return;
    }
    setActiveKpSpotlight(items[nextIdx].id, { scroll: true, forceEnable: true, forceScroll: true });
  }

  function setKpSpotlightMode(mode, opts = {}) {
    const enable = mode === "focus";
    state.kpSpotlightEnabled = enable;
    try {
      localStorage.setItem("zx_kp_spotlight", enable ? "1" : "0");
    } catch (_) {}
    if (enable && isKpSpotlightContext()) {
      const items = state.modData.items;
      if (!items.some((x) => x.id === state.activeKpId)) {
        state.activeKpId = pickVisibleOrDefaultKpId(items);
      }
      syncKpSpotlightUI();
      if (state.activeKpId != null) {
        requestAnimationFrame(() => scrollKpCardIntoView(state.activeKpId));
      }
      if (!opts.silent) showToast("已切至聚焦模式：点击任意条或按 ↑ / ↓ 切换");
    } else {
      state.activeKpId = null;
      syncKpSpotlightUI();
      if (!opts.silent) showToast("已切至常规模式：全亮列表浏览");
    }
  }

  function toggleKpSpotlight() {
    setKpSpotlightMode(state.kpSpotlightEnabled ? "normal" : "focus");
  }

  function renderKpCardHtml(it, displayIdx) {
    const isLearned = it.box >= 0;
    const isFocus = Boolean(it.needs_focus);
    const statusBadge = isFocus
      ? '<span class="badge" style="color:var(--chart-2)">重点巩固</span>'
      : it.box >= 4
        ? '<span class="badge badge-success">稳固</span>'
        : isLearned
          ? `<span class="badge badge-primary">Lv.${it.box}</span>`
          : '<span class="badge">未学</span>';
    const quickMarkHtml = `
      <div class="quick-mark-bar" role="group" aria-label="快速标记学习进度">
        <button class="qmark-btn ${isLearned && !isFocus ? "is-done" : ""}" data-action="quick-mark-kp" data-kp-id="${it.id}" data-mode="${isLearned && !isFocus ? "unlearn" : "learned"}" type="button" title="${isLearned && !isFocus ? "已学（点击取消标记）" : "标记为已学并计入复习曲线"}">${isLearned && !isFocus ? "✓ 已学" : "✓ 标为已学"}</button>
        <button class="qmark-btn qmark-focus ${isFocus ? "is-active" : ""}" data-action="quick-mark-kp" data-kp-id="${it.id}" data-mode="${isFocus ? "learned" : "focus"}" type="button" title="${isFocus ? "取消重点巩固" : "加入重点巩固池"}">${isFocus ? "★ 巩固中" : "☆ 待巩固"}</button>
        <button class="qmark-btn qmark-quiz" data-action="quiz-single-kp" data-kp-id="${it.id}" data-title="${esc(it.title)}" type="button" title="针对这一条立刻做一道小练习">测一下</button>
      </div>
    `;

    const detail = it.detail || {};
    const isTranslation = it.facet === "translation";
    const isLongSent = !isTranslation && (it.facet === "longsent" || it.facet === "grammar") && Boolean(detail.sentence);
    const trFields = isTranslation ? extractTranslationFields(it) : null;
    const isExamPassage = (it.facet === "reading_comp" || it.facet === "cloze") && Array.isArray(detail.paragraphs) && detail.paragraphs.length > 0;
    const isGrammarRule = !isExamPassage && (
      (Array.isArray(detail.rules) && detail.rules.length > 0) ||
      (it.facet === "grammar" && Array.isArray(detail.drills) && detail.drills.length > 0)
    );
    const isWriting = it.facet === "writing" && (
      (Array.isArray(detail.openings) && detail.openings.length) ||
      (Array.isArray(detail.bodies) && detail.bodies.length) ||
      Boolean(detail.sample) ||
      (Array.isArray(detail.extra_samples) && detail.extra_samples.length)
    );
    const examples = Array.isArray(detail.examples) ? detail.examples : [];
    const refs = Array.isArray(it.source_refs) ? it.source_refs : [];
    const notesHtml = renderStructuredNotesHtml(detail, {
      title: it.title,
      subtitle: it.subtitle,
      summary: it.summary,
      examples,
      refs,
    });
    const normEx = (v) => String(v || "").replace(/[\s，。；：、！？,.!?;:'"“”‘’()（）\[\]【】]+/g, "").toLowerCase();
    const sumNorm = normEx(it.summary);
    const titleNorm = normEx(it.title);
    const dedupExamples = examples.slice(0, 3).map((ex) => {
      if (!ex || !ex.z) return ex;
      const zn = normEx(ex.z);
      if (zn && ((sumNorm && sumNorm.includes(zn)) || (titleNorm && titleNorm.includes(zn)))) {
        return { ...ex, z: "" };
      }
      return ex;
    });
    const anns = Array.isArray(it.annotations) ? it.annotations : [];
    const speakText = isTranslation ? (trFields.enRef || "") : (isLongSent ? detail.sentence : (isWriting && detail.sample ? detail.sample : it.title));
    const hasSpeakableEn = /[A-Za-z]{2,}/.test(String(speakText || ""));
    const headTitle = isTranslation
      ? (trFields.zhPrompt || it.title)
      : (isLongSent ? (detail.grammar_point || it.module_group || "长难句拆解") : it.title);
    const headSub = isTranslation
      ? (trFields.examTag || "")
      : (isLongSent ? (it.subtitle ? it.subtitle.split(" · ")[0] : "") : it.subtitle);

    const vocabEnrichHtml = it.facet === "vocab" ? renderVocabEnrichHtml(it) : "";
    const isConfTopic = it.facet === "vocab" && Boolean(detail.confusable_group || (detail.word_a && detail.word_b));
    const showSummary = !isConfTopic && !(it.summary && titleNorm && normEx(it.summary.replace(/^中译英[：:]\s*/, "")) === titleNorm);

    const inlineBody = it.facet === "reading"
      ? renderBilingualTableHtml(it, false)
      : isTranslation
        ? renderTranslationCardHtml(it, false)
        : isLongSent
          ? renderLongSentenceHtml(it, false)
          : isExamPassage
            ? renderExamPassageHtml(it, false)
            : isGrammarRule
              ? renderGrammarRulesHtml(it, false)
              : isWriting
                ? renderWritingTemplateHtml(it, false)
                : `
        ${showSummary ? `<div class="inline-summary" data-annotatable="1">${highlightStudyTextHtml(it.summary)}</div>` : ""}
        ${vocabEnrichHtml}
        ${dedupExamples.length ? `<div class="inline-examples" data-annotatable="1">${renderExamplesHtml(dedupExamples, it.title)}</div>` : ""}
        ${notesHtml && !isConfTopic ? notesHtml : ""}
        ${renderSourceRefsHtml(refs, { limit: 2 })}
      `;

    const annsHtml = anns.length ? `
      <div class="inline-anns">
        ${anns.slice(0, 3).map((a) => `
          <span class="inline-ann-chip pen-${esc(a.pen_color || "yellow")}" title="${esc(a.note_text || a.quote_text)}">
            ${esc((a.note_text || a.quote_text || "").slice(0, 28))}
          </span>
        `).join("")}
      </div>
    ` : "";

    return `
      <article class="kp-inline-card ${it.facet === "reading" ? "is-reading" : ""} ${isLongSent ? "is-longsent" : ""} ${isTranslation ? "is-translation" : ""}" data-kp-id="${it.id}" data-context-title="${esc(speakText || headTitle)}">
        <div class="kp-inline-idx tabular">${displayIdx}</div>
        <div class="kp-inline-main">
          <div class="kp-inline-head">
            <div class="kp-inline-title-wrap">
              ${headSub && isLongSent ? `<span class="badge badge-primary">${esc(headSub)}</span>` : ""}
              <strong class="kp-inline-title">${esc(headTitle)}</strong>
              ${headSub && !isLongSent ? `<span class="kp-inline-sub">${esc(headSub)}</span>` : ""}
              ${!isLongSent && !isTranslation && hasSpeakableEn ? `<button class="bi-speak-btn" data-action="speak-card" data-text="${esc(speakText)}" type="button" title="朗读">读</button>` : ""}
            </div>
            <div class="kp-inline-meta">
              ${!isLongSent ? `<span class="badge">${esc(it.module_group || "-")}</span>` : ""}
              ${statusBadge}
              ${quickMarkHtml}
              <div class="quick-pen-bar" role="group" aria-label="一键荧光笔标记">
                <button class="qpen-dot qpen-yellow" data-action="quick-pen" data-kp-id="${it.id}" data-title="${esc(speakText)}" data-pen="yellow" type="button" title="标黄 · 重点"></button>
                <button class="qpen-dot qpen-green" data-action="quick-pen" data-kp-id="${it.id}" data-title="${esc(speakText)}" data-pen="green" type="button" title="标绿 · 熟词新义"></button>
                <button class="qpen-dot qpen-blue" data-action="quick-pen" data-kp-id="${it.id}" data-title="${esc(speakText)}" data-pen="blue" type="button" title="标蓝 · 好句搭配"></button>
                <button class="qpen-dot qpen-pink" data-action="quick-pen" data-kp-id="${it.id}" data-title="${esc(speakText)}" data-pen="pink" type="button" title="标粉 · 易错提醒"></button>
              </div>
            </div>
          </div>
          <div class="kp-inline-body">
            ${inlineBody}
            ${annsHtml}
          </div>
        </div>
      </article>
    `;
  }

  let readingHoverTimer = null;

  function activateReadingItem(kpId) {
    if (!state.modData || !Array.isArray(state.modData.items)) return;
    const idx = state.modData.items.findIndex((x) => x.id === kpId);
    if (idx < 0 || state.activeReadingId === kpId) return;
    state.activeReadingId = kpId;

    // 同步目录高亮状态（自动收起上一篇，激活当前篇）
    document.querySelectorAll(".reading-toc-item").forEach((el) => {
      const isAct = Number(el.dataset.kpId) === kpId;
      el.classList.toggle("active", isAct);
      el.setAttribute("aria-current", isAct ? "true" : "false");
    });

    const stage = $("#readingDetailStage");
    if (stage) {
      const d = state.modData;
      const baseIdx = (d.page - 1) * d.page_size;
      const item = d.items[idx];
      const prevItem = idx > 0 ? d.items[idx - 1] : null;
      const nextItem = idx < d.items.length - 1 ? d.items[idx + 1] : null;
      stage.innerHTML = `
        ${renderKpCardHtml(item, baseIdx + idx + 1)}
        <div class="reading-nav-footer">
          <button class="btn btn-secondary btn-sm" data-action="select-reading" data-kp-id="${prevItem ? prevItem.id : ""}" type="button" ${prevItem ? "" : "disabled"}>← 上一篇</button>
          <span class="tabular" style="font-size:12.5px;color:var(--muted-foreground)">第 ${idx + 1} / ${d.items.length} 篇</span>
          <button class="btn btn-secondary btn-sm" data-action="select-reading" data-kp-id="${nextItem ? nextItem.id : ""}" type="button" ${nextItem ? "" : "disabled"}>下一篇 →</button>
        </div>
      `;
    }
  }

  function bindReadingTocHover() {
    const toc = $("#readingTocList");
    if (!toc) return;
    // 鼠标移入目录项时，短暂防抖后自动收起上一篇、展开当前篇，避免快速扫过闪烁
    toc.addEventListener("pointerover", (e) => {
      const btn = e.target.closest(".reading-toc-item");
      if (!btn) return;
      const id = Number(btn.dataset.kpId);
      if (!id || id === state.activeReadingId) return;
      clearTimeout(readingHoverTimer);
      readingHoverTimer = setTimeout(() => {
        activateReadingItem(id);
      }, 90);
    });
    toc.addEventListener("pointerleave", () => {
      clearTimeout(readingHoverTimer);
    });
  }

  function renderModulesPanel() {
    const host = $("#libraryContent");
    if (!host || !state.modData || state.tab !== "library" || state.libSub !== "modules") return;
    const d = state.modData;
    const q = state.modQuery;
    const totalPages = Math.max(1, Math.ceil(d.total / d.page_size));
    const baseIdx = (d.page - 1) * d.page_size;

    const facetBtns = Object.entries(FACET_META).map(([k, m]) => `
      <button class="seg-btn ${q.facet === k ? "active" : ""}" data-action="set-mod-facet" data-facet="${k}" type="button">
        ${esc(m.label)}
      </button>
    `).join("");

    const groupOpts = `<option value="">全部分组</option>` + d.groups.map((g) =>
      `<option value="${esc(g.name)}" ${q.group === g.name ? "selected" : ""}>${esc(g.name)} (${g.count})</option>`
    ).join("");

    // 若筛选工具栏已在 DOM 中，仅同步按钮/下拉框与结果容器，绝不销毁 #modSearchInput（避免打断输入法与失焦）
    let bodyHost = $("#modResultsHost");
    if (!$("#modFilterBar") || !bodyHost) {
      host.innerHTML = `
        <div class="filter-bar" id="modFilterBar">
          <div class="seg-group" id="modFacetSeg">${facetBtns}</div>
          <select class="select" id="modGroupSel" aria-label="按分组筛选">${groupOpts}</select>
          <select class="select" id="modStateSel" aria-label="按掌握状态筛选">
            <option value="" ${q.state === "" ? "selected" : ""}>全部状态</option>
            <option value="unseen" ${q.state === "unseen" ? "selected" : ""}>未学</option>
            <option value="learned" ${q.state === "learned" ? "selected" : ""}>已学</option>
            <option value="focus" ${q.state === "focus" ? "selected" : ""}>重点巩固</option>
          </select>
          <input class="input grow" id="modSearchInput" type="search" placeholder="搜索英文或中文释义（空格分隔多词，如：苏州 解析版）..." value="${esc(q.q)}" />
          <button class="btn btn-primary btn-sm" data-action="learn-this-module" type="button">刷这一组微卡</button>
          <button class="btn btn-secondary btn-sm" data-action="start-group-quiz" type="button" title="按 25 个知识点一组生成填空与词义选择混合练习">随堂测 (25题)</button>
          <div class="kp-mode-seg" id="kpModeSwitch" role="group" aria-label="知识点聚焦与常规模式切换">
            <button class="kp-mode-btn ${state.kpSpotlightEnabled ? "is-active" : ""}" id="kpModeFocusBtn" data-action="set-kp-mode" data-mode="focus" type="button" aria-pressed="${state.kpSpotlightEnabled ? "true" : "false"}" title="聚焦模式：突出当前知识点，柔和退淡背景">
              <span class="kp-sp-dot" aria-hidden="true"></span>聚焦模式
            </button>
            <button class="kp-mode-btn ${!state.kpSpotlightEnabled ? "is-active" : ""}" id="kpModeNormalBtn" data-action="set-kp-mode" data-mode="normal" type="button" aria-pressed="${!state.kpSpotlightEnabled ? "true" : "false"}" title="常规模式：全亮列表浏览">
              常规模式
            </button>
          </div>
        </div>
        <div id="quizBatchBanner"></div>
        <div id="modResultsHost"></div>
      `;
      bodyHost = $("#modResultsHost");
    } else {
      const seg = $("#modFacetSeg");
      if (seg) seg.innerHTML = facetBtns;
      const gSel = $("#modGroupSel");
      if (gSel) {
        gSel.innerHTML = groupOpts;
        gSel.value = q.group;
      }
      const sSel = $("#modStateSel");
      if (sSel) sSel.value = q.state;
      const sInp = $("#modSearchInput");
      if (sInp && document.activeElement !== sInp && sInp.value !== q.q) {
        sInp.value = q.q;
      }
    }
    syncCustomSelects($("#modFilterBar"));
    renderQuizBatchBanner();

    // 双语语篇专用：左侧可滑动总览目录 + 右侧单篇聚焦（移到下一篇自动收起上一篇）
    if (q.facet === "reading") {
      if (!d.items.length) {
        bodyHost.innerHTML = `<div style="text-align:center;padding:32px;color:var(--muted-foreground)">没有匹配的双语语篇，换个筛选条件试试。</div>`;
        return;
      }
      const activeIdx = Math.max(0, d.items.findIndex((x) => x.id === state.activeReadingId));
      const activeItem = d.items[activeIdx];
      state.activeReadingId = activeItem.id;
      const prevItem = activeIdx > 0 ? d.items[activeIdx - 1] : null;
      const nextItem = activeIdx < d.items.length - 1 ? d.items[activeIdx + 1] : null;

      const tocItemsHtml = d.items.map((it, idx) => {
        const pairsCount = buildBilingualPairs(it.detail || {}, it.summary).length;
        const isAct = it.id === activeItem.id;
        return `
          <button
            class="reading-toc-item ${isAct ? "active" : ""}"
            data-action="select-reading"
            data-kp-id="${it.id}"
            type="button"
            aria-current="${isAct ? "true" : "false"}"
          >
            <span class="reading-toc-idx tabular">${baseIdx + idx + 1}</span>
            <span class="reading-toc-text">
              <span class="reading-toc-title">${esc(it.title)}</span>
              <span class="reading-toc-meta">
                ${it.subtitle ? `<span>${esc(it.subtitle)}</span>` : ""}
                <span>${pairsCount} 句</span>
              </span>
            </span>
          </button>
        `;
      }).join("");

      bodyHost.innerHTML = `
        <div class="reading-workspace">
          <aside class="reading-toc" aria-label="双语语篇总览目录">
            <div class="reading-toc-head">
              <strong>语篇总览目录</strong>
              <span class="tabular">共 ${d.items.length} 篇</span>
            </div>
            <div class="reading-toc-hint">鼠标移到篇目自动展开，上一篇自动收起</div>
            <div class="reading-toc-list" id="readingTocList">${tocItemsHtml}</div>
          </aside>
          <section class="reading-stage" id="readingDetailStage" aria-label="当前语篇双语对照">
            ${renderKpCardHtml(activeItem, baseIdx + activeIdx + 1)}
            <div class="reading-nav-footer">
              <button class="btn btn-secondary btn-sm" data-action="select-reading" data-kp-id="${prevItem ? prevItem.id : ""}" type="button" ${prevItem ? "" : "disabled"}>← 上一篇</button>
              <span class="tabular" style="font-size:12.5px;color:var(--muted-foreground)">第 ${activeIdx + 1} / ${d.items.length} 篇</span>
              <button class="btn btn-secondary btn-sm" data-action="select-reading" data-kp-id="${nextItem ? nextItem.id : ""}" type="button" ${nextItem ? "" : "disabled"}>下一篇 →</button>
            </div>
          </section>
        </div>
      `;
      bindReadingTocHover();
      syncKpSpotlightUI();
      return;
    }

    const rowsHtml = d.items.length
      ? d.items.map((it, i) => renderKpCardHtml(it, baseIdx + i + 1)).join("")
      : `<div style="text-align:center;padding:32px;color:var(--muted-foreground)">没有匹配的知识点，换个筛选条件试试。</div>`;

    // 词汇 / 常规语法 / 长句拆解 / 阅读理解 / 完形填空 提供专题子分组一键切换条
    const SUBGROUP_ORDERS = {
      vocab: ["高频核心 688", "上外版教材词汇", "上海形近易混词", "词性转换与派生", "不规则动词变化", "近形易混词辨析", "高考 3500 词汇", "短文核心词"],
      grammar: [
        "名词", "冠词", "代词", "介词", "形容词与副词", "词性转换与构词法",
        "动词时态", "被动语态", "主谓一致", "情态动词", "虚拟语气",
        "非谓语动词", "简单句与并列句", "定语从句", "状语从句", "名词性从句",
        "特殊句式", "高考必考词缀规律",
      ],
      longsent: ["真题长难句三步拆解", "典型句式与长难句"],
      translation: ["中考真题句子翻译", "XY校园 · 翻译与句型"],
      reading_comp: [
        "阅读理解 · 解题方法", "阅读理解 · 细节与词义", "阅读理解 · 推理与主旨", "阅读理解 · 七选五",
        "阅读理解 · 记叙文", "阅读理解 · 说明文", "阅读理解 · 议论文", "阅读理解 · 应用文",
      ],
      cloze: ["完形填空 · 解题方法", "完形填空 · 20专题真题", "高二完形精练（20篇）", "上海高考完形 15 篇"],
    };
    const vocabSubgroupBar = SUBGROUP_ORDERS[q.facet] && Array.isArray(d.groups) && d.groups.length > 1 ? (() => {
      const order = SUBGROUP_ORDERS[q.facet];
      const byName = new Map(d.groups.map((g) => [g.name, g.count]));
      const ordered = [
        ...order.filter((n) => byName.has(n)).map((n) => ({ name: n, count: byName.get(n) })),
        ...d.groups.filter((g) => !order.includes(g.name)),
      ];
      const totalCount = d.groups.reduce((acc, g) => acc + (g.count || 0), 0);
      const allLabel = q.facet === "vocab"
        ? "全部词汇"
        : q.facet === "grammar"
          ? "全部语法"
          : q.facet === "longsent"
            ? "全部长句"
            : q.facet === "translation"
              ? "全部翻译"
              : q.facet === "cloze"
                ? "全部完形"
                : "全部体裁与题型";
      return `
        <div class="vocab-group-bar" role="tablist" aria-label="专题子分组">
          <button class="vg-chip ${q.group === "" ? "active" : ""}" data-action="set-mod-group" data-group="" type="button">
            ${allLabel} <span class="tabular">${totalCount.toLocaleString()}</span>
          </button>
          ${ordered.map((g) => `
            <button class="vg-chip ${q.group === g.name ? "active" : ""}" data-action="set-mod-group" data-group="${esc(g.name)}" type="button">
              ${esc(g.name)} <span class="tabular">${g.count.toLocaleString()}</span>
            </button>
          `).join("")}
        </div>
      `;
    })() : "";

    const srcSum = d.sources_summary || {};
    const srcDocs = Array.isArray(srcSum.docs) ? srcSum.docs : [];
    const srcDocTotal = Number(srcSum.doc_count || srcDocs.length || 0);
    const metaLabel = (FACET_META[q.facet] && FACET_META[q.facet].label) || "知识点";
    const metaSourcesHtml = srcDocs.length
      ? srcDocs.slice(0, 5).map((doc) => {
          const shortName = doc.name.length > 34 ? `${doc.name.slice(0, 34)}…` : doc.name;
          if (doc.id > 0 && doc.accessible !== false) {
            return `<button class="ref-jump-link" data-action="preview-source" data-id="${doc.id}" type="button" title="${esc(doc.name)}">${esc(shortName)} (${doc.count})</button>`;
          }
          if (doc.id > 0 && doc.accessible === false) {
            const orgName = String(doc.org || "");
            const lockTip = orgName
              ? `${doc.name}（属于「${orgName}」，当前账号分区未开放原件预览）`
              : `${doc.name}（当前账号分区未开放原件预览）`;
            return `<button class="ref-locked-tag" data-action="locked-source-tip" data-org="${esc(orgName)}" type="button" title="${esc(lockTip)}">${esc(shortName)} (${doc.count}) · 受限分区</button>`;
          }
          return `<span class="mod-meta-doc" title="${esc(doc.name)}">${esc(shortName)} (${doc.count})</span>`;
        }).join(`<span class="ref-sep">·</span>`)
        + (srcDocTotal > 5 ? `<span class="ref-more">等 ${srcDocTotal} 份文档</span>` : "")
      : "";
    const moduleMetaBar = `
      <div class="mod-meta-bar">
        <span class="mod-meta-total tabular">${esc(metaLabel)}共 <strong>${d.total.toLocaleString()}</strong> 条</span>
        ${metaSourcesHtml ? `<span class="mod-meta-sep">｜</span><span class="mod-meta-src-label">来源（${srcDocTotal} 份文档）：</span><span class="mod-meta-docs">${metaSourcesHtml}</span>` : ""}
      </div>
    `;

    bodyHost.innerHTML = `
      ${vocabSubgroupBar}
      ${moduleMetaBar}
      <div class="kp-inline-list">${rowsHtml}</div>
      <div class="pager tabular">
        <span>共 ${d.total.toLocaleString()} 条知识点 · 第 ${d.page} / ${totalPages} 页</span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" data-action="mod-page" data-page="${d.page - 1}" type="button" ${d.page <= 1 ? "disabled" : ""}>上一页</button>
          <button class="btn btn-secondary btn-sm" data-action="mod-page" data-page="${d.page + 1}" type="button" ${d.page >= totalPages ? "disabled" : ""}>下一页</button>
        </div>
      </div>
    `;
    syncKpSpotlightUI();
  }

  async function loadSources() {
    const seq = ++state.reqSeq.src;
    const q = state.srcQuery;
    const lockedStage = activeStage();
    q.stage = lockedStage;
    const qs = new URLSearchParams({
      source_org: q.source_org,
      doc_type: q.doc_type,
      exam_year: q.exam_year,
      stage: lockedStage,
      is_integrated: q.is_integrated,
      min_stars: q.min_stars || "",
      source_id: q.source_id || "",
      q: q.q,
      page: String(q.page),
      page_size: "25",
    });
    try {
      const data = await api(`/api/sources?${qs.toString()}`);
      if (seq !== state.reqSeq.src || state.tab !== "library" || state.libSub !== "sources") return;
      state.srcData = data;
      renderSourcesPanel();
    } catch (e) {
      showToast(e.message);
    }
  }

  function renderSourcesPanel() {
    const host = $("#libraryContent");
    if (!host || !state.srcData || state.tab !== "library" || state.libSub !== "sources") return;
    const d = state.srcData;
    const q = state.srcQuery;
    const totalPages = Math.max(1, Math.ceil(d.total / d.page_size));
    const baseIdx = (d.page - 1) * d.page_size;

    const orgList = d.facets.orgs || [];
    const typeList = d.facets.doc_types || [];
    const yearList = d.facets.years || [];
    const stageList = d.facets.stages || [];
    const starGe = d.facets.star_ge || {};
    const totalAll = orgList.reduce((acc, x) => acc + (x.count || 0), 0);
    // 右侧各下拉框的“全部”计数严格跟随当前左侧选中区域的真实总数，绝不显示全库 12,158
    const scopeTypeTotal = typeList.reduce((acc, x) => acc + (x.count || 0), 0);
    const scopeStageTotal = stageList.reduce((acc, x) => acc + (x.count || 0), 0);
    const scopeYearTotal = yearList.reduce((acc, x) => acc + (x.count || 0), 0);

    const stageLabel = (s) => (s === "senior" ? "高中 / 高考" : s === "junior" ? "初中 / 中考" : s || "通用");

    const typeOpts = `<option value="">全部类型 (${scopeTypeTotal.toLocaleString()})</option>` + typeList.map((t) =>
      `<option value="${esc(t.name)}" ${q.doc_type === t.name ? "selected" : ""}>${esc(t.name)} (${t.count.toLocaleString()})</option>`
    ).join("");
    const yearOpts = `<option value="">${scopeYearTotal ? `全部年份 (${scopeYearTotal.toLocaleString()})` : "全部年份（无标年）"}</option>` + yearList.map((y) =>
      `<option value="${esc(y.name)}" ${q.exam_year === y.name ? "selected" : ""}>${esc(y.name)} 年 (${y.count.toLocaleString()})</option>`
    ).join("");
    const stageOpts = `<option value="">全部学段 (${scopeStageTotal.toLocaleString()})</option>` + stageList.map((st) =>
      `<option value="${esc(st.name)}" ${q.stage === st.name ? "selected" : ""}>${esc(stageLabel(st.name))} (${st.count.toLocaleString()})</option>`
    ).join("");
    const starOpts = [
      `<option value="" ${!q.min_stars ? "selected" : ""}>全部星级</option>`,
      `<option value="1" ${q.min_stars === "1" ? "selected" : ""}>已打星 ≥1★ (${Number(starGe[1] || 0).toLocaleString()})</option>`,
      `<option value="3" ${q.min_stars === "3" ? "selected" : ""}>推荐 ≥3★ (${Number(starGe[3] || 0).toLocaleString()})</option>`,
      `<option value="4" ${q.min_stars === "4" ? "selected" : ""}>高质量 ≥4★ (${Number(starGe[4] || 0).toLocaleString()})</option>`,
      `<option value="5" ${q.min_stars === "5" ? "selected" : ""}>核心精选 5★ (${Number(starGe[5] || 0).toLocaleString()})</option>`,
    ].join("");

    // 已选筛选条件标签，清晰可见且可一键单项清除（当前学段由顶栏高考/中考强制锁定，不作为可移除 chip）
    const activeChips = [];
    if (q.source_org) activeChips.push({ key: "source_org", label: `来源：${q.source_org}` });
    if (q.doc_type) activeChips.push({ key: "doc_type", label: `类型：${q.doc_type}` });
    if (q.exam_year) activeChips.push({ key: "exam_year", label: `年份：${q.exam_year}` });
    if (q.min_stars) activeChips.push({ key: "min_stars", label: `星级：≥${q.min_stars}★` });
    if (q.source_id) activeChips.push({ key: "source_id", label: `已定位文档 #${q.source_id}` });
    if (q.is_integrated === "1") activeChips.push({ key: "is_integrated", label: "状态：已整合" });
    if (q.is_integrated === "0") activeChips.push({ key: "is_integrated", label: "状态：待整合" });
    if (q.q) activeChips.push({ key: "q", label: `关键词：${q.q}` });

    const activeChipsHtml = activeChips.length ? `
      <div class="src-active-chips">
        ${activeChips.map((c) => `
          <button class="src-chip" data-action="clear-src-filter" data-key="${c.key}" type="button" title="点击移除该筛选">
            <span>${esc(c.label)}</span><span class="src-chip-x">×</span>
          </button>
        `).join("")}
        <button class="btn btn-ghost btn-sm" data-action="reset-src-filters" type="button">清空全部</button>
      </div>
    ` : "";

    const orgNavHtml = `
      <button class="src-cat-item ${q.source_org === "" ? "active" : ""}" data-action="set-src-org" data-org="" type="button">
        <span class="src-cat-name">全部来源 / 机构</span>
        <span class="src-cat-count tabular">${totalAll.toLocaleString()}</span>
      </button>
      ${orgList.map((o) => `
        <button class="src-cat-item ${q.source_org === o.name ? "active" : ""}" data-action="set-src-org" data-org="${esc(o.name)}" type="button">
          <span class="src-cat-name">${esc(o.name)}</span>
          <span class="src-cat-count tabular">${o.count.toLocaleString()}</span>
        </button>
      `).join("")}
    `;

    const extractableExts = new Set([".docx", ".pdf", ".xlsx", ".txt", ".md", ".pptx"]);
    const isAdmin = isSuperAdmin();
    const canBatchRate = canBatchRateSources();
    const hasNarrowingFilter = Boolean(
      q.source_org || q.doc_type || q.exam_year || q.min_stars || q.source_id || q.is_integrated === "0" || q.is_integrated === "1" || (q.q || "").trim()
    );
    const batchAllowed = canBatchRate && hasNarrowingFilter && d.total > 0 && d.total <= 200;
    const rateBarHtml = canBatchRate ? `
      <div class="src-rate-bar" id="srcRateBar">
        <div class="src-rate-bar-info">
          <span class="src-rate-bar-badge">★ 星级管理</span>
          <span class="src-rate-bar-hint">${
            !hasNarrowingFilter
              ? "在下方每行点星星可单条改星；先用关键词、来源或年份筛选（≤200份）即可一键批量打星"
              : (d.total === 0
                  ? "当前筛选无命中资料"
                  : (d.total > 200
                      ? `当前命中 ${d.total.toLocaleString()} 份（超过单次 200 份安全上限），请再缩小筛选范围后批量改星`
                      : `当前筛选命中 <strong>${d.total}</strong> 份，可直接批量设星（设 5★ 自动校验结构化可读）`))
          }</span>
        </div>
        <div class="src-rate-bar-actions">
          <button class="btn btn-primary btn-sm" data-action="batch-rate-sources" data-rating="5" type="button" ${batchAllowed ? "" : "disabled"}>当前结果全设 5★</button>
          <button class="btn btn-secondary btn-sm" data-action="batch-rate-sources" data-rating="4" type="button" ${batchAllowed ? "" : "disabled"}>全设 4★</button>
          <button class="btn btn-secondary btn-sm" data-action="batch-rate-sources" data-rating="3" type="button" ${batchAllowed ? "" : "disabled"}>全设 3★</button>
          <button class="btn btn-ghost btn-sm" data-action="batch-rate-sources" data-rating="0" type="button" ${batchAllowed ? "" : "disabled"}>清空星级</button>
        </div>
      </div>
    ` : `
      <div class="src-rate-bar is-readonly" id="srcRateBar">
        <span class="src-rate-bar-badge">★ 星级说明</span>
        <span class="src-rate-bar-hint">当前账号可查看星级并给本人私有资料打星；如需修改公共资料星级或批量设 5★，请使用超级管理员账号，或在「账号与分区」为当前账号开启「允许修改可见资料星级」。</span>
      </div>
    `;
    const rowsHtml = d.items.length ? d.items.map((s, i) => {
      const canExtract = isAdmin && extractableExts.has((s.format || "").toLowerCase());
      const canRate = canRateSourceItem(s);
      const showName = (s.display_name || "").trim() || s.file_name;
      const origTip = showName !== s.file_name ? `原文件名：${s.file_name}` : s.file_name;
      const isPriv = s.visibility === "private";
      return `
        <tr>
          <td class="col-idx tabular">${baseIdx + i + 1}</td>
          <td>
            <div class="kp-title-cell" data-action="preview-source" data-id="${s.id}" title="${esc(origTip)}">${isPriv ? '<span class="badge badge-primary" style="margin-right:6px">私有</span>' : ""}${esc(showName)}</div>
            <div class="kp-sub-cell">${esc(s.school_or_ver || s.source_org)} · ${esc(s.format || "")} · ${s.size_kb} KB</div>
          </td>
          <td><span class="badge">${esc(s.source_org)}</span></td>
          <td>${esc(s.doc_type || "-")}</td>
          <td class="tabular">${esc(s.exam_year || "-")}</td>
          <td>${canRate ? renderStarPickerHtml(s.id, s.star_rating, true) : renderReadOnlyStarsHtml(s.star_rating)}</td>
          <td>${isPriv ? '<span class="badge badge-primary">私有预览</span>' : (s.is_integrated ? '<span class="badge badge-success">已整合</span>' : '<span class="badge">已登记</span>')}</td>
          <td style="text-align:right;white-space:nowrap">
            <button class="btn btn-ghost btn-sm" data-action="preview-source" data-id="${s.id}" type="button">预览</button>
            ${canExtract ? `<button class="btn btn-secondary btn-sm" data-action="integrate-source" data-id="${s.id}" type="button">${s.is_integrated ? "重新整合" : "整合进模块"}</button>` : ""}
          </td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--muted-foreground)">没有匹配的原始资料，试试切换左侧来源或清空筛选条件。</td></tr>`;

    const tableAndPagerHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="col-idx">#</th>
              <th>资料名称</th>
              <th>来源 / 机构</th>
              <th>类型</th>
              <th>年份</th>
              <th>星级</th>
              <th>整合状态</th>
              <th style="text-align:right">操作</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="pager tabular">
        <span>共 ${d.total.toLocaleString()} 份原始资料（登记制，不搬动原文件） · 第 ${d.page} / ${totalPages} 页</span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" data-action="src-page" data-page="${d.page - 1}" type="button" ${d.page <= 1 ? "disabled" : ""}>上一页</button>
          <button class="btn btn-secondary btn-sm" data-action="src-page" data-page="${d.page + 1}" type="button" ${d.page >= totalPages ? "disabled" : ""}>下一页</button>
        </div>
      </div>
    `;

    // 保留 #srcSearchInput 不销毁，避免搜索防抖打断中文输入法与焦点
    if (!$("#srcWorkspaceShell") || !$("#srcResultsHost")) {
      host.innerHTML = `
        <div class="src-workspace" id="srcWorkspaceShell">
          <aside class="src-sidebar" aria-label="资料来源分类目录">
            <div class="src-sidebar-head">
              <strong>按来源 / 机构分类</strong>
              <span class="tabular" id="srcOrgCount">${orgList.length} 类</span>
            </div>
            <div class="src-cat-list" id="srcCatListHost">${orgNavHtml}</div>
          </aside>
          <section class="src-main">
            <div class="src-toolbar">
              <div class="src-search-row">
                <input class="input grow" id="srcSearchInput" type="search" placeholder="搜索文件名、学校或版本（空格分隔多词，如：苏州 解析版）..." value="${esc(q.q)}" />
                <div class="seg-group src-int-seg" id="srcIntSeg" role="group" aria-label="按整合状态筛选">
                  <button class="seg-btn ${q.is_integrated === "" ? "active" : ""}" data-action="set-src-int" data-val="" type="button">全部</button>
                  <button class="seg-btn ${q.is_integrated === "1" ? "active" : ""}" data-action="set-src-int" data-val="1" type="button">已整合</button>
                  <button class="seg-btn ${q.is_integrated === "0" ? "active" : ""}" data-action="set-src-int" data-val="0" type="button">待整合</button>
                </div>
              </div>
              <div class="src-filter-row">
                <div class="src-field">
                  <span class="src-field-label">学段</span>
                  <select class="select" id="srcStageSel" aria-label="按学段筛选">${stageOpts}</select>
                </div>
                <div class="src-field">
                  <span class="src-field-label">资料类型</span>
                  <select class="select" id="srcTypeSel" aria-label="按资料类型筛选">${typeOpts}</select>
                </div>
                <div class="src-field">
                  <span class="src-field-label">年份</span>
                  <select class="select" id="srcYearSel" aria-label="按年份筛选">${yearOpts}</select>
                </div>
                <div class="src-field">
                  <span class="src-field-label">星级</span>
                  <select class="select" id="srcStarSel" aria-label="按星级筛选">${starOpts}</select>
                </div>
              </div>
              <div id="srcActiveChipsHost">${activeChipsHtml}</div>
              <div id="srcRateBarHost">${rateBarHtml}</div>
            </div>
            <div id="srcResultsHost">${tableAndPagerHtml}</div>
          </section>
        </div>
      `;
    } else {
      const catCount = $("#srcOrgCount");
      if (catCount) catCount.textContent = `${orgList.length} 类`;
      const catHost = $("#srcCatListHost");
      if (catHost) catHost.innerHTML = orgNavHtml;
      const stSel = $("#srcStageSel");
      if (stSel) {
        stSel.innerHTML = stageOpts;
        stSel.value = q.stage;
      }
      const tSel = $("#srcTypeSel");
      if (tSel) {
        tSel.innerHTML = typeOpts;
        tSel.value = q.doc_type;
      }
      const ySel = $("#srcYearSel");
      if (ySel) {
        ySel.innerHTML = yearOpts;
        ySel.value = q.exam_year;
      }
      const starSel = $("#srcStarSel");
      if (starSel) {
        starSel.innerHTML = starOpts;
        starSel.value = q.min_stars || "";
      }
      const intSeg = $("#srcIntSeg");
      if (intSeg) {
        intSeg.querySelectorAll("[data-action='set-src-int']").forEach((btn) => {
          btn.classList.toggle("active", (btn.dataset.val || "") === q.is_integrated);
        });
      }
      const sInp = $("#srcSearchInput");
      if (sInp && document.activeElement !== sInp && sInp.value !== q.q) {
        sInp.value = q.q;
      }
      const chipsHost = $("#srcActiveChipsHost");
      if (chipsHost) chipsHost.innerHTML = activeChipsHtml;
      const rateHost = $("#srcRateBarHost");
      if (rateHost) rateHost.innerHTML = rateBarHtml;
      const resHost = $("#srcResultsHost");
      if (resHost) resHost.innerHTML = tableAndPagerHtml;
    }
    syncCustomSelects($("#srcWorkspaceShell"));
  }

  // ── 资料库文档查重工作台（字节精确查重 / Word正文一字不差 / 同名双格式 / 空文件死链） ──
  function formatSizeMb(mb) {
    const n = Number(mb || 0);
    if (n >= 1024) return `${(n / 1024).toFixed(2)} GB`;
    return `${n.toFixed(1)} MB`;
  }

  async function loadDedup() {
    const seq = ++state.reqSeq.dedup;
    const host = $("#libraryContent");
    if (host && !$("#dedupWorkspaceShell")) {
      host.innerHTML = `<div style="padding:32px 16px;text-align:center;color:var(--muted-foreground);font-size:13.5px">正在读取资料库查重指纹索引…</div>`;
    }
    const q = state.dedupQuery;
    const qs = new URLSearchParams({
      kind: q.kind,
      source_org: q.source_org,
      q: q.q,
      page: String(q.page),
      page_size: "20",
    });
    try {
      const data = await api(`/api/sources/dedup?${qs.toString()}`);
      if (seq !== state.reqSeq.dedup || state.tab !== "library" || state.libSub !== "dedup") return;
      state.dedupData = data;
      // 刷新顶部「文档查重」标签上的组数提示
      const tabBtn = document.querySelector('[data-action="switch-lib"][data-sub="dedup"]');
      if (tabBtn && data.summary) {
        tabBtn.textContent = `文档查重（${Number(data.summary.total_groups || 0).toLocaleString()} 组）`;
      }
      // 首次进入文档查重且默认级别为 0 组、其他级别有待处理组时，自动切到第一个非空级别避免首屏空白
      if (!state.dedupAutoPicked && !q.source_org && !q.q && data.total === 0 && data.summary && data.summary.total_groups > 0) {
        state.dedupAutoPicked = true;
        const firstNonEmpty = ["exact_binary", "exact_text", "cross_format", "anomalies"].find(
          (k) => data.summary[k] && Number(data.summary[k].groups || 0) > 0
        );
        if (firstNonEmpty && firstNonEmpty !== q.kind) {
          q.kind = firstNonEmpty;
          q.page = 1;
          loadDedup();
          return;
        }
      }
      state.dedupAutoPicked = true;
      renderDedupPanel();
    } catch (e) {
      showToast(e.message);
    }
  }

  function renderDedupPanel() {
    const host = $("#libraryContent");
    if (!host || !state.dedupData || state.tab !== "library" || state.libSub !== "dedup") return;
    const d = state.dedupData;
    const q = state.dedupQuery;
    const s = d.summary || {};
    const totalPages = Math.max(1, Math.ceil(d.total / d.page_size));

    const kindDefs = [
      {
        key: "exact_binary",
        title: "内容完全一致",
        desc: "SHA-256 字节 100% 相同副本",
        stat: s.exact_binary || { groups: 0, redundant_files: 0, redundant_mb: 0 },
        showSize: true,
      },
      {
        key: "exact_text",
        title: "正文一字不差",
        desc: "Word/文本重存或带 (1) 副本（含内嵌图校验）",
        stat: s.exact_text || { groups: 0, redundant_files: 0, redundant_mb: 0 },
        showSize: true,
      },
      {
        key: "cross_format",
        title: "同名双格式",
        desc: "同文档的 .docx / .pdf / .doc（已排除课件与音频）",
        stat: s.cross_format || { groups: 0, redundant_files: 0, redundant_mb: 0 },
        showSize: true,
      },
      {
        key: "anomalies",
        title: "空文件与死链",
        desc: "0 字节占位文件或磁盘已缺失记录",
        stat: s.anomalies || { groups: 0, redundant_files: 0, redundant_mb: 0 },
        showSize: false,
      },
    ];

    const summaryCardsHtml = `
      <div class="dedup-kpi-grid" role="tablist" aria-label="查重级别分类">
        ${kindDefs.map((kd) => {
          const active = q.kind === kd.key;
          const subLine = kd.key === "anomalies"
            ? `${kd.stat.groups} 项待处理`
            : `冗余 ${kd.stat.redundant_files.toLocaleString()} 份${kd.showSize && kd.stat.redundant_mb > 0 ? ` · ${formatSizeMb(kd.stat.redundant_mb)}` : ""}`;
          return `
            <button class="dedup-kpi-card ${active ? "active" : ""}" data-action="dedup-set-kind" data-kind="${kd.key}" type="button">
              <div class="dedup-kpi-top">
                <span class="dedup-kpi-title">${kd.title}</span>
                <span class="dedup-kpi-num tabular">${Number(kd.stat.groups || 0).toLocaleString()} <small>组</small></span>
              </div>
              <div class="dedup-kpi-sub tabular">${subLine}</div>
              <div class="dedup-kpi-desc">${kd.desc}</div>
            </button>
          `;
        }).join("")}
      </div>
    `;

    const orgOpts = `<option value="">全部涉及来源 (${d.total.toLocaleString()} 组)</option>` + (d.orgs || []).map((o) =>
      `<option value="${esc(o.name)}" ${q.source_org === o.name ? "selected" : ""}>${esc(o.name)} (${o.count} 组)</option>`
    ).join("");

    const canBatch = q.kind !== "cross_format" && d.total > 0;
    const activeKindDef = kindDefs.find((k) => k.key === q.kind) || kindDefs[0];
    const modeDesc = state.dedupMode === "trash_file"
      ? "当前模式：移出资料库登记，并将重复原文件安全移入 H 盘 raw material/_dedup_trash/（可随时找回，绝不永久硬删）；已关联知识点自动迁移至保留主件。"
      : "当前模式（默认安全）：仅移出资料库登记，硬盘原文件纹丝不动；已关联知识点自动迁移至保留主件。";

    const groupsHtml = d.groups && d.groups.length ? d.groups.map((g, gi) => {
      const groupIdx = (d.page - 1) * d.page_size + gi + 1;
      const isAnom = g.kind === "anomalies";
      const chosenKeep = isAnom
        ? null
        : (state.dedupKeepChoice[g.group_id] && g.items.some((x) => x.id === state.dedupKeepChoice[g.group_id])
            ? state.dedupKeepChoice[g.group_id]
            : g.keep_id);
      const rmIds = isAnom
        ? g.items.map((x) => x.id)
        : g.items.filter((x) => x.id !== chosenKeep).map((x) => x.id);

      const badgeLabel = g.kind === "exact_binary"
        ? "字节 100% 一致"
        : g.kind === "exact_text"
          ? "正文一字不差"
          : g.kind === "cross_format"
            ? "同名双格式"
            : "异常文件";
      const badgeCls = g.kind === "exact_binary" || g.kind === "anomalies" ? "badge-warn" : "badge-primary";

      const rowsHtml = g.items.map((m, mi) => {
        const isKeep = !isAnom && m.id === chosenKeep;
        const sizeLabel = m.size_kb >= 1024 ? `${(m.size_kb / 1024).toFixed(2)} MB` : `${m.size_kb} KB`;
        return `
          <tr class="${isKeep ? "dedup-row-keep" : "dedup-row-dup"}">
            <td class="col-idx tabular">${mi + 1}</td>
            <td style="width:92px;white-space:nowrap">
              ${isAnom
                ? '<span class="badge badge-warn">待清理</span>'
                : `<label class="dedup-keep-radio">
                     <input type="radio" name="keep_${esc(g.group_id)}" data-action="dedup-pick-keep" data-gid="${esc(g.group_id)}" data-sid="${m.id}" ${isKeep ? "checked" : ""} />
                     <span class="badge ${isKeep ? "badge-success" : ""}">${isKeep ? (m.recommended_keep ? "推荐保留" : "保留主件") : "待清理"}</span>
                   </label>`}
            </td>
            <td>
              <div class="kp-title-cell" data-action="preview-source" data-id="${m.id}">${esc(m.file_name)}</div>
              <div class="dedup-path-line" title="${esc(m.file_path)}">${esc(m.file_path)}</div>
            </td>
            <td style="white-space:nowrap"><span class="badge">${esc(m.source_org)}</span></td>
            <td class="tabular" style="white-space:nowrap">${esc(m.format || "-")} · ${sizeLabel}</td>
            <td style="white-space:nowrap">
              ${m.is_integrated ? '<span class="badge badge-success">已整合</span>' : '<span class="badge">已登记</span>'}
              ${m.kp_ref_count > 0 ? `<span class="badge badge-primary" title="清理副本时引用将自动迁移到保留主件">引用 ${m.kp_ref_count}</span>` : ""}
            </td>
            <td style="text-align:right;white-space:nowrap">
              <button class="btn btn-ghost btn-sm" data-action="preview-source" data-id="${m.id}" type="button">预览</button>
            </td>
          </tr>
        `;
      }).join("");

      return `
        <article class="dedup-group-card" data-gid="${esc(g.group_id)}">
          <div class="dedup-group-head">
            <div class="dedup-group-title-wrap">
              <span class="dedup-group-idx tabular">#${groupIdx}</span>
              <span class="badge ${badgeCls}">${badgeLabel}</span>
              ${g.cross_org ? '<span class="badge badge-primary">跨来源</span>' : ""}
              <strong class="dedup-group-title">${esc(g.title)}</strong>
              <span class="dedup-group-meta tabular">${isAnom ? esc(g.reason) : `共 ${g.count} 份 · 可去重 ${rmIds.length} 份${g.redundant_mb > 0 ? `（约 ${formatSizeMb(g.redundant_mb)}）` : ""}`}</span>
            </div>
            <button class="btn btn-secondary btn-sm" data-action="dedup-clean-one" data-gid="${esc(g.group_id)}" type="button">
              ${isAnom ? "清理此异常项" : `清理本组冗余 (${rmIds.length} 份)`}
            </button>
          </div>
          ${!isAnom ? `<div class="dedup-group-reason">${esc(g.reason)}</div>` : ""}
          <div class="table-wrap">
            <table class="data-table dedup-table">
              <thead>
                <tr>
                  <th class="col-idx">#</th>
                  <th>处理决策</th>
                  <th>文档与磁盘相对路径</th>
                  <th>来源</th>
                  <th>格式与大小</th>
                  <th>状态</th>
                  <th style="text-align:right">比对</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </article>
      `;
    }).join("") : `
      <div class="dedup-empty">
        <strong>当前分类下没有发现重复文档</strong>
        <p>所有筛选范围内的资料都保持唯一。可切换上方其他查重级别，或点击「重新增量扫描」复查最新磁盘状态。</p>
      </div>
    `;

    const listAndPagerHtml = `
      <div class="dedup-groups-list">${groupsHtml}</div>
      <div class="pager tabular">
        <span>共 ${d.total.toLocaleString()} 组 · 上次指纹扫描：${esc(s.last_scanned || "刚刚")} · 第 ${d.page} / ${totalPages} 页</span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" data-action="dedup-page" data-page="${d.page - 1}" type="button" ${d.page <= 1 ? "disabled" : ""}>上一页</button>
          <button class="btn btn-secondary btn-sm" data-action="dedup-page" data-page="${d.page + 1}" type="button" ${d.page >= totalPages ? "disabled" : ""}>下一页</button>
        </div>
      </div>
    `;

    if (!$("#dedupWorkspaceShell") || !$("#dedupResultsHost")) {
      host.innerHTML = `
        <div class="dedup-workspace" id="dedupWorkspaceShell">
          <div id="dedupSummaryHost">${summaryCardsHtml}</div>
          <div class="dedup-toolbar">
            <div class="dedup-toolbar-row">
              <input class="input grow" id="dedupSearchInput" type="search" placeholder="搜索重复文档名或路径..." value="${esc(q.q)}" />
              <select class="select" id="dedupOrgSel" aria-label="按来源筛选重复组">${orgOpts}</select>
              <button class="btn btn-secondary" id="dedupScanBtn" data-action="dedup-scan" type="button">
                ${state.dedupScanning ? "增量扫描中..." : "重新增量扫描"}
              </button>
              <span id="dedupBatchHost">
                ${canBatch ? `<button class="btn btn-primary" data-action="dedup-batch-confirm" type="button">按推荐清理「${activeKindDef.title}」冗余</button>` : ""}
              </span>
            </div>
            <div class="dedup-mode-bar">
              <div class="dedup-mode-switch" role="radiogroup" aria-label="重复文档清理方式">
                <label class="dedup-mode-opt ${state.dedupMode === "db_only" ? "active" : ""}">
                  <input type="radio" name="dedupMode" data-action="dedup-set-mode" value="db_only" ${state.dedupMode === "db_only" ? "checked" : ""} />
                  <span>仅移出资料库登记（保留硬盘原件）</span>
                </label>
                <label class="dedup-mode-opt ${state.dedupMode === "trash_file" ? "active" : ""}">
                  <input type="radio" name="dedupMode" data-action="dedup-set-mode" value="trash_file" ${state.dedupMode === "trash_file" ? "checked" : ""} />
                  <span>移出登记并移入回收目录（释放空间 · 可恢复）</span>
                </label>
              </div>
              <div class="dedup-mode-hint" id="dedupModeHint">${modeDesc}</div>
            </div>
          </div>
          <div id="dedupResultsHost">${listAndPagerHtml}</div>
        </div>
      `;
    } else {
      const sh = $("#dedupSummaryHost");
      if (sh) sh.innerHTML = summaryCardsHtml;
      const osel = $("#dedupOrgSel");
      if (osel) {
        osel.innerHTML = orgOpts;
        osel.value = q.source_org;
      }
      const sInp = $("#dedupSearchInput");
      if (sInp && document.activeElement !== sInp && sInp.value !== q.q) sInp.value = q.q;
      const scanBtn = $("#dedupScanBtn");
      if (scanBtn) {
        scanBtn.disabled = state.dedupScanning;
        scanBtn.textContent = state.dedupScanning ? "增量扫描中..." : "重新增量扫描";
      }
      const bh = $("#dedupBatchHost");
      if (bh) {
        bh.innerHTML = canBatch
          ? `<button class="btn btn-primary" data-action="dedup-batch-confirm" type="button">按推荐清理「${activeKindDef.title}」冗余</button>`
          : "";
      }
      document.querySelectorAll(".dedup-mode-opt").forEach((lbl) => {
        const inp = lbl.querySelector("input");
        lbl.classList.toggle("active", Boolean(inp && inp.value === state.dedupMode));
      });
      const mh = $("#dedupModeHint");
      if (mh) mh.textContent = modeDesc;
      const rh = $("#dedupResultsHost");
      if (rh) rh.innerHTML = listAndPagerHtml;
    }
    syncCustomSelects($("#dedupWorkspaceShell"));
  }

  async function triggerDedupScan() {
    if (state.dedupScanning) return;
    state.dedupScanning = true;
    renderDedupPanel();
    try {
      const res = await api("/api/sources/dedup/scan", { method: "POST", body: { force: false } });
      const m = res.scan_meta || {};
      showToast(`增量查重完成：核对 ${Number(m.total_sources || 0).toLocaleString()} 份，更新 ${m.updated_fingerprints || 0} 份（${m.elapsed_s || 0}s）`);
      await loadDedup();
    } catch (err) {
      showToast(err.message);
    } finally {
      state.dedupScanning = false;
      renderDedupPanel();
    }
  }

  async function executeDedupCleanup(payload) {
    try {
      const res = await api("/api/sources/dedup/cleanup", { method: "POST", body: payload });
      const parts = [`已清理 ${res.removed_db} 份冗余登记`];
      if (res.moved_files > 0) parts.push(`移入回收目录 ${res.moved_files} 个文件（释放 ${formatSizeMb(res.freed_mb)}）`);
      if (res.migrated_refs > 0) parts.push(`自动迁移 ${res.migrated_refs} 条知识点引用`);
      showToast(parts.join("，"));
      await loadBootstrap();
      await loadDedup();
    } catch (err) {
      showToast(err.message);
    }
  }

  function openDedupBatchConfirmModal() {
    if (!state.dedupData) return;
    const q = state.dedupQuery;
    const s = state.dedupData.summary || {};
    const stat = s[q.kind] || { groups: state.dedupData.total, redundant_files: state.dedupData.total, redundant_mb: 0 };
    const titleMap = {
      exact_binary: "内容完全一致（字节 100% 相同）",
      exact_text: "正文一字不差（Word/文本副本）",
      anomalies: "空文件与死链异常",
    };
    const scopeTxt = q.source_org ? `来源「${q.source_org}」下的 ${state.dedupData.total} 组` : `全部 ${stat.groups} 组（共 ${stat.redundant_files} 份冗余）`;
    const modeTxt = state.dedupMode === "trash_file"
      ? "移出资料库登记，并将重复原文件安全移动至 H 盘 raw material/_dedup_trash/（可随时还原，不执行永久删除）"
      : "仅移出资料库登记，硬盘上的原始文件保持不动";
    openModal(`
      <div class="modal-head">
        <h3>确认批量清理重复文档</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.65">
        <p style="margin:0">即将按每组的<strong>推荐保留主件</strong>（优先保留已整合/被引用/路径简洁版本），清理以下冗余项：</p>
        <div class="dedup-confirm-box">
          <div><strong>清理级别：</strong>${esc(titleMap[q.kind] || q.kind)}</div>
          <div><strong>清理范围：</strong>${esc(scopeTxt)}${!q.source_org && stat.redundant_mb > 0 ? ` · 约 ${formatSizeMb(stat.redundant_mb)}` : ""}</div>
          <div><strong>执行方式：</strong>${esc(modeTxt)}</div>
          <div><strong>引用保护：</strong>若被清理副本已关联知识点，系统会自动将出处引用无缝迁移到保留主件。</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" data-action="dedup-batch-exec" type="button">确认执行清理</button>
        </div>
      </div>
    `);
  }

  async function submitUploadPayload(payload, btn) {
    if (btn) {
      btn.disabled = true;
      btn.textContent = payload.force_duplicate ? "强制归档中..." : "查重并归档整合中...";
    }
    try {
      const resp = await fetch("/api/sources/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({ ok: false, error: "响应解析失败" }));
      if (data && data.duplicate && data.existing) {
        state.pendingUploadPayload = payload;
        const ex = data.existing;
        const matchLabel =
          data.match_type === "exact_binary" ? "字节 100% 一致" :
          data.match_type === "exact_text" ? "正文与内嵌图一致" :
          data.match_type === "cross_format" ? "同名其他格式已存在" : "重复文档";
        openModal(`
          <div class="modal-head">
            <h3>入库前查重拦截：${esc(matchLabel)}</h3>
            <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;line-height:1.65">
            <p style="margin:0;color:var(--foreground)">${esc(data.reason || "资料库中已存在相同内容的文档")}，已自动拦截避免重复入库：</p>
            <div class="dedup-confirm-box">
              <div><strong>已有文档：</strong>${esc(ex.file_name)}</div>
              <div><strong>所属来源：</strong>${esc(ex.source_org)} · ${esc(ex.format || "")} · ${ex.size_kb} KB</div>
              <div><strong>相对路径：</strong><span class="dedup-path-line" style="display:inline">${esc(ex.file_path)}</span></div>
              <div><strong>整合状态：</strong>${ex.is_integrated ? "已整合进学习模块" : "已登记"}</div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
              <button class="btn btn-secondary" data-action="preview-source" data-id="${ex.id}" type="button">预览已有文档</button>
              <button class="btn btn-secondary" data-action="close-modal" type="button">取消上传</button>
              <button class="btn btn-primary" data-action="upload-force-save" type="button">仍然强制保存</button>
            </div>
          </div>
        `);
        return;
      }
      if (!resp.ok || data.ok === false) {
        throw new Error(data.error || `上传失败 (${resp.status})`);
      }
      state.pendingUploadPayload = null;
      closeModal();
      const integ = data.integration;
      if (integ) {
        showToast(`已归档并整合：新增 ${integ.new_kp_count} 条，对齐合并 ${integ.merged_kp_count} 条`);
      } else {
        showToast("资料已归档至分类资料库");
      }
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "归档并立即整合";
      }
    }
  }

  // ── 弹窗：新建/编辑孩子档案、知识点详情、资料预览、新增资料上传 ──
  function openModal(html, wide = false) {
    closeCustomSelectMenu();
    const bd = $("#modalBackdrop");
    bd.innerHTML = `<div class="modal-box ${wide ? "wide" : ""}">${html}</div>`;
    bd.classList.remove("hidden");
    syncCustomSelects(bd);
    syncScrollLock();
  }

  function closeModal() {
    closeCustomSelectMenu();
    hidePenPopover();
    $("#modalBackdrop").classList.add("hidden");
    $("#modalBackdrop").innerHTML = "";
    syncScrollLock();
  }

  function openProfileModal(editingProf) {
    const acc = currentAccount();
    const allowedStages = (acc && Array.isArray(acc.allowed_stages) && acc.allowed_stages.length)
      ? acc.allowed_stages
      : ["senior", "junior"];
    const defStage = allowedStages[0];
    const p = editingProf || {
      id: "", name: "", avatar_color: "#2b6cb0", stage: defStage, grade: defStage === "junior" ? "初三" : "高二",
      daily_minutes: 15, micro_pack_size: 8,
    };
    const stageOptionsHtml = [
      allowedStages.includes("senior") ? `<option value="senior" ${p.stage === "senior" ? "selected" : ""}>高中 / 高考</option>` : "",
      allowedStages.includes("junior") ? `<option value="junior" ${p.stage === "junior" ? "selected" : ""}>初中 / 中考</option>` : "",
    ].join("");
    const swatches = AVATAR_COLORS.map((c) => `
      <button type="button" class="swatch ${c === p.avatar_color ? "active" : ""}" style="background:${c}" data-action="pick-swatch" data-color="${c}" aria-label="头像色 ${c}"></button>
    `).join("");

    openModal(`
      <div class="modal-head">
        <h3>${p.id ? "修改学习档案设置" : "新建学习档案"}</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <form id="profileForm" class="form-grid">
        <input type="hidden" name="id" value="${esc(p.id)}" />
        <input type="hidden" name="avatar_color" id="profColorVal" value="${esc(p.avatar_color)}" />
        <div class="field">
          <label for="profName">孩子昵称</label>
          <input class="input" id="profName" name="name" required maxlength="20" value="${esc(p.name)}" placeholder="例如：大宝 / 小雨" />
        </div>
        <div class="field">
          <label for="profStage">当前学段</label>
          <select class="select" id="profStage" name="stage">
            ${stageOptionsHtml}
          </select>
        </div>
        <div class="field">
          <label for="profGrade">年级标签</label>
          <input class="input" id="profGrade" name="grade" maxlength="16" value="${esc(p.grade)}" placeholder="例如：高三 / 初三" />
        </div>
        <div class="field">
          <label for="profMin">每日专注目标（分钟）</label>
          <input class="input" id="profMin" name="daily_minutes" type="number" min="5" max="60" value="${esc(p.daily_minutes)}" />
        </div>
        <div class="field">
          <label for="profPack">每包微卡数量（建议 6–8 张）</label>
          <input class="input" id="profPack" name="micro_pack_size" type="number" min="4" max="15" value="${esc(p.micro_pack_size)}" />
        </div>
        <div class="field">
          <label>头像颜色</label>
          <div class="color-swatches">${swatches}</div>
        </div>
        ${p.id ? `
          <div class="field full">
            <div class="prof-banner-jump">
              <span>首页个性表头（鲲鹏 / 菜鸡 / 静水）可在个人信息页自由切换</span>
              <button class="btn btn-secondary btn-sm" data-action="open-hero-banner-modal" type="button">前往个人信息页设置</button>
            </div>
          </div>
        ` : ""}
        <div class="field full" style="flex-direction:row;justify-content:flex-end;gap:10px;margin-top:6px">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" type="submit">保存档案</button>
        </div>
      </form>
    `);
  }

  async function openKpModal(kpId) {
    const seq = ++state.reqSeq.kp;
    const pid = activePid();
    try {
      const res = await api(`/api/kp/${kpId}?profile_id=${encodeURIComponent(pid)}`);
      if (seq !== state.reqSeq.kp || activePid() !== pid) return;
      const it = res.item;
      const detail = it.detail || {};
      const examples = Array.isArray(detail.examples) ? detail.examples : (detail.example ? [detail.example] : []);
      const refs = Array.isArray(it.source_refs) ? it.source_refs : [];
      const anns = it.annotations || [];
      const isTranslation = it.facet === "translation";
      const isLongSent = !isTranslation && (it.facet === "longsent" || it.facet === "grammar") && Boolean(detail.sentence);
      const isExamPassage = (it.facet === "reading_comp" || it.facet === "cloze") && Array.isArray(detail.paragraphs) && detail.paragraphs.length > 0;
      const isGrammarRule = !isExamPassage && (
        (Array.isArray(detail.rules) && detail.rules.length > 0) ||
        (it.facet === "grammar" && Array.isArray(detail.drills) && detail.drills.length > 0)
      );
      const isWriting = it.facet === "writing" && (
        (Array.isArray(detail.openings) && detail.openings.length) ||
        (Array.isArray(detail.bodies) && detail.bodies.length) ||
        Boolean(detail.sample) ||
        (Array.isArray(detail.extra_samples) && detail.extra_samples.length)
      );
      const hasSpeakableEn = /[A-Za-z]{2,}/.test(String(it.title || ""));
      const modalNotesHtml = renderStructuredNotesHtml(detail, {
        title: it.title,
        subtitle: it.subtitle,
        summary: it.summary,
        examples: Array.isArray(detail.examples) ? detail.examples : [],
        refs: Array.isArray(it.source_refs) ? it.source_refs : [],
      });

      const modalMainHtml = it.facet === "reading"
        ? renderBilingualTableHtml(it, false)
        : isTranslation
          ? renderTranslationCardHtml(it, false)
          : isLongSent
            ? renderLongSentenceHtml(it, false)
            : isExamPassage
              ? renderExamPassageHtml(it, false)
              : isGrammarRule
                ? renderGrammarRulesHtml(it, false)
                : isWriting
                  ? renderWritingTemplateHtml(it, false)
                  : `
                  <div class="meaning-main" data-annotatable="1">${highlightStudyTextHtml(it.summary)}</div>
                  ${it.facet === "vocab" ? renderVocabEnrichHtml(it) : ""}
                  ${examples.length ? `<div class="example-block" style="margin-top:12px" data-annotatable="1">${renderExamplesHtml(examples.slice(0, 5), it.title)}</div>` : ""}
                  ${modalNotesHtml ? `<div style="margin-top:10px">${modalNotesHtml}</div>` : ""}
                  ${refs.length ? `<div style="margin-top:10px">${renderSourceRefsHtml(refs, { limit: 6, prefix: "整合出处：" })}</div>` : ""}
                `;

      openModal(`
        <div class="modal-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h3>${esc(it.title)}</h3>
            <span class="badge">${esc((FACET_META[it.facet] || {}).label || it.facet)}</span>
          </div>
          <div style="display:flex;gap:6px">
            ${hasSpeakableEn ? `<button class="btn btn-ghost btn-sm" data-action="speak-card" data-text="${esc(it.title)}" type="button">朗读</button>` : ""}
            <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
          </div>
        </div>

        <div data-kp-id="${it.id}" data-context-title="${esc(it.title)}">
          ${it.subtitle ? `<div style="color:var(--muted-foreground);font-size:13.5px;margin-bottom:10px">${esc(it.subtitle)}</div>` : ""}
          ${modalMainHtml}

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">
            <div style="font-size:13px;font-weight:600;margin-bottom:8px">给这条加一条荧光笔标注（自动进入重点巩固）</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <select class="select" id="modalAnnPen">
                <option value="yellow">黄色 · 重点</option>
                <option value="green">绿色 · 熟词新义</option>
                <option value="blue">蓝色 · 好句搭配</option>
                <option value="pink">粉色 · 易错提醒</option>
              </select>
              <input class="input grow" id="modalAnnNote" placeholder="写一句自己的提醒或例句笔记..." maxlength="140" />
              <button class="btn btn-primary btn-sm" data-action="submit-kp-ann" data-kp-id="${it.id}" data-title="${esc(it.title)}" type="button">保存标注</button>
            </div>
          </div>

          ${anns.length ? `
            <div style="margin-top:14px">
              <div style="font-size:12.5px;color:var(--muted-foreground);margin-bottom:6px">我在这条留过的标注：</div>
              <div class="ann-list" style="max-height:180px">
                ${anns.map((a) => `
                  <div class="ann-item">
                    <div><span class="ann-quote pen-${esc(a.pen_color || "yellow")}">${esc(a.quote_text)}</span></div>
                    ${a.note_text ? `<div style="font-size:13px">${esc(a.note_text)}</div>` : ""}
                  </div>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      `, true);
    } catch (e) {
      showToast(e.message);
    }
  }

  function renderDocRunsHtml(runs) {
    return (runs || []).map((r) => {
      const raw = String(r.t || "");
      // 把收敛后的 " ___ " 渲染成紧凑下划线，避免原卷大段空格撑出大片空白
      let html = esc(raw).replace(/ ___ /g, '<span class="doc-blank" aria-label="填空"></span>');
      // 突出【答案】【导语】【解析】【范文】等标签词
      html = html.replace(/(【[^】]{1,8}】)/g, '<span class="doc-tag">$1</span>');
      if (r.b && r.a) return `<strong class="doc-accent">${html}</strong>`;
      if (r.b) return `<strong class="doc-bold">${html}</strong>`;
      if (r.a) return `<span class="doc-accent">${html}</span>`;
      return html;
    }).join("");
  }

  /**
   * 将解析文本自动拆分成「按题号独立分行的蓝色解析区」+「独立紫色译文行」，
   * 同时复用 highlightStudyTextHtml 为英文词组、语法术语加语义高亮。
   */
  function renderExplainLinesHtml(rawExp) {
    const src = String(rawExp || "").trim();
    if (!src) return "";
    let expPart = src;
    let transPart = "";
    const mTrans = src.match(/(?:^|[\s。；;!！?？])(参考译文|译文|句意)\s*[:：]\s*([\s\S]+)$/);
    if (mTrans) {
      const cutAt = mTrans.index + (mTrans[0].startsWith(mTrans[1]) ? 0 : 1);
      expPart = src.slice(0, cutAt).trim();
      transPart = mTrans[2].trim();
    }

    const parts = [];
    if (expPart) {
      const reItem = /(?:^|[\s；;])(\d{1,2}\s*[.．、]|（\d{1,2}）|\(\d{1,2}\))\s*/g;
      const hits = [];
      let m;
      while ((m = reItem.exec(expPart)) !== null) {
        const prevCh = m.index > 0 ? expPart[m.index - 1] : "";
        if (/\d/.test(prevCh)) continue;
        hits.push({ idx: m.index, start: m.index + m[0].length, no: m[1].replace(/[（）()\s.．、]/g, "") });
      }
      if (hits.length >= 2) {
        const lead = expPart.slice(0, hits[0].idx).trim();
        if (lead) parts.push(`<div class="ans-exp-single">${highlightStudyTextHtml(lead)}</div>`);
        const rows = hits.map((h, k) => {
          const end = k + 1 < hits.length ? hits[k + 1].idx : expPart.length;
          const body = expPart.slice(h.start, end).replace(/[；;\s]+$/, "").trim();
          return `<div class="ans-exp-row"><span class="ans-exp-no tabular">${esc(h.no)}</span><span class="ans-exp-txt">${highlightStudyTextHtml(body)}</span></div>`;
        }).join("");
        parts.push(`<div class="ans-exp-list">${rows}</div>`);
      } else {
        parts.push(`<div class="ans-exp-single">${highlightStudyTextHtml(expPart)}</div>`);
      }
    }
    if (transPart) {
      parts.push(`<div class="ans-trans-row"><span class="ans-badge-trans">译文</span><span class="ans-trans-txt">${esc(transPart)}</span></div>`);
    }
    return parts.join("");
  }

  /**
   * 将试卷/学案的答案与解析块渲染为三色分层结构：
   * 1) 绿色答案层（多空自动拆成独立绿底胶囊）；
   * 2) 蓝色解析层（多题号自动分行 + 语义高亮）；
   * 3) 紫色译文层（自动剥离内嵌 译文： 独立成行）。
   */
  function renderTriColorAnswerHtml(runs) {
    const full = (runs || []).map((r) => String(r.t || "")).join("").trim();
    if (!full) return "";

    const mFull = full.match(/^【(答案[^】]*)】\s*([\s\S]*)$/);
    if (mFull) {
      const keyLabel = mFull[1].trim();
      const rest = mFull[2].trim();
      let ansStr = rest;
      let expLabel = "";
      let expStr = "";
      const mExp = rest.match(/【(解析|详解|分析|点睛|思路点拨|导语)】\s*([\s\S]*)$/);
      if (mExp) {
        ansStr = rest.slice(0, mExp.index).trim();
        expLabel = mExp[1];
        expStr = mExp[2].trim();
      } else {
        const mColonExp = rest.match(/(?:^|\s)(解析|详解)\s*[:：]\s*([\s\S]*)$/);
        if (mColonExp) {
          ansStr = rest.slice(0, mColonExp.index).trim();
          expLabel = mColonExp[1];
          expStr = mColonExp[2].trim();
        }
      }

      let directTrans = "";
      if (!expStr) {
        const mDt = ansStr.match(/(?:^|[\s。；;])(参考译文|译文|句意)\s*[:：]\s*([\s\S]+)$/);
        if (mDt) {
          const cutAt = mDt.index + (mDt[0].startsWith(mDt[1]) ? 0 : 1);
          ansStr = ansStr.slice(0, cutAt).trim();
          directTrans = mDt[2].trim();
        }
      }

      let keyBodyHtml = "";
      const reKeyHit = /(?:^|[\s；;])(\d{1,2})\s*[.．、]\s*/g;
      const kHits = [];
      let km;
      while ((km = reKeyHit.exec(ansStr)) !== null) {
        kHits.push({ idx: km.index, start: km.index + km[0].length, no: km[1] });
      }
      if (kHits.length >= 2) {
        const pills = kHits.map((h, i) => {
          const end = i + 1 < kHits.length ? kHits[i + 1].idx : ansStr.length;
          const val = ansStr.slice(h.start, end).replace(/[；;\s]+$/, "").trim();
          return `<span class="ans-pill"><span class="ans-pill-no tabular">${esc(h.no)}</span><span class="ans-pill-val">${esc(val)}</span></span>`;
        }).join("");
        keyBodyHtml = `<span class="ans-pill-group">${pills}</span>`;
      } else {
        keyBodyHtml = `<span class="ans-key-text">${esc(ansStr)}</span>`;
      }

      const chunks = [];
      chunks.push(`<div class="ans-key-row"><span class="ans-badge-key">${esc(keyLabel)}</span>${keyBodyHtml}</div>`);
      if (expStr) {
        chunks.push(`<div class="ans-exp-block"><span class="ans-badge-exp">${esc(expLabel || "解析")}</span><div class="ans-exp-body">${renderExplainLinesHtml(expStr)}</div></div>`);
      }
      if (directTrans) {
        chunks.push(`<div class="ans-trans-row"><span class="ans-badge-trans">译文</span><span class="ans-trans-txt">${esc(directTrans)}</span></div>`);
      }
      return `<div class="ans-tri-wrap">${chunks.join("")}</div>`;
    }

    const mTagOnly = full.match(/^【(解析|详解|分析|点睛|导语|思路点拨|写作指导|写作思路|参考范文|范文)】\s*([\s\S]*)$/);
    if (mTagOnly) {
      const tag = mTagOnly[1];
      const body = mTagOnly[2].trim();
      const isModel = tag.includes("范文");
      return `<div class="ans-tri-wrap"><div class="${isModel ? "ans-key-row" : "ans-exp-block"}"><span class="${isModel ? "ans-badge-key" : "ans-badge-exp"}">${esc(tag)}</span><div class="ans-exp-body">${isModel ? esc(body) : renderExplainLinesHtml(body)}</div></div></div>`;
    }

    const mTrOnly = full.match(/^(?:【?(?:参考译文|译文|句意)】?)\s*[:：]?\s*([\s\S]+)$/);
    if (mTrOnly) {
      return `<div class="ans-tri-wrap"><div class="ans-trans-row"><span class="ans-badge-trans">译文</span><span class="ans-trans-txt">${esc(mTrOnly[1].trim())}</span></div></div>`;
    }

    return `<div class="doc-p doc-kind-answer_detail">${renderDocRunsHtml(runs)}</div>`;
  }

  /**
   * 识别试卷/学案中单行多选项（如 "21. A. xxx B. xxx C. xxx D. xxx" 或 "A. xxx B. xxx"），
   * 拆成清晰的选项网格，避免 HTML 空格折叠导致的选项粘连。
   */
  function tryRenderOptionGridHtml(runs) {
    const full = (runs || []).map((r) => String(r.t || "")).join("").trim();
    if (!full || full.length > 320) return "";
    // 排除选词填空词库行（含 E. / F.）和题干超长句
    if (/\bE\s*[.．]/.test(full)) return "";
    const mLead = full.match(/^(\d{1,2}\s*[.．、])?\s*(A\s*[.．][\s\S]+)$/) || full.match(/^()([BC]\s*[.．][\s\S]+)$/);
    if (!mLead) return "";
    const qPrefix = (mLead[1] || "").trim();
    const rest = mLead[2].replace(/\s*___\s*/g, " ").trim();
    // 切分 A./B./C./D.（兼容无空格粘连如 A. problemB. result）
    const matches = Array.from(rest.matchAll(/(?:^|\s|(?<=[a-z0-9\)\u4e00-\u9fff]))([A-D])\s*[.．]\s*/g));
    if (matches.length < 2) return "";
    const opts = [];
    for (let k = 0; k < matches.length; k += 1) {
      const cur = matches[k];
      const start = cur.index + cur[0].length;
      const end = k + 1 < matches.length ? matches[k + 1].index : rest.length;
      const label = cur[1];
      const text = rest.slice(start, end).trim();
      if (text) opts.push({ label, text });
    }
    if (opts.length < 2) return "";
    const colsCls = opts.some((o) => o.text.length > 26) ? "is-2col" : "is-4col";
    return `
      <div class="doc-opt-row">
        ${qPrefix ? `<span class="doc-opt-qno tabular">${esc(qPrefix)}</span>` : ""}
        <div class="doc-opt-grid ${colsCls}">
          ${opts.map((o) => `<span class="doc-opt-item"><strong>${esc(o.label)}.</strong> ${esc(o.text)}</span>`).join("")}
        </div>
      </div>
    `;
  }

  /**
   * 精准抽取文档章节目录：
   * 1) 若文档含 >=2 处单元级标题（如 Unit One Reading A / Reading B / 第X单元 / 表格 unit_title），
   *    目录只收敛到单元级大标题（并自动拼接所属册别/单元前缀 + 文末独立 Summary），排除封面词句、人名小节和零碎小题；
   * 2) 若为 PPTX 幻灯片课件，保留简洁页码主题；
   * 3) 若为试卷或专题讲义，只保留一级大题或专题大节（I./II./III./Section/专题/考点精讲/真题速递/一、二、）。
   */
  function extractDocTocItems(blocks) {
    const tblAnchorMap = new Map();
    if (!Array.isArray(blocks) || blocks.length < 6) return { tocItems: [], tblAnchorMap };

    const getPText = (b) => (b && b.type === "p" ? (b.runs || []).map((r) => String(r.t || "")).join("").trim() : "");
    const unitRe = /^(?:Unit\s*(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|\d+)\b|Reading\s+[A-D]\b|Module\s*\d+\b|Chapter\s*\d+\b|Lesson\s*\d+\b|第[一二三四五六七八九十\d]+单元)/i;
    const bookPrefixRe = /^(?:选择性?必修[一二三四五\d]+|必修[一二三四五\d]+|高[一二三][上下]?)$/;
    const slideRe = /^第\s*\d+(?:[–\-]\d+)?\s*\/\s*\d+\s*页|^第\s*\d+[–\-]\d+\s*页/;

    // 第一优先级：扫描单元/课文级标题
    const unitItems = [];
    let curBookPrefix = "";
    let curUnitNum = "";
    blocks.forEach((b, idx) => {
      if (b.type === "table" && Array.isArray(b.rich_rows)) {
        b.rich_rows.forEach((rCells, rIdx) => {
          if (!Array.isArray(rCells) || rCells.length !== 1) return;
          const c0 = rCells[0];
          if (c0 && c0.tier === "unit_title" && c0.t) {
            const raw = String(c0.t).replace(/\s+/g, " ").trim();
            if (!unitRe.test(raw)) return;
            const mU = raw.match(/^(Unit\s*(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|\d+))/i);
            if (mU) curUnitNum = mU[1];
            const aid = `doc-tbl-u-${idx}-${rIdx}`;
            tblAnchorMap.set(`${idx}:${rIdx}`, aid);
            const fullLbl = curBookPrefix ? `${curBookPrefix} · ${raw}` : raw;
            unitItems.push({ idx: -1, id: aid, label: fullLbl.length > 34 ? `${fullLbl.slice(0, 33)}…` : fullLbl, isUnit: true });
          }
        });
      } else if (b.type === "p") {
        const kind = b.kind || "body";
        if (kind !== "heading" && kind !== "section") return;
        const t = getPText(b).replace(/\s+/g, " ").trim();
        if (!t || t.length > 72) return;
        if (bookPrefixRe.test(t)) {
          curBookPrefix = t.replace("选择性必修", "选必");
          return;
        }
        if (unitRe.test(t)) {
          const mU = t.match(/^(Unit\s*(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|\d+))/i);
          if (mU) curUnitNum = mU[1];
          let lbl = t;
          if (/^Reading\s+[A-D]\b/i.test(t) && curUnitNum) {
            lbl = `${curUnitNum} ${t}`;
          }
          if (curBookPrefix) lbl = `${curBookPrefix} · ${lbl}`;
          unitItems.push({ idx, id: `doc-sec-${idx}`, label: lbl.length > 34 ? `${lbl.slice(0, 33)}…` : lbl, isUnit: true });
        } else if (/^Summary\b/i.test(t) && unitItems.length >= 2) {
          unitItems.push({ idx, id: `doc-sec-${idx}`, label: "Summary · 概要写作", isUnit: true });
        }
      }
    });

    if (unitItems.length >= 2) {
      return { tocItems: unitItems, tblAnchorMap };
    }

    // 第二优先级：PPTX 幻灯片页导航
    const slideItems = [];
    blocks.forEach((b, idx) => {
      if (b.type !== "p" || (b.kind || "") !== "section") return;
      const t = getPText(b).replace(/\s+/g, " ").trim();
      if (slideRe.test(t)) {
        slideItems.push({ idx, id: `doc-sec-${idx}`, label: t.length > 28 ? `${t.slice(0, 27)}…` : t, isUnit: false });
      }
    });
    if (slideItems.length >= 3) {
      return { tocItems: slideItems, tblAnchorMap };
    }

    // 第三优先级：试卷、专题讲义及结构化词表/分册/篇目（仅保留一级大节，排除卷头、考号姓名、孤立 (A)/(B) 与重复【考题印证】）
    const examRe = /^(?:(?:I|II|III|IV|V|VI|Ⅰ|Ⅱ|Ⅲ|Ⅳ|Ⅴ|Ⅵ)\s*[.．、]|Section\s+[A-E]\b|Part\s+[IVX\d]+\b|Grammar\s+and\s+Vocabulary|Reading\s+Comprehension|Listening|Translation|附加题|专题\s*\d+|Passage\s*\d+|字母\s*[A-Z]|第\s*\d+\s*册|第\s*\d+\s*篇|第\s*\d+[–\-]\d+\s*组|\d+\.\s*(?:AAA|AAB|ABA|ABB|ABC)\s*型|\d+\.\s*-[a-z]+|考纲解读|考点精讲|真题速递|模拟训练|典例精析|[一二三四五六七八九十]+[、.．]\s*[\u4e00-\u9fff])/i;
    const banRe = /^(?:班级|姓名|考号|学号|Class|Name|Learning Plan|For Senior|【考题印证】|【答案】|【解析】|\(\s*[A-E]\s*\)$|\(\d+\))/i;
    const secItems = [];
    blocks.forEach((b, idx) => {
      if (b.type !== "p") return;
      const kind = b.kind || "body";
      if (kind !== "section" && kind !== "heading") return;
      const t = getPText(b).replace(/\s+/g, " ").trim();
      if (!t || t.length < 3 || t.length > 46) return;
      if (banRe.test(t)) return;
      if (examRe.test(t)) {
        secItems.push({ idx, id: `doc-sec-${idx}`, label: t.length > 26 ? `${t.slice(0, 25)}…` : t, isUnit: false });
      }
    });
    return { tocItems: secItems, tblAnchorMap };
  }

  /**
   * 识别原始试卷/周测文档 blocks 里的完形填空区段，返回按起始块下标索引的 Map，
   * 便于在 renderDocBlocksHtml 中直接渲染为全站统一的三栏对照表格（左原文｜中本段选项与解析｜右对应中文译文）。
   */
  function detectDocClozeSections(blocks) {
    const map = new Map();
    if (!Array.isArray(blocks) || blocks.length < 10) return map;

    const getPText = (b) => (b && b.type === "p" ? (b.runs || []).map((r) => String(r.t || "")).join("").trim() : "");
    const blankPat = /(?:_{2,}\s*(\d{1,3})\s*_{2,}|\(\s*(\d{1,3})\s*\)\s*_{2,})/g;
    const extractBlanks = (s) => {
      const nums = [];
      let m;
      blankPat.lastIndex = 0;
      while ((m = blankPat.exec(s)) !== null) {
        const n = Number(m[1] || m[2] || 0);
        if (n >= 1 && n <= 300) nums.push(n);
      }
      return nums;
    };

    const parseFourOptsLine = (s) => {
      // 解析单行如 "21. A. problem   B. result   C. need   D. destination" 或 "101.A. fooB. barC. bazD. qux"
      const mHead = s.match(/^(?:\(\s*\)\s*)?(\d{1,3})\s*[.．、)]\s*(A\s*[.．、].+)$/);
      if (!mHead) return null;
      const qno = Number(mHead[1]);
      const rest = mHead[2];
      const matches = [...rest.matchAll(/(?:^|\s|(?<=[^\sA-Za-z])|(?<=[a-z'’]))([A-D])\s*[.．、]\s*/g)];
      const seen = new Map();
      for (let mi = 0; mi < matches.length; mi += 1) {
        const k = matches[mi][1];
        if (seen.has(k)) continue;
        const start = matches[mi].index + matches[mi][0].length;
        const end = mi + 1 < matches.length ? matches[mi + 1].index : rest.length;
        const txt = rest.slice(start, end).trim();
        if (txt) seen.set(k, txt);
      }
      if (seen.size < 3) return null;
      const options = ["A", "B", "C", "D"].filter((k) => seen.has(k)).map((k) => ({ k, t: seen.get(k) }));
      return { no: qno, options };
    };

    const parseTwoOptsLine = (s) => {
      const matches = [...s.matchAll(/(?:^|\s)([A-D])\s*[.．、]\s*/g)];
      if (matches.length < 2) return null;
      const opts = [];
      for (let mi = 0; mi < matches.length; mi += 1) {
        const start = matches[mi].index + matches[mi][0].length;
        const end = mi + 1 < matches.length ? matches[mi + 1].index : s.length;
        const txt = s.slice(start, end).trim();
        if (txt) opts.push({ k: matches[mi][1], t: txt });
      }
      return opts.length >= 2 ? opts : null;
    };

    const parseInlineAns = (s) => {
      // 解析 "【答案 · 完形 21】C (need) 【解析】..." 或 "【解析】A ..."
      const m = s.match(/【答案[^】]*】\s*([A-D])(?:\s*\(([^)]+)\))?\s*(?:【解析】\s*)?(.*)$/);
      if (m) {
        const key = m[1];
        const word = m[2] ? `(${m[2]}) ` : "";
        const exp = (m[3] || "").trim();
        return { answer: key, explain: `${word}${exp}`.trim() };
      }
      const m2 = s.match(/【解析】\s*([A-D])(?![A-Za-z])[；;。\s]*(.*)$/);
      if (m2) return { answer: m2[1], explain: (m2[2] || "").trim() };
      return null;
    };

    let i = 0;
    while (i < blocks.length) {
      const b = blocks[i];
      if (b.type !== "p") { i += 1; continue; }
      const t = getPText(b);
      const parsed = parseFourOptsLine(t);
      if (!parsed) { i += 1; continue; }

      // 检查紧前是否有一道两行拆分的第 1 题（如 14242 的 A./B. + C./D. + inline_answer）
      const questions = [];
      let optStartIdx = i;
      if (parsed.no === 2 && i >= 2) {
        let probe = i - 1;
        let preAns = null;
        if (probe >= 0 && (blocks[probe].kind === "inline_answer" || blocks[probe].kind === "answer")) {
          preAns = parseInlineAns(getPText(blocks[probe]));
          probe -= 1;
        }
        const cdOpts = probe >= 0 ? parseTwoOptsLine(getPText(blocks[probe])) : null;
        const abOpts = probe - 1 >= 0 ? parseTwoOptsLine(getPText(blocks[probe - 1])) : null;
        if (abOpts && cdOpts && abOpts.some((o) => o.k === "A") && cdOpts.some((o) => o.k === "C")) {
          questions.push({
            no: 1,
            options: [...abOpts, ...cdOpts],
            answer: preAns ? preAns.answer : "",
            explain: preAns ? preAns.explain : "",
          });
          optStartIdx = probe - 1;
        }
      }

      // 向下连续收集全部完形选项题与紧随的前置答案
      let cur = i;
      while (cur < blocks.length) {
        const cb = blocks[cur];
        if (cb.type !== "p") break;
        const ct = getPText(cb);
        const ck = cb.kind || "body";
        const po = parseFourOptsLine(ct);
        if (po) {
          questions.push({ no: po.no, options: po.options, answer: "", explain: "" });
          cur += 1;
          continue;
        }
        // 处理双行选项题（如 10. A. xxx B. yyy 后跟 C. zzz D. www）
        const mHalf = ct.match(/^(\d{1,3})\s*[.．、)]\s*(A\s*[.．、].+)$/);
        if (mHalf && cur + 1 < blocks.length) {
          const ab = parseTwoOptsLine(mHalf[2]);
          const cd = parseTwoOptsLine(getPText(blocks[cur + 1]));
          if (ab && cd && ab.some((o) => o.k === "A") && cd.some((o) => o.k === "C")) {
            questions.push({ no: Number(mHalf[1]), options: [...ab, ...cd], answer: "", explain: "" });
            cur += 2;
            continue;
          }
        }
        // 仅当真正匹配单题内联答案（【答案 · 完形 N】或【解析】A ...）时在此吸收；整篇汇总【答案】块留给下方整篇答案解析器处理
        if ((ck === "inline_answer" || ck === "answer" || ck === "answer_detail") && questions.length) {
          const pa = parseInlineAns(ct);
          if (pa) {
            const lastQ = questions[questions.length - 1];
            if (!lastQ.answer) {
              lastQ.answer = pa.answer;
              lastQ.explain = pa.explain;
            }
            cur += 1;
            continue;
          }
          break;
        }
        break;
      }

      if (questions.length < 8) {
        i = cur;
        continue;
      }

      // 吸收紧随选项块之后的整篇完形答案与逐题解析区（兼容中学解析版格式：【答案】+ 汇总答案行 + 【导语】+ 1．句意…/词义辨析…）
      let gistText = "";
      const qMap = new Map(questions.map((q) => [q.no, q]));
      let inPostAns = false;
      let curExpQ = null;
      while (cur < blocks.length) {
        const cb = blocks[cur];
        if (cb.type !== "p") break;
        const ck = cb.kind || "body";
        const ct = getPText(cb);
        if (!ct) { cur += 1; continue; }
        // 遇到下一篇题号（02 / 03 / Passage）、大标题、或新完形短文（含空位英文长段）立即停止
        if (ck === "heading" || ck === "section" || ck === "direction") break;
        if (/^(?:0?\d{1,2}|Passage\s*\d+)$/i.test(ct)) break;
        if (parseFourOptsLine(ct)) break;
        if (extractBlanks(ct).length >= 1 && /[A-Za-z]{20,}/.test(ct)) break;

        if (/^【?(?:答案|参考答案|答案与解析|参考答案与解析)】?/.test(ct)) {
          inPostAns = true;
          curExpQ = null;
          // 若同一行就带了答案映射（如 "【答案】1．A 2．B ..."），同步解析
          for (const km of ct.matchAll(/(\d{1,3})\s*[.．、\)]\s*([A-D])(?![A-Za-z])/g)) {
            const qObj = qMap.get(Number(km[1]));
            if (qObj && !qObj.answer) qObj.answer = km[2];
          }
          cur += 1;
          continue;
        }
        if (/^【(?:导语|文章大意|分析|主旨大意|语篇导读)】/.test(ct)) {
          inPostAns = true;
          curExpQ = null;
          const gClean = ct.replace(/^【[^】]+】\s*/, "").trim();
          if (gClean) gistText = gistText ? `${gistText} ${gClean}` : gClean;
          cur += 1;
          continue;
        }
        if (!inPostAns) {
          // 未检测到整篇答案标题时不误吞普通后续正文
          break;
        }
        // 汇总答案行（如 "1．A  2．B  3．C  4．D  5．C  6．D  7．C  8．A  9．B  10．B"）
        const keyPairs = [...ct.matchAll(/(\d{1,3})\s*[.．、\)]\s*([A-D])(?![A-Za-z])/g)];
        if (keyPairs.length >= 3 && !/[\u4e00-\u9fff]{6,}/.test(ct)) {
          for (const km of keyPairs) {
            const qObj = qMap.get(Number(km[1]));
            if (qObj && !qObj.answer) qObj.answer = km[2];
          }
          curExpQ = null;
          cur += 1;
          continue;
        }
        // 逐题解析首行（如 "1．句意：……" 或 "11. 本题考查……"）
        const mExp = ct.match(/^(\d{1,3})\s*[.．、\)]\s*(.+)$/);
        if (mExp && qMap.has(Number(mExp[1]))) {
          curExpQ = qMap.get(Number(mExp[1]));
          const bodyTxt = mExp[2].trim();
          if (bodyTxt) {
            curExpQ.explain = curExpQ.explain ? `${curExpQ.explain} ${bodyTxt}` : bodyTxt;
          }
          if (!curExpQ.answer) {
            const mPick = bodyTxt.match(/(?:故选|选|答案(?:为|是)?)\s*([A-D])(?![A-Za-z])/);
            if (mPick) curExpQ.answer = mPick[1];
          }
          cur += 1;
          continue;
        }
        // 紧随该题解析的续行（如 "[21] money钱；space空间……故选A。"）
        if (curExpQ && (ck === "answer_detail" || ck === "answer" || ck === "inline_answer" || /[\u4e00-\u9fff]{4,}/.test(ct))) {
          curExpQ.explain = curExpQ.explain ? `${curExpQ.explain} ${ct}` : ct;
          if (!curExpQ.answer) {
            const mPick = ct.match(/(?:故选|选|答案(?:为|是)?)\s*([A-D])(?![A-Za-z])/);
            if (mPick) curExpQ.answer = mPick[1];
          }
          cur += 1;
          continue;
        }
        if (ck === "answer_detail" || ck === "answer" || ck === "inline_answer") {
          cur += 1;
          continue;
        }
        break;
      }

      // 向上回溯收集完形短文英文段落与对应的 translation 块
      const paraPairs = [];
      let pCursor = optStartIdx - 1;
      let pendingZh = "";
      let firstParaIdx = optStartIdx;
      let sawBlankPara = false;
      while (pCursor >= 0) {
        const pb = blocks[pCursor];
        if (pb.type !== "p") break;
        const pk = pb.kind || "body";
        const pt = getPText(pb);
        if (pk === "translation") {
          pendingZh = pt;
          pCursor -= 1;
          continue;
        }
        if (pk === "section" || pk === "direction" || pk === "inline_answer" || pk === "answer" || pk === "answer_detail" || pk === "item") {
          break;
        }
        if (pk === "heading") {
          // 只有遇到紧贴在短文上方的短标题时停止（留给正文渲染）
          break;
        }
        const blksInP = extractBlanks(pt);
        if (blksInP.length || (sawBlankPara && /[A-Za-z]{4,}/.test(pt) && pt.length >= 60)) {
          sawBlankPara = sawBlankPara || blksInP.length > 0;
          paraPairs.unshift({ en: pt, zh: pendingZh, blanks: blksInP });
          pendingZh = "";
          firstParaIdx = pCursor;
          pCursor -= 1;
          continue;
        }
        break;
      }

      const allBlanks = paraPairs.flatMap((p) => p.blanks);
      if (paraPairs.length >= 1 && allBlanks.length >= 5) {
        // 自动识别原卷题号偏移（如周测 11.23 正文空位 21..35、选项号 31..45）
        const minBlank = Math.min(...allBlanks);
        const minOpt = Math.min(...questions.map((q) => q.no));
        const maxBlank = Math.max(...allBlanks);
        const maxOpt = Math.max(...questions.map((q) => q.no));
        const offset = (minOpt - minBlank !== 0 && (maxOpt - minOpt) === (maxBlank - minBlank)) ? (minOpt - minBlank) : 0;

        const normQs = questions.map((q) => ({
          ...q,
          blankNo: q.no - offset,
          origNo: q.no,
        }));
        const hasZh = paraPairs.some((p) => p.zh && p.zh.trim());
        map.set(firstParaIdx, {
          endIdx: cur - 1,
          paragraphs: paraPairs,
          questions: normQs,
          offset,
          hasZh,
          gist: gistText,
        });
      }
      i = cur;
    }
    return map;
  }

  function renderDocClozeTriTable(sec) {
    const { paragraphs, questions, offset, hasZh, gist } = sec;
    // 按 blankNo 归段，使用与精编书一致的 6 色配对和三栏样式
    const proxyQs = questions.map((q) => ({ ...q, no: q.blankNo }));
    const buckets = assignClozeQuestionsToParagraphs(paragraphs, proxyQs);
    const renderCard = (q) => {
      const c = clozeColorIdx(q.blankNo);
      const badgeLabel = offset ? `${q.origNo}<span class="doc-cloze-qno-sub">(${q.blankNo})</span>` : `${q.origNo}`;
      const optsHtml = (q.options || []).length
        ? `<div class="sb-cloze-opts">
            ${q.options.map((o) => `
              <span class="sb-cloze-opt ${q.answer === o.k ? "sb-correct-opt" : ""}"><strong>${esc(o.k)}.</strong> ${esc(o.t)}</span>
            `).join("")}
          </div>`
        : "";
      return `
        <div class="sb-cloze-q cb-card-c${c}">
          <div class="sb-cloze-qhead">
            <span class="cloze-qbadge cb-c${c} tabular">${badgeLabel}</span>
            ${optsHtml}
            ${(q.answer || q.explain) ? `<button class="sb-peek-btn" type="button" data-action="doc-cloze-peek" title="单击偷看/收起第 ${q.origNo} 题答案">解</button>` : ""}
          </div>
          ${(q.answer || q.explain) ? `
            <div class="sb-ans-inline sb-ans-compact">
              <div class="sb-ans-real">
                <span class="sb-ans-badge">${esc(q.answer || "")}</span>
                <span class="sb-ans-exp">${esc(q.explain || "")}</span>
              </div>
            </div>
          ` : ""}
        </div>
      `;
    };

    return `
      <div class="doc-cloze-wrap">
        ${gist ? `<div class="doc-cloze-gist"><strong>【导语】</strong>${esc(gist)}</div>` : ""}
        <div class="sb-bi-table sb-cloze-table is-middle">
          <div class="${hasZh ? "sb-tri-head" : "sb-bi-head"}">
            <div>原文段落（单击单词即译）</div>
            <div>本段空位选项与前置答案${offset ? "（括号为文中空号）" : ""}</div>
            ${hasZh ? '<div class="sb-col-zh-head">对应中文翻译</div>' : ""}
          </div>
          ${paragraphs.map((para, idx) => `
            <div class="${hasZh ? "sb-tri-row" : "sb-bi-row"}">
              <div class="sb-bi-en" data-annotatable="1">
                <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${highlightClozeBlanks(para.en, buckets[idx], false)}</p>
              </div>
              <div class="sb-tri-opts">
                ${buckets[idx].length ? buckets[idx].map(renderCard).join("") : '<span class="sb-no-blank">本段无空位</span>'}
              </div>
              ${hasZh ? `<div class="sb-bi-zh" data-annotatable="1"><p class="sb-p">${highlightClozeBlanks(para.zh, buckets[idx], true)}</p></div>` : ""}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderDocBlocksHtml(blocks, fallbackLines, hasAnswers, hasTranslations = false) {
    if (!Array.isArray(blocks) || !blocks.length) {
      const txt = (fallbackLines || []).join("\n").trim();
      return txt ? `<div class="doc-p doc-kind-body">${esc(txt)}</div>` : '<div class="doc-empty">（未能提取出可读文本）</div>';
    }
    const out = [];
    const { tocItems, tblAnchorMap } = extractDocTocItems(blocks);
    const clozeMap = detectDocClozeSections(blocks);
    const showZhToggle = Boolean(hasTranslations || [...clozeMap.values()].some((s) => s.hasZh));

    if (hasAnswers || showZhToggle || tocItems.length >= 2) {
      const tocChipsHtml = tocItems.slice(0, 50).map((tc) => `<button class="vg-chip ${tc.isUnit ? "is-unit-chip" : ""}" type="button" data-action="sb-jump" data-target="${tc.id}">${esc(tc.label)}</button>`).join("");
      const unitMode = tocItems.some((tc) => tc.isUnit);
      const tocBlockHtml = tocItems.length >= 2
        ? (tocItems.length > 6
            ? `<details class="doc-toc-details"><summary class="vg-chip doc-toc-toggle">${unitMode ? `单元目录（${Math.min(tocItems.length, 50)}）` : `章节目录（${Math.min(tocItems.length, 50)}）`} ▾</summary><div class="doc-toc-bar" role="navigation" aria-label="文档章节目录">${tocChipsHtml}</div></details>`
            : `<button class="vg-chip doc-toc-mini-btn" type="button" data-action="doc-toc-toggle" aria-expanded="true">目录（${tocItems.length}） ▾</button><div class="doc-toc-bar" role="navigation" aria-label="文档章节目录">${tocChipsHtml}</div>`)
        : "";
      out.push(`
        <div class="sb-toolbar doc-ans-toolbar">
          ${hasAnswers ? `
            <div class="sb-mode-group" role="group" aria-label="试卷答案模式">
              <button class="btn btn-sm btn-primary" data-action="doc-ans-mode" data-mode="hide" type="button">答案不可见（自测遮挡）</button>
              <button class="btn btn-sm btn-secondary" data-action="doc-ans-mode" data-mode="show" type="button">答案可见（对照解析）</button>
            </div>
          ` : ""}
          ${showZhToggle ? `
            <div class="sb-mode-group sb-zh-group" role="group" aria-label="中文翻译显示开关">
              <button class="btn btn-sm btn-primary" data-action="doc-zh-mode" data-mode="show" type="button">中文翻译：显示</button>
              <button class="btn btn-sm btn-secondary" data-action="doc-zh-mode" data-mode="hide" type="button">隐藏译文</button>
            </div>
          ` : ""}
          ${hasAnswers ? `<span style="font-size:12px;color:var(--muted-foreground)">答案已前置；遮挡模式下点击单题/单格展开，展开后可划词与点词即译</span>` : (tocItems.length >= 2 ? `<span style="font-size:12px;color:var(--muted-foreground)">章节快速定位（共 ${tocItems.length} 处）</span>` : "")}
          ${tocBlockHtml}
        </div>
      `);
    }

    const tocSet = new Set(tocItems.filter((x) => x.idx >= 0).map((x) => x.idx));
    let inAnswerGroup = false;
    const flushAnswer = () => {
      if (inAnswerGroup) {
        out.push("</div></div>");
        inAnswerGroup = false;
      }
    };

    const renderCellAnswerInner = (ansVal) => {
      const lines = String(ansVal || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
      const ansHtml = lines.length > 1
        ? `<span class="doc-cell-ans-multi">${lines.map((ln, li) => `<span class="doc-cell-ans-line"><em class="doc-ans-alt-no">${li + 1}.</em> ${esc(ln)}</span>`).join("")}</span>`
        : `<span>${esc(lines[0] || String(ansVal || ""))}</span>`;
      return (
        `<div class="doc-cell-ans">` +
        `<span class="doc-cell-mask" data-action="doc-reveal-cell" title="单击展开本条对照答案">点击看对照</span>` +
        `<span class="doc-cell-real">${ansHtml}<button class="doc-cell-hide" data-action="doc-hide-cell" type="button" title="重新遮挡">收起</button></span>` +
        `</div>`
      );
    };

    let skipUntil = -1;
    blocks.forEach((b, idx) => {
      if (idx <= skipUntil) return;
      if (clozeMap.has(idx)) {
        flushAnswer();
        const sec = clozeMap.get(idx);
        out.push(renderDocClozeTriTable(sec));
        skipUntil = sec.endIdx;
        return;
      }
      if (b.type === "table") {
        flushAnswer();
        const rows = Array.isArray(b.rows) ? b.rows : [];
        const richRows = Array.isArray(b.rich_rows) && b.rich_rows.length ? b.rich_rows : null;
        if (!rows.length && !richRows) return;
        const cellAnswers = (b.cell_answers && typeof b.cell_answers === "object") ? b.cell_answers : null;
        const colWidths = Array.isArray(b.col_widths) && b.col_widths.length ? b.col_widths : null;

        if (richRows) {
          const maxCols = colWidths
            ? colWidths.length
            : Math.max(1, ...richRows.map((r) => r.reduce((s, c) => s + (c.skip ? 0 : (c.colspan || 1)), 0)));
          const numericCol0Count = richRows.filter((r) => r.length > 1 && !r[0].skip && /^\d{1,3}[.．]?$/.test(String(r[0].t || "").trim())).length;
          const hasIndexCol = maxCols >= 3 && numericCol0Count >= 3;
          // 5 列及以上或无序号列的 4 列宽表，在手机竖屏自动转为竖向卡片流，彻底避免右侧截断与横向晃动
          const isMobileCardTbl = maxCols >= 5 || (maxCols === 4 && !hasIndexCol);

          let colgroupHtml = "";
          if (colWidths && colWidths.length === maxCols) {
            colgroupHtml = `<colgroup>${colWidths.map((w, ci) => {
              if (hasIndexCol && ci === 0) return '<col style="width:38px" />';
              return `<col style="width:${w}%" />`;
            }).join("")}</colgroup>`;
          } else if (hasIndexCol) {
            const restW = Math.floor(94 / Math.max(1, maxCols - 1));
            colgroupHtml = `<colgroup><col style="width:38px" />${Array.from({ length: maxCols - 1 }, () => `<col style="width:${restW}%" />`).join("")}</colgroup>`;
          }

          // 提前提取表头列名，供手机竖屏卡片模式标注每条字段名称
          const colLabels = [];
          const isHeadCandidate = (rCells, rIdx) => {
            const vis = rCells.filter((c) => !c.skip);
            if (!vis.length) return false;
            if (vis.every((c) => c.is_header)) return true;
            if (rIdx <= 1 && vis.length >= 3 && vis.every((c) => (c.shade || c.bold) && String(c.t || "").trim().length <= 16)) {
              return true;
            }
            return false;
          };
          for (let ri = 0; ri < Math.min(3, richRows.length); ri += 1) {
            if (isHeadCandidate(richRows[ri], ri)) {
              let gc = 0;
              richRows[ri].forEach((c) => {
                if (c.skip) return;
                const cs = c.colspan || 1;
                const txt = String(c.t || "").replace(/\s+/g, " ").trim().slice(0, 14);
                for (let k = 0; k < cs; k += 1) colLabels[gc + k] = txt;
                gc += cs;
              });
              break;
            }
          }

          const bodyRowsHtml = richRows.map((rCells, rIdx) => {
            const visibleCells = rCells.filter((c) => !c.skip);
            const anchorId = tblAnchorMap.get(`${idx}:${rIdx}`);
            const idAttr = anchorId ? ` id="${anchorId}"` : "";

            if (visibleCells.length === 1 && ((visibleCells[0].colspan || 1) >= 2 || maxCols >= 2) && visibleCells[0].tier) {
              const c = visibleCells[0];
              const tierCls = c.tier === "unit_title" ? "doc-tbl-unit-title" : (c.tier === "title" ? "doc-tbl-title" : "doc-tbl-sub");
              const cs = Math.max(c.colspan || 1, maxCols);
              const inner = Array.isArray(c.lines) && c.lines.length
                ? c.lines.map((ln) => `<div class="doc-cell-line">${renderDocRunsHtml(ln)}</div>`).join("")
                : esc(c.t || "");
              return `<tr class="doc-tbl-banner ${tierCls}"${idAttr}><td colspan="${cs}">${inner}</td></tr>`;
            }

            const isHeadRow = isHeadCandidate(rCells, rIdx);
            let gridCol = 0;
            const tds = rCells.map((c, cIdx) => {
              if (c.skip) return "";
              const cs = c.colspan || 1;
              const rs = c.rowspan || 1;
              const ansVal = cellAnswers ? (cellAnswers[`${rIdx},${cIdx}`] || cellAnswers[`${rIdx},${gridCol}`]) : "";
              const rawText = String(c.t || "");
              const colStart = gridCol;
              const isIdxCell = hasIndexCol && colStart === 0 && !isHeadRow && /^\d{1,3}[.．]?$/.test(rawText.trim());
              const isIdxHead = hasIndexCol && colStart === 0 && isHeadRow;
              gridCol += cs;

              const hasLineText = Array.isArray(c.lines) && c.lines.some((ln) => Array.isArray(ln) && ln.some((rn) => String(rn.t || "").trim()));
              const isEmptyCell = !isHeadRow && !ansVal && !rawText.trim() && !hasLineText;
              const colLbl = (!isHeadRow && colLabels[colStart]) ? colLabels[colStart] : "";

              const clsList = [];
              if (isIdxCell || isIdxHead) clsList.push("col-idx", "tabular");
              if (ansVal) clsList.push("doc-cell-has-ans");
              if (isEmptyCell) clsList.push("doc-cell-empty");
              if (!isHeadRow && colStart === 0 && !isEmptyCell && isMobileCardTbl) clsList.push("doc-card-lead");
              if (c.shade && !isHeadRow) clsList.push("doc-tbl-shaded");
              if (c.bold && !isHeadRow) clsList.push("doc-tbl-bold");
              if (c.align === "center") clsList.push("doc-align-center");
              else if (c.align === "right") clsList.push("doc-align-right");

              const attrs = [
                clsList.length ? `class="${clsList.join(" ")}"` : "",
                colLbl ? `data-col-label="${esc(colLbl)}"` : "",
                cs > 1 ? `colspan="${cs}"` : "",
                rs > 1 ? `rowspan="${rs}"` : "",
              ].filter(Boolean).join(" ");

              const tag = isHeadRow ? "th" : "td";
              let contentHtml = "";
              if (ansVal) {
                contentHtml = renderCellAnswerInner(ansVal);
              } else if (Array.isArray(c.lines) && c.lines.length) {
                contentHtml = c.lines.map((ln) => `<div class="doc-cell-line">${renderDocRunsHtml(ln)}</div>`).join("");
              } else {
                contentHtml = esc(rawText);
              }
              return `<${tag}${attrs ? ` ${attrs}` : ""}>${contentHtml}</${tag}>`;
            }).join("");

            return `<tr${isHeadRow ? ' class="doc-tbl-head-row"' : ""}${idAttr}>${tds}</tr>`;
          }).join("");

          out.push(`
            <div class="doc-table-wrap">
              <table class="doc-table is-rich ${cellAnswers ? "has-cell-ans" : ""} ${isMobileCardTbl ? "is-mobile-card-tbl" : ""}" data-cols="${maxCols}">
                ${colgroupHtml}
                <tbody>${bodyRowsHtml}</tbody>
              </table>
            </div>
          `);
          return;
        }

        const maxCols = Math.max(1, ...rows.map((r) => (Array.isArray(r) ? r.length : 1)));
        const numericCol0Count = rows.filter((r) => Array.isArray(r) && r.length > 1 && /^\d{1,4}[.．]?$/.test(String(r[0] || "").trim())).length;
        const hasIndexCol = maxCols >= 3 && numericCol0Count >= 2;
        const isMobileCardTbl = maxCols >= 5 || (maxCols === 4 && !hasIndexCol);
        const plainColLabels = Array.isArray(rows[0])
          ? rows[0].map((c) => String(c ?? "").replace(/\s+/g, " ").trim().slice(0, 14))
          : [];

        let plainColgroupHtml = "";
        if (colWidths && colWidths.length === maxCols) {
          plainColgroupHtml = `<colgroup>${colWidths.map((w, ci) => {
            if (hasIndexCol && ci === 0) return '<col style="width:44px" />';
            return `<col style="width:${w}%" />`;
          }).join("")}</colgroup>`;
        } else if (hasIndexCol) {
          const restW = Math.floor(94 / Math.max(1, maxCols - 1));
          plainColgroupHtml = `<colgroup><col style="width:44px" />${Array.from({ length: maxCols - 1 }, () => `<col style="width:${restW}%" />`).join("")}</colgroup>`;
        }

        const renderTableRow = (r, rIdx, isHead) => {
          const cells = Array.isArray(r) ? r : [r];
          if (cells.length === 1 && maxCols > 1) {
            const tag = isHead ? "th" : "td";
            return `<tr class="doc-tbl-banner"><${tag} colspan="${maxCols}">${esc(cells[0])}</${tag}></tr>`;
          }
          const tag = isHead ? "th" : "td";
          const colsHtml = [];
          for (let cIdx = 0; cIdx < maxCols; cIdx += 1) {
            const rawCell = cIdx < cells.length ? String(cells[cIdx] ?? "") : "";
            const ansVal = cellAnswers ? cellAnswers[`${rIdx},${cIdx}`] : "";
            const isIdxCell = hasIndexCol && cIdx === 0 && (isHead || /^\d{1,4}[.．]?$/.test(rawCell.trim()));
            const isEmptyCell = !isHead && !ansVal && !rawCell.trim();
            const clsList = [];
            if (isIdxCell) clsList.push("col-idx", "tabular");
            if (!isHead && hasIndexCol && cIdx === 1 && rawCell.trim()) clsList.push("doc-tbl-bold");
            if (ansVal) clsList.push("doc-cell-has-ans");
            if (isEmptyCell) clsList.push("doc-cell-empty");
            if (!isHead && cIdx === 0 && !isEmptyCell && isMobileCardTbl) clsList.push("doc-card-lead");
            const lbl = (!isHead && plainColLabels[cIdx]) ? plainColLabels[cIdx] : "";
            const attrs = [
              clsList.length ? `class="${clsList.join(" ")}"` : "",
              lbl ? `data-col-label="${esc(lbl)}"` : "",
            ].filter(Boolean).join(" ");
            if (ansVal) {
              colsHtml.push(`<${tag}${attrs ? ` ${attrs}` : ""}>${renderCellAnswerInner(ansVal)}</${tag}>`);
            } else {
              colsHtml.push(`<${tag}${attrs ? ` ${attrs}` : ""}>${esc(rawCell)}</${tag}>`);
            }
          }
          return `<tr${isHead ? ' class="doc-tbl-head-row"' : ""}>${colsHtml.join("")}</tr>`;
        };

        const headHtml = renderTableRow(rows[0], 0, true);
        const bodyHtml = rows.slice(1).map((r, offset) => renderTableRow(r, offset + 1, false)).join("");
        out.push(`
          <div class="doc-table-wrap">
            <table class="doc-table ${cellAnswers ? "has-cell-ans" : ""} ${isMobileCardTbl ? "is-mobile-card-tbl" : ""}" data-cols="${maxCols}">
              ${plainColgroupHtml}
              <thead>${headHtml}</thead>
              ${bodyHtml ? `<tbody>${bodyHtml}</tbody>` : ""}
            </table>
          </div>
        `);
        return;
      }

      const kind = b.kind || "body";
      if (kind === "translation") {
        flushAnswer();
        const trTxt = (b.runs || []).map((r) => String(r.t || "")).join("").trim();
        if (!trTxt) return;
        const lbl = b.label || "本段中文译文";
        out.push(`
          <div class="doc-trans-box">
            <span class="doc-trans-badge">${esc(lbl)}</span>
            <span class="doc-trans-txt">${esc(trTxt)}</span>
          </div>
        `);
        return;
      }

      const isAns = kind === "answer" || kind === "answer_detail" || kind === "inline_answer";
      if (isAns && !inAnswerGroup) {
        out.push(
          '<div class="doc-answer-box">' +
          '<span class="doc-ans-mask" data-action="doc-reveal-one" title="单击展开本题答案与解析">答案已遮挡 · 点击查看本题答案与解析</span>' +
          '<div class="doc-ans-real">' +
          '<button class="doc-hide-btn" data-action="doc-hide-one" type="button" title="重新遮挡本题答案">收起</button>'
        );
        inAnswerGroup = true;
      } else if (!isAns && inAnswerGroup) {
        flushAnswer();
      }

      if (isAns) {
        out.push(renderTriColorAnswerHtml(b.runs));
        return;
      }

      const nextBlock = blocks[idx + 1];
      if (nextBlock && nextBlock.type === "p" && nextBlock.kind === "translation" && !isAns) {
        const zhTxt = (nextBlock.runs || []).map((r) => String(r.t || "")).join("").trim();
        if (zhTxt) {
          flushAnswer();
          skipUntil = idx + 1;
          const idAttrBi = tocSet.has(idx) ? ` id="doc-sec-${idx}"` : "";
          out.push(`
            <div class="doc-bi-row"${idAttrBi}>
              <div class="doc-bi-en">${renderDocRunsHtml(b.runs)}</div>
              <div class="doc-bi-zh">${esc(zhTxt)}</div>
            </div>
          `);
          return;
        }
      }

      const idAttr = tocSet.has(idx) ? ` id="doc-sec-${idx}"` : "";
      if (kind === "item" || kind === "body") {
        const optGridHtml = tryRenderOptionGridHtml(b.runs);
        if (optGridHtml) {
          out.push(`<div class="doc-p doc-kind-item doc-has-opts"${idAttr}>${optGridHtml}</div>`);
          return;
        }
      }
      const extraCls = [
        b.align === "center" ? "doc-align-center" : "",
        b.size_tier === "lg" ? "doc-size-lg" : "",
      ].filter(Boolean).join(" ");
      out.push(`<div class="doc-p doc-kind-${esc(kind)}${extraCls ? ` ${extraCls}` : ""}"${idAttr}>${renderDocRunsHtml(b.runs)}</div>`);
    });
    flushAnswer();
    return out.join("");
  }

  // ── 结构化双语+前置答案书籍预览（支持多单元切换 + 左英右中 + 中文翻译开关 + 答案不可见/可见 + 完形选项布局切换） ──
  let activeStructuredBook = null;
  let activeStructuredUnitIdx = 0;
  let activeStructuredShowAns = false;
  let activeStructuredShowZh = true;
  let activeClozeLayout = "middle"; // middle: 左英｜中选｜右译 | below: 原文与中文下方紧跟本段选项

  /**
   * 按段落中出现的空位编号（如 [1]、___1___、_7 或独立数字 1..15）把完形填空题目分配到对应段落，
   * 保证每段右侧/下方只显示该段真正包含的空位选项；未能精确定位的题兜底归入末段。
   */
  function assignClozeQuestionsToParagraphs(paragraphs, questions) {
    const pCount = paragraphs.length;
    const buckets = Array.from({ length: pCount }, () => []);
    if (!pCount || !questions.length) return buckets;
    const qMap = new Map(questions.map((q) => [Number(q.no), q]));
    const assigned = new Set();

    // 按题号顺序扫描各段，严格递增推进指针，避免年份/普通数字误命中
    let curP = 0;
    const sortedNos = Array.from(qMap.keys()).sort((a, b) => a - b);
    sortedNos.forEach((no) => {
      const reExact = new RegExp(`(?:\\[\\s*${no}\\s*\\]|_{1,}\\s*${no}(?![0-9])\\s*_*|\\(\\s*${no}\\s*\\)|(?:^|[\\s“"(])${no}(?=[\\s.,;:!?’”)]|$))`);
      let hitP = -1;
      for (let pi = curP; pi < pCount; pi += 1) {
        if (reExact.test(paragraphs[pi].en || "")) {
          hitP = pi;
          break;
        }
      }
      if (hitP >= 0) {
        buckets[hitP].push(qMap.get(no));
        assigned.add(no);
        curP = hitP;
      }
    });

    // 未匹配到显式编号的题按比例兜底放入对应段，防止丢题
    const remain = sortedNos.filter((no) => !assigned.has(no));
    remain.forEach((no) => {
      const ratioIdx = Math.min(pCount - 1, Math.floor(((no - 1) / Math.max(1, sortedNos.length)) * pCount));
      buckets[ratioIdx].push(qMap.get(no));
    });
    buckets.forEach((arr) => arr.sort((a, b) => Number(a.no) - Number(b.no)));
    return buckets;
  }

  function clozeColorIdx(no) {
    return (Math.max(1, Number(no) || 1) - 1) % 6;
  }

  /**
   * 将完形填空原文或译文段落中的空位标记（[1] / ___1___ / _7 / 独立题号）渲染为带色胶囊，
   * 颜色编号与右侧/下方对应题号选项卡片一致，方便视觉快速配对。
   */
  function highlightClozeBlanks(rawText, bucket, isZh = false) {
    // 清理译文或原稿中偶发的零宽空格（如 [3\u200b\u200b5]），避免空位题号断裂漏高亮
    let html = esc(String(rawText || "").replace(/[\u200b-\u200d\ufeff]/g, ""));
    if (!html || !Array.isArray(bucket) || !bucket.length) return html;
    // 按题号降序替换并加数字右边界，彻底防止 ___1___ 吞噬 ___10___~___15___
    const ordered = [...bucket].sort((a, b) => Number(b.no) - Number(a.no));
    ordered.forEach((q) => {
      const no = Number(q.no);
      if (!no) return;
      const c = clozeColorIdx(no);
      const pill = isZh
        ? `<span class="cloze-blank cb-c${c}">[${no}]</span>`
        : `<span class="cloze-blank cb-c${c}">__${no}__</span>`;
      const reBracket = new RegExp(`\\[\\s*${no}\\s*\\]|_{1,}\\s*${no}(?![0-9])\\s*_*|\\(\\s*${no}\\s*\\)(?:\\s*_{2,})?`, "g");
      if (reBracket.test(html)) {
        html = html.replace(reBracket, pill);
      } else if (!isZh) {
        const reBare = new RegExp(`(^|[\\s“"(])(${no})(?=[\\s.,;:!?’”)]|$)`);
        html = html.replace(reBare, `$1${pill}`);
      }
    });
    return html;
  }

  function renderClozeMiniCard(q) {
    const c = clozeColorIdx(q.no);
    const optsHtml = (q.options || []).length
      ? `<div class="sb-cloze-opts">
          ${q.options.map((o) => `
            <span class="sb-cloze-opt ${q.answer === o.k ? "sb-correct-opt" : ""}"><strong>${esc(o.k)}.</strong> ${esc(o.t)}</span>
          `).join("")}
        </div>`
      : "";
    return `
      <div class="sb-cloze-q cb-card-c${c}">
        <div class="sb-cloze-qhead">
          <span class="cloze-qbadge cb-c${c} tabular">${q.no}</span>
          ${optsHtml}
          <button class="sb-peek-btn" type="button" data-action="sb-reveal-one" title="单击偷看/收起第 ${q.no} 空答案">解</button>
        </div>
        <div class="sb-ans-inline sb-ans-compact">
          <div class="sb-ans-real">
            <span class="sb-ans-badge">${esc(q.answer || "")}</span>
            <span class="sb-ans-exp">${esc(q.explain || "")}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderStructuredBookHtml(sb, showAnswers, unitIdx = 0) {
    activeStructuredBook = sb;
    const units = Array.isArray(sb.units) ? sb.units : [];
    const safeIdx = Math.max(0, Math.min(units.length - 1, unitIdx));
    activeStructuredUnitIdx = safeIdx;
    activeStructuredShowAns = Boolean(showAnswers);
    const curUnit = units[safeIdx];
    const clsMode = activeStructuredShowAns ? "sb-show-ans" : "sb-hide-ans";
    const regularUnitCount = units.filter((u) => !u.is_summary).length;
    const summaryUnit = units.find((u) => u.is_summary);

    const unitBarHtml = units.length > 1 ? `
      <div class="sb-unit-header-row">
        <span class="sb-unit-counter">全书目录（共 ${regularUnitCount} 单元${summaryUnit ? ` + ${(summaryUnit.passages || []).length} 篇概要写作` : ""}）· 当前：<strong>${esc(curUnit ? curUnit.title : "")}</strong></span>
      </div>
      <div class="sb-unit-bar" role="tablist" aria-label="单元目录">
        ${units.map((u, idx) => {
          const isSum = Boolean(u.is_summary || u.id === "summary");
          const shortLabel = isSum
            ? `概要写作 (${(u.passages || []).length}篇)`
            : `Unit ${String(u.id || "").replace(/^u/i, "") || (idx + 1)}`;
          return `
            <button class="vg-chip ${isSum ? "is-summary-chip" : ""} ${idx === safeIdx ? "active" : ""}" type="button" data-action="sb-unit" data-idx="${idx}" title="${esc(u.title || shortLabel)}">
              ${esc(shortLabel)}
            </button>
          `;
        }).join("")}
      </div>
    ` : "";

    const navHtml = curUnit ? (curUnit.passages || []).map((p) => `
      <button class="vg-chip" type="button" data-action="sb-jump" data-target="sb-p-${esc(curUnit.id)}-${esc(p.code)}">
        ${curUnit.is_summary ? `${esc(p.code)} · ${esc((p.title || "").slice(0, 14))}` : `${esc(p.code)} 篇 · ${esc(p.type)}`}
      </button>
    `).join("") : "";

    const unitsHtml = curUnit ? (() => {
      const u = curUnit;
      const passagesHtml = (u.passages || []).map((p) => {
        const isSummaryPassage = Boolean(u.is_summary || p.sample_summary !== undefined);
        const isCloze = !isSummaryPassage && (p.code === "D" || (p.type || "").includes("完形"));
        const paras = p.paragraphs || [];
        const qs = p.questions || [];

        const wbHtml = (p.word_bank || []).length ? `
          <div class="sb-wb">
            <span class="sb-wb-label">Word Bank</span>
            <div class="sb-wb-list">
              ${p.word_bank.map((w) => `
                <span class="sb-wb-chip"><strong>${esc(w.w)}</strong> <span class="sb-wb-ipa">${esc(w.ipa || "")}</span> ${esc(w.m || "")}</span>
              `).join("")}
            </div>
          </div>
        ` : "";

        const boxHtml = (p.sentence_box || []).length ? `
          <div class="sb-sbox">
            <div class="sb-sbox-title">备选句子（六选四）</div>
            ${p.sentence_box.map((opt) => `
              <div class="sb-sbox-item" data-annotatable="1">
                <div><strong>${esc(opt.k)}.</strong> ${esc(opt.t)}</div>
                ${opt.zh ? `<div class="g75-opt-zh sb-zh-only">${esc(opt.zh)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        ` : "";

        // 概要写作（Summary）专练渲染：左英右中逐段对照 + Word Bank + 官方参考范文与译文（支持自测遮挡）
        if (isSummaryPassage) {
          const parasHtml = paras.map((para, idx) => `
            <div class="sb-bi-row">
              <div class="sb-bi-en" data-annotatable="1">
                <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${esc(para.en || "")}</p>
              </div>
              <div class="sb-bi-zh" data-annotatable="1">
                <p class="sb-p">${esc(para.zh || "")}</p>
              </div>
            </div>
          `).join("");
          const wc = p.word_count || (p.sample_summary ? p.sample_summary.split(/\s+/).length : 0);
          return `
            <section class="sb-passage" id="sb-p-${esc(u.id)}-${esc(p.code)}">
              <div class="sb-p-head">
                <div class="sb-p-title">
                  <span class="sb-p-code">${esc(p.code)}</span>
                  <strong>${esc(p.title || p.code)} · ${esc(p.type || "概要写作")}</strong>
                </div>
                <span class="sb-p-gist">${esc(p.gist || "")}</span>
              </div>
              ${p.directions ? `<div class="sb-dir">${esc(p.directions)}</div>` : ""}
              <div class="sb-bi-table">
                <div class="sb-bi-head">
                  <div>原文（英文 · 单击单词即译）</div>
                  <div class="sb-col-zh-head">对应中文翻译</div>
                </div>
                ${parasHtml}
              </div>
              ${wbHtml}
              ${p.sample_summary ? `
                <div class="sb-summary-ans-card">
                  <div class="sb-ans-inline">
                    <span class="sb-ans-mask" data-action="sb-reveal-one" title="点击展开官方 60 词参考范文与译文">参考范文已遮挡 · 点击查看官方参考范文（${wc} 词）与中文译文</span>
                    <div class="sb-ans-real">
                      <div class="sb-ans-real-head">
                        <span class="sb-ans-badge">官方参考范文（${wc} 词）</span>
                        <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
                      </div>
                      <div class="sb-summary-sample-en" data-annotatable="1">${esc(p.sample_summary)}</div>
                      ${p.sample_summary_zh ? `<div class="sb-summary-sample-zh sb-zh-only" data-annotatable="1">${esc(p.sample_summary_zh)}</div>` : ""}
                    </div>
                  </div>
                </div>
              ` : ""}
            </section>
          `;
        }

        // 完形填空统一固定为三栏对照模式（左原文彩色空位｜中本段空位选项与前置答案｜右对应中文翻译，右列随译文开关隐藏）
        if (isCloze && paras.length && qs.length) {
          const buckets = assignClozeQuestionsToParagraphs(paras, qs);
          const rowsHtml = `
            <div class="sb-bi-table sb-cloze-table is-middle">
              <div class="sb-tri-head">
                <div>原文段落（单击单词即译）</div>
                <div>本段空位选项与前置答案</div>
                <div class="sb-col-zh-head">对应中文翻译</div>
              </div>
              ${paras.map((para, idx) => `
                <div class="sb-tri-row">
                  <div class="sb-bi-en" data-annotatable="1">
                    <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${highlightClozeBlanks(para.en || "", buckets[idx], false)}</p>
                  </div>
                  <div class="sb-tri-opts">
                    ${buckets[idx].length ? buckets[idx].map(renderClozeMiniCard).join("") : '<span class="sb-no-blank">本段无空位</span>'}
                  </div>
                  <div class="sb-bi-zh" data-annotatable="1">
                    <p class="sb-p">${highlightClozeBlanks(para.zh || "", buckets[idx], true)}</p>
                  </div>
                </div>
              `).join("")}
            </div>
          `;
          return `
            <section class="sb-passage" id="sb-p-${esc(u.id)}-${esc(p.code)}">
              <div class="sb-p-head">
                <div class="sb-p-title">
                  <span class="sb-p-code">${esc(p.code)}</span>
                  <strong>${esc(u.title)} · ${esc(p.type)}</strong>
                </div>
                <span class="sb-p-gist">${esc(p.gist || "")}</span>
              </div>
              ${p.directions ? `<div class="sb-dir">${esc(p.directions)}</div>` : ""}
              ${rowsHtml}
              ${wbHtml}
            </section>
          `;
        }

        const parasHtml = paras.map((para, idx) => `
          <div class="sb-bi-row">
            <div class="sb-bi-en" data-annotatable="1">
              ${para.heading && para.heading !== para.en ? `<div class="sb-subhead">${esc(para.heading)}</div>` : ""}
              <p class="sb-p"><span class="ex-pno tabular">P${idx + 1}</span>${esc(para.en || "")}</p>
            </div>
            <div class="sb-bi-zh" data-annotatable="1">
              ${para.heading && para.heading !== para.en ? `<div class="sb-subhead-zh">&nbsp;</div>` : ""}
              <p class="sb-p">${esc(para.zh || "")}</p>
            </div>
          </div>
        `).join("");

        const qsHtml = qs.map((q) => {
          const optsHtml = (q.options || []).length
            ? `<div class="ex-rc-opts">
                ${q.options.map((o) => `
                  <div class="ex-opt ${q.answer === o.k ? "sb-correct-opt" : ""}"><strong>${esc(o.k)}.</strong> ${esc(o.t)}</div>
                `).join("")}
              </div>`
            : "";
          return `
            <div class="sb-q-card">
              ${q.stem ? `<div class="sb-q-stem" data-annotatable="1"><span class="ex-qno tabular">${q.no}.</span> ${esc(q.stem)}</div>` : `<div class="sb-q-stem"><span class="ex-qno tabular">第 ${q.no} 空</span></div>`}
              ${optsHtml}
              <div class="sb-ans-inline">
                <span class="sb-ans-mask" data-action="sb-reveal-one" title="遮挡模式下可单击偷看本题答案">答案不可见 · 点击偷看本题答案与解析</span>
                <div class="sb-ans-real">
                  <div class="sb-ans-real-head">
                    <span class="sb-ans-badge">答案：${esc(q.answer || "")}</span>
                    <button class="doc-hide-btn" data-action="sb-hide-one" type="button">收起</button>
                  </div>
                  <div class="sb-ans-exp">${renderExplainLinesHtml(q.explain || "")}</div>
                </div>
              </div>
            </div>
          `;
        }).join("");

        return `
          <section class="sb-passage" id="sb-p-${esc(u.id)}-${esc(p.code)}">
            <div class="sb-p-head">
              <div class="sb-p-title">
                <span class="sb-p-code">${esc(p.code)}</span>
                <strong>${esc(u.title)} · ${esc(p.type)}</strong>
              </div>
              <span class="sb-p-gist">${esc(p.gist || "")}</span>
            </div>
            ${p.directions ? `<div class="sb-dir">${esc(p.directions)}</div>` : ""}
            <div class="sb-bi-table">
              <div class="sb-bi-head">
                <div>原文（英文 · 单击单词即译）</div>
                <div class="sb-col-zh-head">对应中文翻译</div>
              </div>
              ${parasHtml}
            </div>
            ${wbHtml}
            ${boxHtml}
            <div class="sb-q-list">${qsHtml}</div>
          </section>
        `;
      }).join("");
      return `<div class="sb-unit">${passagesHtml}</div>`;
    })() : "";

    const prevUnit = safeIdx > 0 ? units[safeIdx - 1] : null;
    const nextUnit = safeIdx < units.length - 1 ? units[safeIdx + 1] : null;
    const quickUnitHtml = units.length > 1 ? `
      <div class="sb-unit-quick" role="group" aria-label="快速切换单元">
        <button class="btn btn-secondary btn-sm sb-u-step" type="button" data-action="sb-unit" data-idx="${Math.max(0, safeIdx - 1)}" ${safeIdx <= 0 ? "disabled" : ""} title="上一单元">‹</button>
        <select class="select sb-unit-select" id="sbUnitQuickSel" aria-label="选择单元">
          ${units.map((u, idx) => {
            const isSum = Boolean(u.is_summary || u.id === "summary");
            const optLabel = isSum
              ? `概要写作 (${(u.passages || []).length}篇)`
              : `${idx + 1}/${regularUnitCount} · ${u.title || `Unit ${idx + 1}`}`;
            return `<option value="${idx}" ${idx === safeIdx ? "selected" : ""}>${esc(optLabel)}</option>`;
          }).join("")}
        </select>
        <button class="btn btn-secondary btn-sm sb-u-step" type="button" data-action="sb-unit" data-idx="${Math.min(units.length - 1, safeIdx + 1)}" ${safeIdx >= units.length - 1 ? "disabled" : ""} title="下一单元">›</button>
      </div>
    ` : "";
    const unitFooterHtml = units.length > 1 ? `
      <div class="sb-unit-footer">
        ${prevUnit ? `<button class="btn btn-secondary btn-sm" type="button" data-action="sb-unit" data-idx="${safeIdx - 1}">← 上一单元：${esc(prevUnit.title || "")}</button>` : `<span></span>`}
        <span class="sb-unit-counter tabular">第 ${safeIdx + 1} / ${units.length} 节</span>
        ${nextUnit ? `<button class="btn btn-primary btn-sm" type="button" data-action="sb-unit" data-idx="${safeIdx + 1}">下一单元：${esc(nextUnit.title || "")} →</button>` : `<span></span>`}
      </div>
    ` : "";

    return `
      <div class="sb-wrap ${clsMode} ${activeStructuredShowZh ? "" : "sb-hide-zh"}" id="sbRoot">
        ${unitBarHtml ? `<div class="sb-unit-panel">${unitBarHtml}</div>` : ""}
        <div class="sb-toolbar">
          ${quickUnitHtml}
          <div class="sb-mode-group" role="group" aria-label="答案显示模式">
            <button class="btn btn-sm ${!activeStructuredShowAns ? "btn-primary" : "btn-secondary"}" data-action="sb-ans-mode" data-mode="hide" type="button">答案不可见</button>
            <button class="btn btn-sm ${activeStructuredShowAns ? "btn-primary" : "btn-secondary"}" data-action="sb-ans-mode" data-mode="show" type="button">答案可见</button>
          </div>
          <div class="sb-mode-group sb-zh-group" role="group" aria-label="中文翻译显示开关">
            <button class="btn btn-sm ${activeStructuredShowZh ? "btn-primary" : "btn-secondary"}" data-action="sb-zh-mode" data-mode="show" type="button">中文翻译：显示</button>
            <button class="btn btn-sm ${!activeStructuredShowZh ? "btn-primary" : "btn-secondary"}" data-action="sb-zh-mode" data-mode="hide" type="button">隐藏译文</button>
          </div>
          <div class="sb-nav-chips">${navHtml}</div>
        </div>
        ${unitsHtml}
        ${unitFooterHtml}
      </div>
    `;
  }

  // ── 高三英语词汇(1).pdf 结构化 10 辑预览（基于 data/gaosan.json） ──
  let activeGaosanBook = null;
  let activeGaosanState = {
    tab: "A",
    vol: 0,
    q: "",
    onlyHl: false,
    hideAns: false,
    barCollapsed: false,
    manualPinOpen: false,
    manualOpenScrollTop: 0,
    manualPinUntil: 0,
  };

  function bindDocReaderAutoCollapse() {
    const reader = $("#docReaderRoot");
    if (!reader || reader.dataset.autoCollapseBound === "1") return;
    reader.dataset.autoCollapseBound = "1";
    let rafId = 0;
    reader.addEventListener("scroll", () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const stTop = reader.scrollTop || 0;
        // 1. 高三词汇 3 行吸顶目录：进入下方知识点词表时自动折叠为紧凑 1 行条，滚回顶部自动还原
        const g3Bar = reader.querySelector(".g3-sticky-bar");
        if (g3Bar) {
          if (Date.now() < (activeGaosanState.manualPinUntil || 0)) {
            activeGaosanState.manualOpenScrollTop = stTop;
          } else if (stTop <= 18) {
            activeGaosanState.manualPinOpen = false;
            if (activeGaosanState.barCollapsed) {
              activeGaosanState.barCollapsed = false;
              g3Bar.classList.remove("is-collapsed");
            }
          } else if (stTop >= 56) {
            const scrolledPastManual = activeGaosanState.manualPinOpen && (stTop - activeGaosanState.manualOpenScrollTop > 220);
            if (!activeGaosanState.manualPinOpen || scrolledPastManual) {
              activeGaosanState.manualPinOpen = false;
              if (!activeGaosanState.barCollapsed) {
                activeGaosanState.barCollapsed = true;
                g3Bar.classList.add("is-collapsed");
              }
            }
          }
        }
        // 2. 普通长文档章节目录：向下滚动进入正文知识点区域时自动收起已展开的目录
        if (stTop >= 60) {
          reader.querySelectorAll("details.doc-toc-details[open]").forEach((det) => {
            det.open = false;
          });
          const ansBar = reader.querySelector(".doc-ans-toolbar");
          if (ansBar && ansBar.dataset.manualTocOpen !== "1") {
            ansBar.classList.add("is-toc-collapsed");
            const btn = ansBar.querySelector('[data-action="doc-toc-toggle"]');
            if (btn) btn.setAttribute("aria-expanded", "false");
          }
        } else if (stTop <= 18) {
          const ansBar = reader.querySelector(".doc-ans-toolbar");
          if (ansBar) {
            delete ansBar.dataset.manualTocOpen;
            ansBar.classList.remove("is-toc-collapsed");
            const btn = ansBar.querySelector('[data-action="doc-toc-toggle"]');
            if (btn) btn.setAttribute("aria-expanded", "true");
          }
        }
      });
    }, { passive: true });
  }

  function fmtGaosanHl(str) {
    return esc(String(str || "")).replace(/«([^»]+)»/g, '<mark class="g3-hl-mark">$1</mark>');
  }

  function renderGaosanBookHtml(gs) {
    activeGaosanBook = gs;
    const vols = Array.isArray(gs.vols) ? gs.vols : [];
    const matchSets = Array.isArray(gs.match) ? gs.match : [];
    const st = activeGaosanState;
    const kw = (st.q || "").trim().toLowerCase();

    const cntA = vols.reduce((s, v) => s + (v.A || []).length, 0);
    const cntD = vols.reduce((s, v) => s + (v.D || []).length, 0);
    const cntC = vols.reduce((s, v) => s + (v.C || []).length, 0);
    const cntB = vols.reduce((s, v) => s + (v.B || []).length, 0);
    const cntE = matchSets.reduce((s, m) => s + (m.pairs || []).length, 0);

    const tabs = [
      { id: "A", label: `A 必背词组 (${cntA})` },
      { id: "D", label: `D 熟词生义 (${cntD})` },
      { id: "C", label: `C 一词多义 (${cntC})` },
      { id: "B", label: `B 易混易拼 (${cntB})` },
      { id: "E", label: `E 配对练习 (${cntE}题)` },
    ];

    const filteredVols = st.vol ? vols.filter((v) => Number(v.id) === Number(st.vol)) : vols;
    let contentHtml = "";

    if (st.tab === "A") {
      const sections = filteredVols.map((v) => {
        const items = (v.A || []).filter((it) => {
          if (st.onlyHl && !it.hl) return false;
          if (kw && !(it.lines || []).join(" ").toLowerCase().includes(kw)) return false;
          return true;
        });
        if (!items.length) return "";
        const rows = items.map((it) => `
          <tr>
            <td class="col-idx tabular">${it.n || ""}</td>
            <td data-annotatable="1">
              ${(it.lines || []).map((ln) => `<div class="doc-cell-line">${fmtGaosanHl(ln)}</div>`).join("")}
              ${it.hl ? '<span class="g3-star-badge">原书重点</span>' : ""}
            </td>
          </tr>
        `).join("");
        return `
          <div class="g3-vol-banner">第 ${v.id} 辑 · ${esc(v.pages || "")} · ${esc(v.range || "")}（${items.length} 条）</div>
          <div class="doc-table-wrap">
            <table class="doc-table is-rich">
              <colgroup><col style="width:42px" /><col style="width:94%" /></colgroup>
              <thead><tr><th class="col-idx">#</th><th>核心词组、搭配与例句（单击任意英文词即译）</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `;
      }).join("");
      contentHtml = sections || '<div class="doc-empty">当前筛选条件下无匹配词组。</div>';
    } else if (st.tab === "D") {
      const sections = filteredVols.map((v) => {
        const items = (v.D || []).filter((it) => {
          if (st.onlyHl && !it.hl) return false;
          if (kw && !`${it.w || ""} ${it.m || ""} ${it.e || ""}`.toLowerCase().includes(kw)) return false;
          return true;
        });
        if (!items.length) return "";
        const rows = items.map((it, idx) => `
          <tr>
            <td class="col-idx tabular">${idx + 1}</td>
            <td data-annotatable="1"><strong>${esc(it.w || "")}</strong>${it.hl ? '<span class="g3-star-badge">重点</span>' : ""}</td>
            <td data-annotatable="1">
              <button class="g3-mask-btn" type="button" data-action="g3-reveal-row">点击看熟词生义</button>
              <span class="g3-ans-real">${fmtGaosanHl(it.m || "")}</span>
            </td>
            <td data-annotatable="1">${fmtGaosanHl(it.e || "")}</td>
          </tr>
        `).join("");
        return `
          <div class="g3-vol-banner">第 ${v.id} 辑 · ${esc(v.pages || "")} · ${esc(v.range || "")}（${items.length} 词）</div>
          <div class="doc-table-wrap">
            <table class="doc-table is-rich">
              <colgroup><col style="width:38px" /><col style="width:16%" /><col style="width:24%" /><col style="width:54%" /></colgroup>
              <thead><tr><th class="col-idx">#</th><th>单词</th><th>熟词生义</th><th>经典例句与译文</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `;
      }).join("");
      contentHtml = sections || '<div class="doc-empty">当前筛选条件下无匹配熟词生义。</div>';
    } else if (st.tab === "C") {
      const sections = filteredVols.map((v) => {
        const items = (v.C || []).filter((it) => {
          if (st.onlyHl && !it.hl) return false;
          if (kw && !`${it.w || ""} ${(it.lines || []).join(" ")}`.toLowerCase().includes(kw)) return false;
          return true;
        });
        if (!items.length) return "";
        return `
          <div class="g3-vol-banner">第 ${v.id} 辑 · ${esc(v.pages || "")} · ${esc(v.range || "")}（${items.length} 词）</div>
          <div class="g3-card-list">
            ${items.map((it) => `
              <div class="g3-poly-card" data-annotatable="1">
                <div class="g3-poly-head">${esc(it.w || "")}${it.hl ? '<span class="g3-star-badge">重点</span>' : ""}</div>
                ${(it.lines || []).map((ln) => `<div class="g3-poly-line">${fmtGaosanHl(ln)}</div>`).join("")}
              </div>
            `).join("")}
          </div>
        `;
      }).join("");
      contentHtml = sections || '<div class="doc-empty">当前筛选条件下无匹配一词多义。</div>';
    } else if (st.tab === "B") {
      const sections = filteredVols.map((v) => {
        const items = (v.B || []).filter((it) => {
          const txt = typeof it === "string" ? it : JSON.stringify(it);
          return !kw || txt.toLowerCase().includes(kw);
        });
        if (!items.length) return "";
        return `
          <div class="g3-vol-banner">第 ${v.id} 辑 · ${esc(v.pages || "")} · ${esc(v.range || "")}（${items.length} 组）</div>
          <div class="g3-conf-grid">
            ${items.map((it) => `<div class="g3-conf-chip" data-annotatable="1">${fmtGaosanHl(typeof it === "string" ? it : (it.w || it.text || ""))}</div>`).join("")}
          </div>
        `;
      }).join("");
      contentHtml = sections || '<div class="doc-empty">当前筛选条件下无匹配易混易拼词。</div>';
    } else {
      const sections = matchSets.map((ms) => {
        const pairs = (ms.pairs || []).filter((pr) => !kw || `${pr[0]} ${pr[1]}`.toLowerCase().includes(kw));
        if (!pairs.length) return "";
        return `
          <div class="g3-vol-banner">${esc(ms.title || `第 ${ms.id} 组`)}（${pairs.length} 题）</div>
          <div class="doc-table-wrap">
            <table class="doc-table is-rich">
              <colgroup><col style="width:38px" /><col style="width:45%" /><col style="width:49%" /></colgroup>
              <thead><tr><th class="col-idx">#</th><th>中文表达</th><th>英文词组对照</th></tr></thead>
              <tbody>
                ${pairs.map((pr, idx) => `
                  <tr>
                    <td class="col-idx tabular">${idx + 1}</td>
                    <td>${esc(pr[0] || "")}</td>
                    <td data-annotatable="1">
                      <button class="g3-mask-btn" type="button" data-action="g3-reveal-row">点击看英文词组</button>
                      <span class="g3-ans-real" style="color:var(--success);font-weight:600">${esc(pr[1] || "")}</span>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `;
      }).join("");
      contentHtml = sections || '<div class="doc-empty">暂无配对练习数据。</div>';
    }

    const needAnsToggle = st.tab === "D" || st.tab === "E";
    const curHlCount = (st.tab === "A" || st.tab === "D" || st.tab === "C")
      ? filteredVols.reduce((s, v) => s + (v[st.tab] || []).filter((it) => it.hl).length, 0)
      : 0;
    const activeTabObj = tabs.find((tb) => tb.id === st.tab) || tabs[0];
    const activeVolObj = st.vol ? vols.find((v) => Number(v.id) === Number(st.vol)) : null;
    const activeVolSummary = st.tab === "E"
      ? "全 5 组配对"
      : (activeVolObj ? `第 ${activeVolObj.id} 辑 (${activeVolObj.range || ""})` : "全 10 辑");
    return `
      <div class="g3-wrap ${st.hideAns ? "g3-hide-ans" : "g3-show-ans"}" id="g3Root">
        <div class="g3-sticky-bar ${st.barCollapsed ? "is-collapsed" : ""}" id="g3StickyBar">
          <div class="g3-collapsed-strip">
            <div class="g3-collapsed-meta">
              <span class="g3-collapsed-pill is-primary">${esc(activeTabObj.label)}</span>
              <span class="g3-collapsed-pill">${esc(activeVolSummary)}</span>
              ${st.onlyHl ? '<span class="g3-collapsed-pill">仅原书重点</span>' : ""}
              ${(st.q || "").trim() ? `<span class="g3-collapsed-pill" id="g3CollapsedKw">搜：${esc(st.q.trim())}</span>` : '<span class="g3-collapsed-pill hidden" id="g3CollapsedKw"></span>'}
            </div>
            <button class="btn btn-secondary btn-sm g3-bar-toggle-btn" type="button" data-action="g3-toggle-bar" aria-expanded="false">展开目录 ▾</button>
          </div>
          <div class="g3-tabs-row" role="tablist" aria-label="高三词汇五大维度">
            <div class="g3-tabs-left">
              ${tabs.map((tb) => `
                <button class="vg-chip ${st.tab === tb.id ? "active" : ""}" type="button" data-action="g3-tab" data-tab="${tb.id}">${esc(tb.label)}</button>
              `).join("")}
            </div>
            <button class="btn btn-ghost btn-sm g3-bar-toggle-btn" type="button" data-action="g3-toggle-bar" aria-expanded="true" title="收起顶部筛选目录以扩大词汇阅读区">收起目录 ▴</button>
          </div>
          ${st.tab !== "E" ? `
            <div class="g3-vols-row" role="tablist" aria-label="按辑筛选">
              <button class="vg-chip ${st.vol === 0 ? "active" : ""}" type="button" data-action="g3-vol" data-vol="0">全 10 辑</button>
              ${vols.map((v) => `
                <button class="vg-chip ${Number(st.vol) === Number(v.id) ? "active" : ""}" type="button" data-action="g3-vol" data-vol="${v.id}" title="${esc(v.pages || "")} · ${esc(v.range || "")}">第 ${v.id} 辑 (${esc(v.range || "")})</button>
              `).join("")}
            </div>
          ` : ""}
          <div class="g3-tools-row">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <input class="input g3-search-inp" id="g3SearchInput" type="search" placeholder="搜单词、词组或中文释义..." value="${esc(st.q || "")}" />
              ${(st.tab === "A" || st.tab === "D" || st.tab === "C") && curHlCount > 0 ? `
                <button class="vg-chip ${st.onlyHl ? "active" : ""}" type="button" data-action="g3-toggle-hl">仅看原书荧光重点 (${curHlCount})</button>
              ` : ""}
              ${needAnsToggle ? `
                <button class="btn btn-sm ${st.hideAns ? "btn-primary" : "btn-secondary"}" type="button" data-action="g3-toggle-mask">${st.hideAns ? "当前：遮义自测（点此全显）" : "切换遮义自测"}</button>
              ` : ""}
            </div>
            <span style="font-size:12px;color:var(--muted-foreground)">${esc(gs.source || "华二宝山高三英语词汇手册 · 10 辑结构化版")}</span>
          </div>
        </div>
        <div id="g3ContentHost">${contentHtml}</div>
      </div>
    `;
  }

  async function openSourcePreview(sourceId, opts = {}) {
    const seq = ++state.reqSeq.preview;
    const isRawOnly = Boolean(opts && opts.raw);
    openModal(`
      <div class="modal-head">
        <h3>正在解析资料…</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <div style="padding:28px 12px;text-align:center;color:var(--muted-foreground);font-size:13.5px">正在加载结构化预览与前置答案，请稍候…</div>
    `, true);
    try {
      const qs = isRawOnly ? "?raw=1" : "";
      const res = await api(`/api/sources/preview/${sourceId}${qs}`);
      if (seq !== state.reqSeq.preview) return;
      const s = res.source;
      const hasBook = Boolean(res.structured_book);
      const hasGaosan = Boolean(res.structured_gaosan);
      const hasAnswers = Boolean(res.has_answers);
      const hasTranslations = Boolean(res.has_translations);
      if (hasGaosan) {
        activeGaosanState = {
          tab: "A",
          vol: 0,
          q: "",
          onlyHl: false,
          hideAns: false,
          barCollapsed: false,
          manualPinOpen: false,
          manualOpenScrollTop: 0,
        };
      }
      const bodyHtml = hasBook
        ? renderStructuredBookHtml(res.structured_book, false)
        : (hasGaosan
            ? renderGaosanBookHtml(res.structured_gaosan)
            : renderDocBlocksHtml(res.blocks, res.lines, hasAnswers, hasTranslations));
      const trMeta = res.inlined_translations ? ` · 已配 ${res.inlined_translations} 段中文译文` : "";
      const bookUnitsCnt = hasBook ? (res.structured_book.units || []).filter((u) => !u.is_summary).length : 0;
      const bookSumCnt = hasBook ? ((res.structured_book.units || []).find((u) => u.is_summary)?.passages || []).length : 0;
      const subMeta = hasBook
        ? ` · 全 ${bookUnitsCnt} 单元${bookSumCnt ? ` + ${bookSumCnt} 篇概要写作` : ""} · 左英右中 + 答案前置（答案与译文均可切换）`
        : (hasGaosan
            ? ` · 全 10 辑结构化词汇手册（共 ${res.total_lines || 1759} 条 + 5 组配对练习 · 已接入原书结构化版）`
            : (res.inlined_answers ? ` · 已自动前置 ${res.inlined_answers} 条答案到题干下${trMeta}` : (res.total_lines ? ` · 已结构化 ${res.total_lines} 段${trMeta}` : "")));
      const modalShowName = (s.display_name || "").trim() || s.file_name;
      const relatedVersions = Array.isArray(res.related_versions) ? res.related_versions : [];
      const mergedFrom = res.merged_from && typeof res.merged_from === "object" ? res.merged_from : null;
      const rawOnly = Boolean(res.raw_only);
      const relatedBarHtml = (mergedFrom || rawOnly || relatedVersions.length) ? `
        <div class="doc-related-bar">
          ${mergedFrom ? `
            <span class="doc-merged-pill">已自动整合「${esc(mergedFrom.role || "解析版")}」答案与详解</span>
            <button class="btn btn-sm btn-secondary" data-action="preview-source-raw" data-id="${s.id}" type="button" title="切回不含答案的纯原卷版">查看纯原卷</button>
          ` : (rawOnly ? `
            <span class="doc-related-label">当前为纯原卷（不含答案）：</span>
            <button class="btn btn-sm btn-primary" data-action="preview-source" data-id="${s.id}" type="button" title="恢复题目与答案详解整合视图">恢复整合答案版</button>
          ` : `<span class="doc-related-label">同套版本一键切换：</span>`)}
          ${relatedVersions.filter((rv) => !mergedFrom || Number(rv.id) !== Number(mergedFrom.id)).map((rv) => `
            <button class="btn btn-sm ${!mergedFrom && (rv.role === "解析版" || rv.role === "全解全析" || rv.role === "教师版") ? "btn-primary" : "btn-secondary"}" data-action="preview-source" data-id="${rv.id}" type="button" title="${esc(rv.name)}">查看${esc(rv.role)}</button>
          `).join("")}
        </div>
      ` : "";
      const isAdmin = isSuperAdmin();
      const canRateModal = canRateSourceItem(s);
      openModal(`
        <div class="modal-head doc-modal-head">
          <div class="doc-modal-title-col">
            <h3 title="${esc(s.file_name)}">${esc(modalShowName)}</h3>
            <div class="doc-modal-meta-row" style="font-size:12.5px;color:var(--muted-foreground);margin-top:2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span>${esc(s.source_org)} · ${esc(s.doc_type)} · ${esc(s.exam_year || "未标年份")} · ${s.visibility === "private" ? "账号私有资料" : (s.is_integrated ? "已整合进模块" : "待整合")}${subMeta}</span>
              <span class="modal-star-wrap">质量评级：${canRateModal ? renderStarPickerHtml(s.id, s.star_rating, false) : renderReadOnlyStarsHtml(s.star_rating)}</span>
            </div>
          </div>
          <div class="doc-modal-head-actions" style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            ${renderFontControlHtml("modal-font-ctrl")}
            <button class="btn btn-secondary btn-sm doc-locate-btn" data-action="locate-in-sources" data-id="${s.id}" data-org="${esc(s.source_org || "")}" type="button">回到资料库定位</button>
            <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
          </div>
        </div>
        ${relatedBarHtml}
        ${(hasBook || hasGaosan) ? "" : `
        <div class="doc-reader-legend">
          <span class="doc-leg-item"><span class="doc-leg-swatch sw-sec"></span>题型 / 章节</span>
          <span class="doc-leg-item"><span class="doc-leg-swatch sw-key"></span>绿色 · 答案</span>
          <span class="doc-leg-item"><span class="doc-leg-swatch sw-exp"></span>蓝色 · 解析</span>
          <span class="doc-leg-item"><span class="doc-leg-swatch sw-trans"></span>紫色 · 译文</span>
          <span class="doc-leg-item"><strong>点词即译</strong>点击任意英文单词即查释义</span>
        </div>`}
        <div class="doc-reader ${(hasBook || hasGaosan) ? "is-structured-book" : ""} ${hasAnswers ? "doc-hide-ans" : ""}" id="docReaderRoot" data-source-id="${s.id}" data-context-title="${esc(s.file_name)}" data-annotatable="1">${bodyHtml}</div>
        <div class="doc-modal-foot" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span style="font-size:12px;color:var(--muted-foreground)">提示：单击任意英文单词即可查译与朗读；拖选词句可用四色荧光笔标注</span>
          ${isAdmin ? `
            <div style="display:flex;gap:8px">
              <button class="btn btn-secondary btn-sm" data-action="open-local-source" data-id="${s.id}" type="button">用本机软件打开原件</button>
              ${res.extractable ? `<button class="btn btn-primary btn-sm" data-action="integrate-source" data-id="${s.id}" type="button">拆解并整合进学习模块</button>` : ""}
            </div>
          ` : ""}
        </div>
      `, true);
      bindDocReaderAutoCollapse();
    } catch (e) {
      if (seq !== state.reqSeq.preview) return;
      const errMsg = (e && e.message) ? String(e.message) : "加载文档预览失败";
      const isForbidden = errMsg.includes("暂无") || errMsg.includes("权限") || errMsg.includes("分区");
      openModal(`
        <div class="modal-head">
          <h3>${isForbidden ? "当前账号分区暂未开放该原件" : "文档预览加载失败"}</h3>
          <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
        </div>
        <div class="doc-preview-error">
          <p class="doc-preview-error-msg">${esc(errMsg)}</p>
          ${isForbidden
            ? `<p class="doc-preview-error-sub">已整合进模块的考点仍可正常学习；如需打开该原始文档，请由超级管理员在「账号与分区」中为当前账号开通对应资料分区。</p>`
            : `<p class="doc-preview-error-sub">请检查服务连接后重试，或关闭弹窗返回列表。</p>`}
          <div class="doc-preview-error-actions">
            ${!isForbidden ? `<button class="btn btn-primary btn-sm" data-action="preview-source" data-id="${Number(sourceId) || 0}" type="button">重新加载</button>` : ""}
            <button class="btn btn-secondary btn-sm" data-action="close-modal" type="button">我知道了</button>
          </div>
        </div>
      `, false);
      showToast(errMsg, 3600);
    }
  }

  function openUploadModal() {
    const acc = currentAccount();
    const isAdmin = isSuperAdmin();
    if (!isAdmin && (!acc || !acc.can_upload)) {
      showToast("您当前的账号分区未开启资料上传权限");
      return;
    }
    const allowedStages = (acc && Array.isArray(acc.allowed_stages) && acc.allowed_stages.length)
      ? acc.allowed_stages
      : ["senior", "junior"];
    const curStageRaw = (state.boot && state.boot.active_profile && state.boot.active_profile.stage === "junior") ? "junior" : "senior";
    const curStage = allowedStages.includes(curStageRaw) ? curStageRaw : allowedStages[0];
    const namePh = curStage === "junior" ? "例如：2026初三一模核心词.txt" : "例如：2026高三一模核心词.txt";
    const stageOptionsHtml = [
      allowedStages.includes("senior") ? `<option value="senior" ${curStage === "senior" ? "selected" : ""}>高中 / 高考</option>` : "",
      allowedStages.includes("junior") ? `<option value="junior" ${curStage === "junior" ? "selected" : ""}>初中 / 中考</option>` : "",
    ].join("");
    openModal(`
      <div class="modal-head">
        <h3>${isAdmin ? "新增资料并整合进学习模块" : "上传我的私有学习资料"}</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <div class="up-dedup-notice">
        ${isAdmin
          ? "<strong>入库前自动查重已启用：</strong>新资料落盘前会自动比对全库字节 SHA-256、Word/文本正文与同名多格式，并拦截 0 字节空文件；若命中重复将先弹窗提醒，绝不重复入库。"
          : "<strong>账号私有隔离空间：</strong>上传的资料将仅保存在您的「我的私有资料」分区中供本人在线结构化预览与标注，其他账号完全不可见。"}
      </div>
      <div class="up-dup-status hidden" id="upDupStatus" role="status" aria-live="polite"></div>
      <form id="uploadForm" class="form-grid">
        <div class="field">
          <label for="upName">资料文件名</label>
          <input class="input" id="upName" name="file_name" required placeholder="${namePh}" />
        </div>
        ${isAdmin ? `
          <div class="field">
            <label for="upOrg">来源 / 机构 / 学校</label>
            <input class="input" id="upOrg" name="source_org" value="新增自建资料" placeholder="例如：浦东新区 / 华二 / 个人整理" />
          </div>
        ` : `<input type="hidden" name="source_org" value="我的私有资料" />`}
        <div class="field">
          <label for="upStage">适用学段</label>
          <select class="select" id="upStage" name="stage">
            ${stageOptionsHtml}
          </select>
        </div>
        <div class="field">
          <label for="upYear">年份（可选）</label>
          <input class="input" id="upYear" name="exam_year" value="2026" maxlength="8" />
        </div>
        <div class="field full">
          <label for="upFile">选择本地文件（可选，与下方粘贴文本二选一；选中后自动查重预检）</label>
          <input class="input" style="padding-top:6px" id="upFile" type="file" accept=".txt,.md,.docx,.pdf,.xlsx" />
        </div>
        <div class="field full">
          <label for="upText">或直接粘贴讲义 / 词汇 / 搭配文本</label>
          <textarea class="textarea" id="upText" name="raw_text" placeholder="例如：&#10;resilient adj. 有韧性的；能迅速恢复的&#10;in terms of 就……而言；在……方面"></textarea>
        </div>
        <div class="field full" style="flex-direction:row;justify-content:flex-end;gap:10px;flex-wrap:wrap">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-secondary" id="upPrecheckBtn" data-action="upload-precheck" type="button">先查重预检</button>
          <button class="btn btn-primary" id="upSubmitBtn" type="submit">${isAdmin ? "查重后归档并整合" : "上传到我的私有空间"}</button>
        </div>
      </form>
    `);
  }

  async function buildUploadPayloadFromForm(formEl) {
    const fd = new FormData(formEl);
    const fileInput = $("#upFile");
    const file = fileInput && fileInput.files && fileInput.files[0];
    const rawText = String(fd.get("raw_text") || "").trim();
    let fileName = String(fd.get("file_name") || "").trim();
    if (!fileName && file) fileName = file.name;
    if (!file && !rawText) return { error: "请选择文件，或粘贴一段资料文本" };
    if (!fileName) fileName = "未命名资料.txt";
    const payload = {
      file_name: fileName,
      source_org: fd.get("source_org") || "新增自建资料",
      stage: fd.get("stage") || "senior",
      exam_year: fd.get("exam_year") || "",
    };
    if (file) {
      payload.content_base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const s = String(reader.result || "");
          resolve(s.includes(",") ? s.split(",")[1] : s);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } else {
      payload.raw_text = rawText;
    }
    return { payload };
  }

  async function runUploadPrecheck() {
    const formEl = $("#uploadForm");
    const statusBox = $("#upDupStatus");
    if (!formEl || !statusBox) return;
    const built = await buildUploadPayloadFromForm(formEl).catch(() => ({ error: "读取本地文件失败" }));
    if (built.error) {
      showToast(built.error);
      return;
    }
    statusBox.className = "up-dup-status is-checking";
    statusBox.innerHTML = `<span>正在全库比对指纹查重…</span>`;
    try {
      const resp = await fetch("/api/sources/check_duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(built.payload),
      });
      const data = await resp.json().catch(() => ({ ok: false, error: "查重响应解析失败" }));
      if (!resp.ok || data.ok === false) {
        statusBox.className = "up-dup-status is-warn";
        statusBox.innerHTML = `<span>${esc(data.error || "查重未通过")}</span>`;
        return;
      }
      if (data.duplicate && data.existing) {
        const ex = data.existing;
        statusBox.className = "up-dup-status is-warn";
        statusBox.innerHTML = `
          <span><strong>发现重复：</strong>${esc(data.reason)}（已有：${esc(ex.file_name)} · ${esc(ex.source_org)}）</span>
          <button class="btn btn-secondary btn-sm" data-action="preview-source" data-id="${ex.id}" type="button">查看已有文档</button>
        `;
      } else {
        statusBox.className = "up-dup-status is-ok";
        statusBox.innerHTML = `<span>已通过全库查重：未发现重复文档，可安全归档入库。</span>`;
      }
    } catch (err) {
      statusBox.className = "up-dup-status is-warn";
      statusBox.innerHTML = `<span>查重预检失败：${esc(err.message)}</span>`;
    }
  }

  // ── 四色荧光笔划词标注 ───────────────────────────────
  function hidePenPopover() {
    state.selectionCtx = null;
    $("#penPopover").classList.add("hidden");
    $("#penNoteInput").value = "";
  }

  function handleTextSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 300) return;

    const anchorNode = sel.anchorNode && sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    const focusNode = sel.focusNode && sel.focusNode.nodeType === 3 ? sel.focusNode.parentElement : sel.focusNode;
    if (!anchorNode || !anchorNode.closest) return;
    const target = anchorNode.closest("[data-annotatable='1']");
    if (!target) return;
    if (focusNode && focusNode.closest && !focusNode.closest("[data-annotatable='1']")) return;

    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return;
    const pop = $("#penPopover");
    const container = target.closest("[data-kp-id], [data-source-id]");
    const kpId = container && container.dataset.kpId ? Number(container.dataset.kpId) : null;
    const sourceId = container && container.dataset.sourceId ? Number(container.dataset.sourceId) : null;
    const ctxTitle = container ? (container.dataset.contextTitle || "") : "";

    state.selectionCtx = { text, kp_id: kpId, source_id: sourceId, context_title: ctxTitle };
    pop.classList.remove("hidden");
    const popW = pop.offsetWidth || 320;
    const popH = pop.offsetHeight || 44;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const preferTop = rect.top - popH - 10;
    const top = preferTop >= 12 ? preferTop : Math.min(window.innerHeight - popH - 12, rect.bottom + 10);
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(12, top)}px`;
  }

  async function saveAnnotation(penColor, overrideCtx) {
    const ctx = overrideCtx || state.selectionCtx;
    if (!ctx || !ctx.text) return;
    const note = overrideCtx ? (overrideCtx.note || "") : ($("#penNoteInput").value || "").trim();
    try {
      const res = await api("/api/annotations", {
        method: "POST",
        body: {
          profile_id: activePid(),
          kp_id: ctx.kp_id || null,
          source_id: ctx.source_id || null,
          quote_text: ctx.text,
          note_text: note,
          pen_color: penColor,
          context_title: ctx.context_title || "",
          add_to_review: true,
        },
      });
      hidePenPopover();
      try { window.getSelection().removeAllRanges(); } catch (_) {}
      showToast(res.linked_kp_id ? "已标注并挂入记忆曲线重点巩固" : "已保存到我的标注本");
      if (state.tab === "progress") loadAnnotations();
    } catch (e) {
      showToast(e.message);
    }
  }

  // ── 统一事件委托与快捷键 ─────────────────────────────
  function bindEvents() {
    // 顶部主导航
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // 多孩子切换菜单
    $("#profileBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      state.profileMenuOpen = !state.profileMenuOpen;
      $("#profileMenu").classList.toggle("hidden", !state.profileMenuOpen);
      $("#profileBtn").setAttribute("aria-expanded", String(state.profileMenuOpen));
    });

    document.addEventListener("click", (e) => {
      if (state.profileMenuOpen && !e.target.closest(".topbar-actions")) {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
      }
      if (!$("#penPopover").classList.contains("hidden") && !e.target.closest("#penPopover")) {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) hidePenPopover();
      }
      // 知识点原位聚光：点击任意知识点卡片即切换焦点（纯 class 切换不重建 DOM，不干扰划词/朗读/点词）
      if (state.kpSpotlightEnabled && isKpSpotlightContext()) {
        const card = e.target.closest("#modResultsHost .kp-inline-list > .kp-inline-card");
        if (card) {
          const cid = Number(card.dataset.kpId || 0);
          const clickedAction = e.target.closest("[data-action]");
          const actName = clickedAction ? clickedAction.dataset.action : "";
          // 若点击的是会离页或由 quick-mark-kp 自行推进焦点的动作，则不抢焦点
          if (cid && actName !== "quick-mark-kp" && actName !== "preview-source") {
            setActiveKpSpotlight(cid, { scroll: false });
          }
        }
      }
    });

    // 划词监听
    document.addEventListener("mouseup", () => setTimeout(handleTextSelection, 20));

    // 荧光笔按钮
    $("#penPopover").addEventListener("click", (e) => {
      const dot = e.target.closest(".pen-dot");
      if (dot) saveAnnotation(dot.dataset.pen);
    });

    // 点击遮罩关闭弹窗
    $("#modalBackdrop").addEventListener("click", (e) => {
      if (e.target === $("#modalBackdrop")) closeModal();
    });

    // 全局 data-action 委托
    document.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const act = el.dataset.action;

      if (act === "switch-stage") {
        const targetStage = el.dataset.stage === "junior" ? "junior" : "senior";
        const curProf = state.boot && state.boot.active_profile;
        if (curProf && curProf.stage === targetStage) return;
        const profiles = (state.boot && state.boot.profiles) || [];
        const targetProf = profiles.find((p) => p.stage === targetStage);
        if (targetProf) {
          resetProfileScopedState();
          applyDefaultSrcQueryForStage(targetStage);
          await api("/api/profiles/select", { method: "POST", body: { profile_id: targetProf.id } });
          await loadBootstrap(targetProf.id);
          showToast(targetStage === "junior" ? `已进入中考英语（${targetProf.name}）` : `已进入高考英语（${targetProf.name}）`);
        } else {
          showToast(targetStage === "junior" ? "请先在右上角档案菜单新增一位初中/中考孩子档案" : "请先在右上角档案菜单新增一位高中/高考孩子档案");
        }
      } else if (act === "switch-profile") {
        const pid = el.dataset.pid;
        resetProfileScopedState();
        const nextProf = ((state.boot && state.boot.profiles) || []).find((p) => p.id === pid);
        if (nextProf) applyDefaultSrcQueryForStage(nextProf.stage);
        await api("/api/profiles/select", { method: "POST", body: { profile_id: pid } });
        await loadBootstrap(pid);
        if (state.boot && state.boot.active_profile) {
          showToast(`已切换到 ${state.boot.active_profile.name} 的学习空间`);
        }
      } else if (act === "new-profile") {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
        openProfileModal(null);
      } else if (act === "edit-current-profile") {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
        openProfileModal(state.boot.active_profile);
      } else if (act === "open-account-security") {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
        if (window.ZXAuth && window.ZXAuth.openAccountSecurityModal) {
          window.ZXAuth.openAccountSecurityModal();
        }
      } else if (act === "open-admin-panel") {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
        switchTab("admin");
      } else if (act === "auth-logout") {
        state.profileMenuOpen = false;
        $("#profileMenu").classList.add("hidden");
        $("#profileBtn").setAttribute("aria-expanded", "false");
        if (window.ZXAuth && window.ZXAuth.logout) {
          await window.ZXAuth.logout();
        }
      } else if (act === "pick-swatch") {
        $("#profColorVal").value = el.dataset.color;
        document.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("active", s === el));
      } else if (act === "doc-ans-mode") {
        const root = $("#docReaderRoot");
        if (root) {
          const show = el.dataset.mode === "show";
          root.classList.toggle("doc-show-ans", show);
          root.classList.toggle("doc-hide-ans", !show);
          root.querySelectorAll(".doc-answer-box.revealed, .doc-cell-ans.revealed, .sb-cloze-q.revealed").forEach((x) => x.classList.remove("revealed"));
          root.querySelectorAll('[data-action="doc-ans-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "doc-zh-mode") {
        const root = $("#docReaderRoot");
        if (root) {
          const show = el.dataset.mode === "show";
          root.classList.toggle("doc-hide-zh", !show);
          root.querySelectorAll('[data-action="doc-zh-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "doc-reveal-one") {
        const root = $("#docReaderRoot");
        const box = el.closest(".doc-answer-box");
        if (root && box && root.classList.contains("doc-hide-ans")) {
          box.classList.add("revealed");
        }
      } else if (act === "doc-hide-one") {
        const box = el.closest(".doc-answer-box");
        if (box) box.classList.remove("revealed");
      } else if (act === "doc-reveal-cell") {
        const root = $("#docReaderRoot");
        const cellBox = el.closest(".doc-cell-ans");
        if (root && cellBox && root.classList.contains("doc-hide-ans")) {
          cellBox.classList.add("revealed");
        }
      } else if (act === "doc-hide-cell") {
        const cellBox = el.closest(".doc-cell-ans");
        if (cellBox) cellBox.classList.remove("revealed");
      } else if (act === "doc-cloze-peek") {
        const root = $("#docReaderRoot");
        const card = el.closest(".sb-cloze-q");
        if (root && card && root.classList.contains("doc-hide-ans")) {
          card.classList.toggle("revealed");
        }
      } else if (act === "g3-tab") {
        activeGaosanState.tab = el.dataset.tab || "A";
        activeGaosanState.onlyHl = false;
        activeGaosanState.barCollapsed = false;
        activeGaosanState.manualPinOpen = false;
        const host = $("#docReaderRoot");
        if (host && activeGaosanBook) {
          host.innerHTML = renderGaosanBookHtml(activeGaosanBook);
          host.scrollTop = 0;
        }
      } else if (act === "g3-vol") {
        activeGaosanState.vol = Number(el.dataset.vol || 0);
        activeGaosanState.barCollapsed = false;
        activeGaosanState.manualPinOpen = false;
        const host = $("#docReaderRoot");
        if (host && activeGaosanBook) {
          host.innerHTML = renderGaosanBookHtml(activeGaosanBook);
          host.scrollTop = 0;
        }
      } else if (act === "g3-toggle-bar") {
        const reader = $("#docReaderRoot");
        const bar = $("#g3StickyBar");
        if (bar) {
          const nextCollapsed = !activeGaosanState.barCollapsed;
          activeGaosanState.barCollapsed = nextCollapsed;
          activeGaosanState.manualPinOpen = !nextCollapsed;
          activeGaosanState.manualPinUntil = !nextCollapsed ? (Date.now() + 450) : 0;
          bar.classList.toggle("is-collapsed", nextCollapsed);
          if (!nextCollapsed && reader) {
            requestAnimationFrame(() => {
              activeGaosanState.manualOpenScrollTop = reader.scrollTop || 0;
            });
          }
        }
      } else if (act === "doc-toc-toggle") {
        const ansBar = el.closest(".doc-ans-toolbar");
        if (ansBar) {
          const nextCollapsed = !ansBar.classList.contains("is-toc-collapsed");
          ansBar.classList.toggle("is-toc-collapsed", nextCollapsed);
          if (nextCollapsed) {
            delete ansBar.dataset.manualTocOpen;
          } else {
            ansBar.dataset.manualTocOpen = "1";
          }
          el.setAttribute("aria-expanded", String(!nextCollapsed));
        }
      } else if (act === "g3-toggle-hl") {
        activeGaosanState.onlyHl = !activeGaosanState.onlyHl;
        const host = $("#docReaderRoot");
        if (host && activeGaosanBook) {
          host.innerHTML = renderGaosanBookHtml(activeGaosanBook);
        }
      } else if (act === "g3-toggle-mask") {
        activeGaosanState.hideAns = !activeGaosanState.hideAns;
        const host = $("#docReaderRoot");
        if (host && activeGaosanBook) {
          host.innerHTML = renderGaosanBookHtml(activeGaosanBook);
        }
      } else if (act === "g3-reveal-row") {
        const tr = el.closest("tr");
        if (tr) tr.classList.add("g3-row-revealed");
      } else if (act === "ex-ans-mode") {
        const root = document.getElementById(el.dataset.target || "");
        if (root) {
          const show = el.dataset.mode === "show";
          root.classList.toggle("sb-show-ans", show);
          root.classList.toggle("sb-hide-ans", !show);
          root.querySelectorAll(".sb-ans-inline.revealed, .sb-cloze-q.revealed").forEach((x) => x.classList.remove("revealed"));
          root.querySelectorAll('[data-action="ex-ans-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "ex-zh-mode") {
        const root = document.getElementById(el.dataset.target || "");
        if (root) {
          const show = el.dataset.mode === "show";
          root.classList.toggle("sb-hide-zh", !show);
          root.querySelectorAll('[data-action="ex-zh-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "sb-reveal-one") {
        const host = el.closest(".sb-wrap");
        if (host && host.classList.contains("sb-hide-ans")) {
          const card = el.closest(".sb-cloze-q");
          if (card) {
            card.classList.toggle("revealed");
          } else {
            const ansBox = el.closest(".sb-ans-inline") || el;
            ansBox.classList.add("revealed");
          }
        }
      } else if (act === "sb-hide-one") {
        const ansBox = el.closest(".sb-ans-inline");
        if (ansBox) ansBox.classList.remove("revealed");
      } else if (act === "sb-unit") {
        const idx = Number(el.dataset.idx || 0);
        const host = $("#docReaderRoot");
        if (host && activeStructuredBook) {
          host.innerHTML = renderStructuredBookHtml(activeStructuredBook, activeStructuredShowAns, idx);
          syncCustomSelects(host);
          host.scrollTop = 0;
        }
      } else if (act === "sb-ans-mode") {
        const root = $("#sbRoot");
        if (root) {
          const show = el.dataset.mode === "show";
          activeStructuredShowAns = show;
          root.classList.toggle("sb-show-ans", show);
          root.classList.toggle("sb-hide-ans", !show);
          root.querySelectorAll(".sb-ans-inline.revealed, .sb-cloze-q.revealed").forEach((x) => x.classList.remove("revealed"));
          root.querySelectorAll('[data-action="sb-ans-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "sb-zh-mode") {
        const root = $("#sbRoot");
        if (root) {
          const show = el.dataset.mode === "show";
          activeStructuredShowZh = show;
          root.classList.toggle("sb-hide-zh", !show);
          root.querySelectorAll('[data-action="sb-zh-mode"]').forEach((b) => {
            const active = b.dataset.mode === el.dataset.mode;
            b.classList.toggle("btn-primary", active);
            b.classList.toggle("btn-secondary", !active);
          });
        }
      } else if (act === "sb-jump") {
        const det = el.closest("details.doc-toc-details");
        if (det) det.open = false;
        const targetId = el.dataset.target || "";
        requestAnimationFrame(() => {
          const target = document.getElementById(targetId);
          const reader = $("#docReaderRoot");
          if (target && reader && reader.contains(target)) {
            const stickyBar = reader.querySelector(".sb-toolbar");
            const barH = stickyBar ? stickyBar.getBoundingClientRect().height : 56;
            const tRect = target.getBoundingClientRect();
            const rRect = reader.getBoundingClientRect();
            reader.scrollTop = Math.max(0, reader.scrollTop + (tRect.top - rRect.top) - barH - 12);
          } else if (target) {
            target.scrollIntoView({ behavior: "auto", block: "start" });
          }
        });
      } else if (act === "close-modal") {
        closeModal();
      } else if (act === "resume-pack") {
        if (state.boot && state.boot.active_session) openPackOverlay(state.boot.active_session);
      } else if (act === "start-smart-pack" || act === "restart-smart-pack") {
        await startPack({ mode: "smart" });
      } else if (act === "start-focus-pool") {
        await startPack({ mode: "focus_pool" });
      } else if (act === "start-blitz") {
        await startBlitz();
      } else if (act === "pause-focus") {
        if (state.session) {
          try {
            await api("/api/session/save_progress", {
              method: "POST",
              body: { profile_id: activePid(), index: state.session.index },
            });
          } catch (_) {}
        }
        closeFocusOverlay(true);
        showToast("已保存当前进度，下次点开原位继续");
      } else if (act === "exit-focus") {
        closeFocusOverlay(true);
      } else if (act === "reveal-card") {
        state.cardRevealed = true;
        renderFocusOverlay();
      } else if (act === "grade-card") {
        await answerCurrentCard(Number(el.dataset.grade));
      } else if (act === "speak-card") {
        speakText(el.dataset.text);
      } else if (act === "quick-annotate-card") {
        if (state.session && state.session.cards) {
          const card = state.session.cards[state.session.index];
          await saveAnnotation("yellow", {
            text: card.title,
            kp_id: card.id,
            context_title: card.title,
            note: card.summary || "",
          });
          el.textContent = "已标黄 ✓";
          el.classList.add("is-annotated");
        }
      } else if (act === "pick-blitz") {
        pickBlitzChoice(Number(el.dataset.idx));
      } else if (act === "go-library-modules") {
        state.libSub = "modules";
        switchTab("library");
      } else if (act === "go-library-sources") {
        state.libSub = "sources";
        switchTab("library");
      } else if (act === "go-progress") {
        switchTab("progress");
      } else if (act === "browse-facet") {
        state.libSub = "modules";
        state.modQuery.facet = el.dataset.facet;
        state.modQuery.group = "";
        state.modQuery.page = 1;
        switchTab("library");
      } else if (act === "start-facet-pack") {
        await startPack({ facet: el.dataset.facet, mode: "smart" });
      } else if (act === "switch-lib") {
        state.libSub = el.dataset.sub;
        renderLibraryShell();
        if (state.libSub === "modules") loadModules();
        else if (state.libSub === "dedup") loadDedup();
        else loadSources();
        syncKpSpotlightUI();
      } else if (act === "dedup-set-kind") {
        state.dedupQuery.kind = el.dataset.kind || "exact_binary";
        state.dedupQuery.source_org = "";
        state.dedupQuery.page = 1;
        loadDedup();
      } else if (act === "dedup-page") {
        state.dedupQuery.page = Math.max(1, Number(el.dataset.page));
        loadDedup();
      } else if (act === "dedup-scan") {
        await triggerDedupScan();
      } else if (act === "dedup-set-mode") {
        state.dedupMode = el.value === "trash_file" ? "trash_file" : "db_only";
        renderDedupPanel();
      } else if (act === "dedup-pick-keep") {
        const gid = el.dataset.gid;
        const sid = Number(el.dataset.sid);
        if (gid && sid) {
          state.dedupKeepChoice[gid] = sid;
          renderDedupPanel();
        }
      } else if (act === "dedup-clean-one") {
        const gid = el.dataset.gid;
        const grp = state.dedupData && (state.dedupData.groups || []).find((g) => g.group_id === gid);
        if (grp) {
          const isAnom = grp.kind === "anomalies";
          const keepId = isAnom
            ? null
            : (state.dedupKeepChoice[gid] && grp.items.some((x) => x.id === state.dedupKeepChoice[gid])
                ? state.dedupKeepChoice[gid]
                : grp.keep_id);
          const rmIds = isAnom ? grp.items.map((x) => x.id) : grp.items.filter((x) => x.id !== keepId).map((x) => x.id);
          if (rmIds.length) {
            el.disabled = true;
            el.textContent = "清理中...";
            await executeDedupCleanup({
              mode: state.dedupMode,
              operations: [{ keep_id: keepId, remove_ids: rmIds }],
            });
          }
        }
      } else if (act === "dedup-batch-confirm") {
        openDedupBatchConfirmModal();
      } else if (act === "dedup-batch-exec") {
        el.disabled = true;
        el.textContent = "批量清理中...";
        closeModal();
        await executeDedupCleanup({
          mode: state.dedupMode,
          batch_kind: state.dedupQuery.kind,
          source_org: state.dedupQuery.source_org,
          confirm: true,
        });
      } else if (act === "upload-force-save") {
        if (state.pendingUploadPayload) {
          await submitUploadPayload({ ...state.pendingUploadPayload, force_duplicate: true }, el);
        }
      } else if (act === "set-mod-facet") {
        state.modQuery.facet = el.dataset.facet;
        state.modQuery.group = "";
        state.modQuery.page = 1;
        state.activeKpId = null;
        loadModules();
      } else if (act === "set-mod-group") {
        state.modQuery.group = el.dataset.group || "";
        state.modQuery.page = 1;
        state.activeKpId = null;
        loadModules();
      } else if (act === "mod-page") {
        state.modQuery.page = Math.max(1, Number(el.dataset.page));
        state.activeKpId = null;
        loadModules().then(() => {
          const anchor = $("#modResultsHost") || $("#modFilterBar");
          if (anchor) anchor.scrollIntoView({ behavior: "instant", block: "start" });
          else window.scrollTo({ top: 0, behavior: "instant" });
        });
      } else if (act === "set-kp-mode") {
        setKpSpotlightMode(el.dataset.mode === "focus" ? "focus" : "normal");
      } else if (act === "toggle-kp-spotlight") {
        toggleKpSpotlight();
      } else if (act === "kp-spotlight-prev") {
        stepKpSpotlight(-1);
      } else if (act === "kp-spotlight-next") {
        stepKpSpotlight(1);
      } else if (act === "kp-spotlight-pause") {
        setKpSpotlightMode("normal");
      } else if (act === "learn-this-module") {
        await startPack({ facet: state.modQuery.facet, module_group: state.modQuery.group, mode: "smart" });
      } else if (act === "start-group-quiz") {
        const ids = (state.modData && Array.isArray(state.modData.items))
          ? state.modData.items.slice(0, 25).map((x) => x.id)
          : [];
        await openQuizSession({
          title: `随堂小测 · 当前页（${ids.length || 25} 题）`,
          kp_ids: ids.length ? ids : undefined,
          facet: state.modQuery.facet,
          group: state.modQuery.group,
          size: 25,
          mode: "mixed",
        });
      } else if (act === "start-learned-quiz") {
        const ids = state.recentLearnedIds.slice(0, 25);
        if (!ids.length) {
          showToast("先点「✓ 标为已学」积累要测的知识点");
          return;
        }
        await openQuizSession({
          title: `刚学过的知识点小测（${ids.length} 题）`,
          kp_ids: ids,
          size: ids.length,
          mode: "mixed",
          clearRecentOnFinish: true,
        });
      } else if (act === "clear-recent-learned") {
        state.recentLearnedIds = [];
        renderQuizBatchBanner();
      } else if (act === "quiz-single-kp") {
        const kpId = Number(el.dataset.kpId || 0);
        const title = el.dataset.title || "当前知识点";
        if (!kpId) return;
        await openQuizSession({
          title: `单点即练 · ${title}`,
          kp_ids: [kpId],
          size: 1,
          mode: "mixed",
        });
      } else if (act === "quiz-pick-opt") {
        handleQuizMcqPick(Number(el.dataset.optIdx));
      } else if (act === "quiz-check-fill") {
        handleQuizFillCheck();
      } else if (act === "quiz-reveal-fill") {
        handleQuizFillCheck(true);
      } else if (act === "quiz-next") {
        if (!state.quiz) return;
        if (state.quiz.index + 1 < state.quiz.questions.length) {
          state.quiz.index += 1;
          renderQuizModal();
        } else {
          await finishQuizSession();
        }
      } else if (act === "quiz-retry-wrong") {
        if (!state.quiz) return;
        const wrongIds = state.quiz.answers.filter((a) => !a.correct).map((a) => a.kp_id);
        if (!wrongIds.length) return;
        await openQuizSession({
          title: `错题再练（${wrongIds.length} 题）`,
          kp_ids: wrongIds,
          size: wrongIds.length,
          mode: "mixed",
        });
      } else if (act === "src-page") {
        state.srcQuery.page = Math.max(1, Number(el.dataset.page));
        loadSources().then(() => {
          const anchor = $("#viewLibrary") || document.body;
          if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: "instant", block: "start" });
          else window.scrollTo({ top: 0, behavior: "instant" });
        });
      } else if (act === "set-src-org") {
        // 切换左侧一级来源/机构区域时，同步清空右侧下级筛选（资料类型/年份），但保持当前学段强制隔离
        state.srcQuery.source_org = el.dataset.org || "";
        state.srcQuery.doc_type = "";
        state.srcQuery.exam_year = "";
        state.srcQuery.stage = activeStage();
        state.srcQuery.source_id = "";
        state.srcQuery.page = 1;
        loadSources();
      } else if (act === "set-src-int") {
        state.srcQuery.is_integrated = el.dataset.val || "";
        state.srcQuery.page = 1;
        loadSources();
      } else if (act === "rate-source") {
        const sid = Number(el.dataset.id || 0);
        const rating = Number(el.dataset.rating || 0);
        if (sid > 0) {
          try {
            const res = await api("/api/sources/rate", {
              method: "POST",
              body: { source_id: sid, star_rating: rating },
            });
            const newStar = Number(res.star_rating || 0);
            document.querySelectorAll(`.star-picker[data-star-sid="${sid}"]`).forEach((wrap) => {
              const isCompact = wrap.classList.contains("is-compact");
              wrap.outerHTML = renderStarPickerHtml(sid, newStar, isCompact);
            });
            if (state.srcData && Array.isArray(state.srcData.items)) {
              const row = state.srcData.items.find((x) => x.id === sid);
              if (row) row.star_rating = newStar;
            }
            if (newStar === 5 && res.verified_readable) {
              showToast("已评为 5★ 核心精选（已验证在线结构化可读）");
            } else {
              showToast(newStar > 0 ? `已评为 ${newStar}★ 高质量资料` : "已清除该资料星级");
            }
            if (state.tab === "library" && state.libSub === "sources") {
              loadSources();
            }
          } catch (err) {
            showToast(err.message, 4800);
          }
        }
      } else if (act === "batch-rate-sources") {
        const rating = Number(el.dataset.rating || 0);
        const total = state.srcData ? Number(state.srcData.total || 0) : 0;
        if (!canBatchRateSources() || total <= 0 || total > 200) return;
        const labelText = rating > 0 ? `${rating}★` : "清空星级";
        const q = state.srcQuery;
        const conds = [];
        if (q.stage) conds.push(`学段：${q.stage === "junior" ? "初中/中考" : "高中/高考"}`);
        if (q.source_org) conds.push(`来源：${q.source_org}`);
        if (q.doc_type) conds.push(`类型：${q.doc_type}`);
        if (q.exam_year) conds.push(`年份：${q.exam_year}`);
        if (q.min_stars) conds.push(`星级：≥${q.min_stars}★`);
        if (q.is_integrated === "1") conds.push("已整合");
        if (q.is_integrated === "0") conds.push("待整合");
        if ((q.q || "").trim()) conds.push(`关键词：${q.q.trim()}`);
        openModal(`
          <div class="modal-head">
            <h3>确认批量修改资料星级</h3>
            <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:14px;line-height:1.6">
            <p style="margin:0">即将把当前筛选命中的 <strong>${total}</strong> 份资料统一设为 <strong>${esc(labelText)}</strong>。</p>
            <div style="padding:10px 12px;border-radius:var(--radius-md);background:var(--secondary);font-size:12.5px;color:var(--muted-foreground)">
              筛选条件：${esc(conds.join(" · ") || "当前条件")}
              ${rating === 5 ? "<br />设为 5★ 时后台将逐份验证在线结构化可读性，不可读文档会自动跳过并汇报。" : ""}
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
              <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
              <button class="btn btn-primary" id="confirmBatchRateBtn" data-action="confirm-batch-rate" data-rating="${rating}" type="button">确认设为 ${esc(labelText)}</button>
            </div>
          </div>
        `, false);
      } else if (act === "confirm-batch-rate") {
        const rating = Number(el.dataset.rating || 0);
        const btn = $("#confirmBatchRateBtn");
        if (btn) {
          btn.disabled = true;
          btn.textContent = rating === 5 ? "正在逐份校验可读性并打星…" : "正在保存…";
        }
        try {
          const q = state.srcQuery;
          const res = await api("/api/sources/rate_batch", {
            method: "POST",
            body: {
              star_rating: rating,
              stage: q.stage || "",
              source_org: q.source_org || "",
              doc_type: q.doc_type || "",
              exam_year: q.exam_year || "",
              is_integrated: q.is_integrated || "",
              min_stars: q.min_stars || "",
              source_id: q.source_id || "",
              q: (q.q || "").trim(),
            },
          });
          closeModal();
          const skipN = Number(res.skipped_count || 0);
          const lbl = rating > 0 ? `${rating}★` : "未评级";
          if (skipN > 0) {
            showToast(`已将 ${res.updated} 份资料设为 ${lbl}；${skipN} 份因未通过 5★ 可读检查已跳过`, 5200);
          } else {
            showToast(`批量完成：已将 ${res.updated} 份资料设为 ${lbl}`, 3800);
          }
          await loadSources();
        } catch (err) {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "重试";
          }
          showToast(err.message, 4800);
        }
      } else if (act === "locate-in-sources") {
        const sid = Number(el.dataset.id || 0);
        const org = el.dataset.org || "";
        closeModal();
        if (state.focusMode) closeFocusOverlay(false);
        state.libSub = "sources";
        state.srcQuery = {
          source_org: org,
          doc_type: "",
          exam_year: "",
          stage: activeStage(),
          is_integrated: "",
          min_stars: "",
          source_id: sid ? String(sid) : "",
          q: "",
          page: 1,
        };
        switchTab("library");
      } else if (act === "clear-src-filter") {
        const k = el.dataset.key;
        if (k && k !== "stage" && Object.prototype.hasOwnProperty.call(state.srcQuery, k)) {
          state.srcQuery[k] = "";
          state.srcQuery.page = 1;
          loadSources();
        }
      } else if (act === "reset-src-filters") {
        state.srcQuery = { source_org: "", doc_type: "", exam_year: "", stage: activeStage(), is_integrated: "", min_stars: isMobileContentPreset() ? "5" : "", source_id: "", q: "", page: 1 };
        loadSources();
      } else if (act === "open-kp") {
        await openKpModal(Number(el.dataset.kpId));
      } else if (act === "select-reading") {
        const kpId = Number(el.dataset.kpId);
        if (kpId) activateReadingItem(kpId);
      } else if (act === "quick-mark-kp") {
        const kpId = Number(el.dataset.kpId || 0);
        const mode = el.dataset.mode || "learned";
        if (!kpId) return;
        try {
          const res = await api("/api/kp/mark", {
            method: "POST",
            body: { profile_id: activePid(), kp_id: kpId, mode },
          });
          // 同步更新本地列表项状态并立即刷新当前模块与后台进度缓存
          if (state.modData && Array.isArray(state.modData.items)) {
            const target = state.modData.items.find((x) => x.id === kpId);
            if (target) {
              target.box = res.box;
              target.needs_focus = res.needs_focus;
            }
          }
          if (mode === "learned") {
            if (!state.recentLearnedIds.includes(kpId)) state.recentLearnedIds.push(kpId);
          } else if (mode === "unlearn") {
            state.recentLearnedIds = state.recentLearnedIds.filter((x) => x !== kpId);
          }
          // 聚光专注模式下，标为已学后自动推进到下一条未学（或紧邻下一条）知识点，保持专注学习流
          let advancedToId = null;
          if (mode === "learned" && state.kpSpotlightEnabled && state.modData && Array.isArray(state.modData.items)) {
            const items = state.modData.items;
            const curIdx = items.findIndex((x) => x.id === kpId);
            if (curIdx >= 0) {
              const nextUnseen = items.slice(curIdx + 1).find((x) => Number(x.box) < 0);
              const nextItem = nextUnseen || items[curIdx + 1] || null;
              if (nextItem) {
                state.activeKpId = nextItem.id;
                advancedToId = nextItem.id;
              }
            }
          }
          renderModulesPanel();
          if (advancedToId != null) {
            requestAnimationFrame(() => scrollKpCardIntoView(advancedToId));
          }
          refreshBoot();
          if (mode === "learned" && state.recentLearnedIds.length === 25) {
            showToast("本组已学满 25 个知识点！点击上方「开测这 25 个」检验掌握度");
          } else {
            showToast(mode === "learned" ? `已标为已学（待测 ${state.recentLearnedIds.length}/25）` : mode === "focus" ? "已加入重点巩固池" : "已恢复为未学");
          }
        } catch (err) {
          showToast(err.message || "标记失败");
        }
      } else if (act === "quick-pen") {
        const pen = el.dataset.pen || "yellow";
        await saveAnnotation(pen, {
          text: el.dataset.title,
          kp_id: Number(el.dataset.kpId),
          context_title: el.dataset.title,
          note: "",
        });
        if (state.tab === "library" && state.libSub === "modules") {
          loadModules();
        }
      } else if (act === "submit-kp-ann") {
        const pen = $("#modalAnnPen").value;
        const note = ($("#modalAnnNote").value || "").trim();
        await saveAnnotation(pen, {
          text: el.dataset.title,
          kp_id: Number(el.dataset.kpId),
          context_title: el.dataset.title,
          note,
        });
        await openKpModal(Number(el.dataset.kpId));
      } else if (act === "del-ann") {
        await api("/api/annotations/delete", {
          method: "POST",
          body: { profile_id: activePid(), id: Number(el.dataset.id) },
        });
        showToast("已删除该条标注");
        loadAnnotations();
      } else if (act === "preview-source") {
        await openSourcePreview(Number(el.dataset.id));
      } else if (act === "preview-source-raw") {
        await openSourcePreview(Number(el.dataset.id), { raw: true });
      } else if (act === "tr-toggle-ans") {
        const box = el.closest(".tr-ans-box");
        if (box) {
          const masked = box.classList.toggle("is-masked");
          el.textContent = masked ? "显示译文" : "遮挡自测";
        }
      } else if (act === "open-local-source") {
        try {
          await api("/api/sources/open", { method: "POST", body: { source_id: Number(el.dataset.id) } });
          showToast("已调用本机软件打开原文件");
        } catch (err) {
          showToast(err.message);
        }
      } else if (act === "integrate-source") {
        el.disabled = true;
        const origText = el.textContent;
        el.textContent = "拆解整合中...";
        try {
          const res = await api("/api/sources/integrate", {
            method: "POST",
            body: { source_id: Number(el.dataset.id) },
          });
          const r = res.result || {};
          showToast(`整合完成：新增 ${r.new_kp_count || 0} 条，合并对齐已有 ${r.merged_kp_count || 0} 条`);
          await loadBootstrap();
        } catch (err) {
          showToast(err.message);
        } finally {
          el.disabled = false;
          el.textContent = origText;
        }
      } else if (act === "open-upload-modal") {
        openUploadModal();
      } else if (act === "upload-precheck") {
        await runUploadPrecheck();
      } else if (act === "open-mobile-connect") {
        await openMobileConnectModal();
        const urlInp = $("#mobileSyncUrl");
        if (urlInp) {
          urlInp.addEventListener("click", () => {
            urlInp.select();
            if (urlInp.setSelectionRange) urlInp.setSelectionRange(0, urlInp.value.length);
          });
        }
      } else if (act === "copy-mobile-url") {
        const urlInp = $("#mobileSyncUrl");
        const u = (urlInp && urlInp.value) || el.dataset.url || "";
        const copied = await copyTextRobust(u, urlInp);
        if (copied) {
          const origTxt = el.dataset.origLabel || el.textContent;
          el.dataset.origLabel = origTxt;
          el.textContent = "已复制 ✓";
          showToast("已复制手机同步地址");
          setTimeout(() => {
            if (el.isConnected) el.textContent = el.dataset.origLabel || "复制地址";
          }, 1800);
        } else {
          showToast("已全选地址，请按 Ctrl+C / ⌘+C 复制", 3600);
        }
      } else if (act === "locked-source-tip") {
        const orgName = el.dataset.org || "";
        const msg = orgName
          ? `该原件属于「${orgName}」，当前账号分区未开放原件预览；如需查看原件请由超级管理员在「账号与分区」中勾选该分区`
          : "当前账号分区暂未开放该原件预览（已整合考点可正常学习）";
        showToast(msg, 4000);
      } else if (act === "font-dec") {
        applyFontScale(currentFontScale() - FONT_STEP, true);
      } else if (act === "font-inc") {
        applyFontScale(currentFontScale() + FONT_STEP, true);
      } else if (act === "font-reset") {
        applyFontScale(calcAutoFontScale(), false);
      } else if (act === "scroll-to-head") {
        const anchor = (state.tab === "library" && state.libSub === "modules")
          ? ($("#modFilterBar") || $("#viewLibrary"))
          : (state.tab === "library" && state.libSub === "sources")
            ? $("#viewLibrary")
            : null;
        if (anchor && anchor.scrollIntoView) {
          anchor.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else if (act === "open-hero-banner-modal") {
        state.profileMenuOpen = false;
        const pm = $("#profileMenu");
        if (pm) pm.classList.add("hidden");
        const pb = $("#profileBtn");
        if (pb) pb.setAttribute("aria-expanded", "false");
        openHeroBannerModal();
      } else if (act === "pick-hero-slogan") {
        const inp = $("#hbSloganInput");
        if (inp) {
          inp.value = (el.dataset.slogan || "").slice(0, 32);
          updateHeroModalPreview();
          inp.focus();
        }
      } else if (act === "clear-hero-slogan") {
        const inp = $("#hbSloganInput");
        if (inp) {
          inp.value = "";
          updateHeroModalPreview();
        }
      } else if (act === "mobile-nav") {
        const mtab = el.dataset.mtab || "today";
        if (mtab === "today") {
          switchTab("today");
        } else if (mtab === "progress") {
          switchTab("progress");
        } else if (mtab === "modules") {
          state.libSub = "modules";
          switchTab("library");
        } else if (mtab === "sources") {
          state.libSub = "sources";
          if (isMobileContentPreset() && !state.srcQuery.min_stars) {
            state.srcQuery.min_stars = "5";
            state.srcQuery.source_org = "";
          }
          switchTab("library");
        }
        syncMobileTabbarActive();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    // 表单提交委托
    document.addEventListener("submit", async (e) => {
      if (e.target.id === "profileForm") {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api("/api/profiles", {
            method: "POST",
            body: {
              id: fd.get("id") || "",
              name: fd.get("name"),
              avatar_color: fd.get("avatar_color") || "#2b6cb0",
              stage: fd.get("stage"),
              grade: fd.get("grade"),
              daily_minutes: Number(fd.get("daily_minutes") || 15),
              micro_pack_size: Number(fd.get("micro_pack_size") || 8),
            },
          });
          resetProfileScopedState();
          await loadBootstrap(res.profile_id);
          showToast("孩子档案已保存");
        } catch (err) {
          showToast(err.message);
        }
      } else if (e.target.id === "heroBannerForm") {
        e.preventDefault();
        const fd = new FormData(e.target);
        const saveBtn = $("#hbSaveBtn");
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = "保存中…";
        }
        try {
          const res = await api("/api/profiles/banner", {
            method: "POST",
            body: {
              profile_id: activePid(),
              hero_theme: String(fd.get("hero_theme") || "kunpeng"),
              hero_layout: String(fd.get("hero_layout") || "banner"),
              hero_slogan: String(fd.get("hero_slogan") || "").trim().slice(0, 32),
            },
          });
          if (state.boot && state.boot.active_profile) {
            state.boot.active_profile.hero_theme = res.hero_theme;
            state.boot.active_profile.hero_layout = res.hero_layout;
            state.boot.active_profile.hero_slogan = res.hero_slogan;
            if (Array.isArray(state.boot.profiles)) {
              const found = state.boot.profiles.find((p) => p.id === res.profile_id);
              if (found) {
                found.hero_theme = res.hero_theme;
                found.hero_layout = res.hero_layout;
                found.hero_slogan = res.hero_slogan;
              }
            }
          }
          const inProfilePage = Boolean($("#secHeroBannerSection"));
          if (!inProfilePage) {
            closeModal();
          } else if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = "保存表头设置";
          }
          renderTopbar();
          if (state.tab === "today") renderToday();
          showToast("个性表头已保存，电脑与手机端实时同步");
        } catch (err) {
          showToast(err.message || "保存个性表头失败");
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = "保存表头设置";
          }
        }
      } else if (e.target.id === "uploadForm") {
        e.preventDefault();
        const btn = $("#upSubmitBtn");
        const built = await buildUploadPayloadFromForm(e.target).catch(() => ({ error: "读取本地文件失败" }));
        if (built.error) {
          showToast(built.error);
          return;
        }
        await submitUploadPayload(built.payload, btn);
      }
    });

    // 筛选下拉框与搜索框委托（含中文输入法组合态保护）
    let searchTimer = null;
    const scheduleSearch = (id, val) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        if (id === "modSearchInput") {
          state.modQuery.q = val.trim();
          state.modQuery.page = 1;
          loadModules();
        } else if (id === "srcSearchInput") {
          state.srcQuery.q = val.trim();
          state.srcQuery.page = 1;
          loadSources();
        } else if (id === "dedupSearchInput") {
          state.dedupQuery.q = val.trim();
          state.dedupQuery.page = 1;
          loadDedup();
        } else if (id === "g3SearchInput") {
          activeGaosanState.q = val;
          const kwBadge = $("#g3CollapsedKw");
          if (kwBadge) {
            const trimmed = val.trim();
            kwBadge.textContent = trimmed ? `搜：${trimmed}` : "";
            kwBadge.classList.toggle("hidden", !trimmed);
          }
          if (activeGaosanBook) {
            const tmp = document.createElement("div");
            tmp.innerHTML = renderGaosanBookHtml(activeGaosanBook);
            const nextBody = tmp.querySelector("#g3ContentHost");
            const curBody = $("#g3ContentHost");
            if (nextBody && curBody) curBody.innerHTML = nextBody.innerHTML;
          }
        }
      }, 240);
    };

    document.addEventListener("compositionstart", (e) => {
      if (e.target && (e.target.id === "modSearchInput" || e.target.id === "srcSearchInput" || e.target.id === "dedupSearchInput" || e.target.id === "g3SearchInput")) {
        state.isComposingSearch = true;
      }
    });
    document.addEventListener("compositionend", (e) => {
      if (e.target && (e.target.id === "modSearchInput" || e.target.id === "srcSearchInput" || e.target.id === "dedupSearchInput" || e.target.id === "g3SearchInput")) {
        state.isComposingSearch = false;
        scheduleSearch(e.target.id, e.target.value);
      }
    });

    document.addEventListener("change", (e) => {
      const id = e.target.id;
      if (id === "modGroupSel") { state.modQuery.group = e.target.value; state.modQuery.page = 1; loadModules(); }
      else if (id === "modStateSel") { state.modQuery.state = e.target.value; state.modQuery.page = 1; loadModules(); }
      else if (id === "srcOrgSel") { state.srcQuery.source_org = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "srcStageSel") { state.srcQuery.stage = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "srcTypeSel") { state.srcQuery.doc_type = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "srcYearSel") { state.srcQuery.exam_year = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "srcStarSel") { state.srcQuery.min_stars = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "srcIntSel") { state.srcQuery.is_integrated = e.target.value; state.srcQuery.page = 1; loadSources(); }
      else if (id === "dedupOrgSel") { state.dedupQuery.source_org = e.target.value; state.dedupQuery.page = 1; loadDedup(); }
      else if (id === "sbUnitQuickSel") {
        const idx = Number(e.target.value || 0);
        const host = $("#docReaderRoot");
        if (host && activeStructuredBook) {
          host.innerHTML = renderStructuredBookHtml(activeStructuredBook, activeStructuredShowAns, idx);
          syncCustomSelects(host);
          host.scrollTop = 0;
        }
      }
      else if (id === "upFile" && e.target.files && e.target.files[0]) {
        const upName = $("#upName");
        if (upName && !upName.value.trim()) upName.value = e.target.files[0].name;
        runUploadPrecheck();
      }
      else if (e.target && e.target.closest && e.target.closest("#heroBannerForm")) {
        updateHeroModalPreview();
      }
      if (e.target && e.target.tagName === "SELECT" && e.target.classList.contains("select")) {
        syncCustomSelectTrigger(e.target);
      }
    });

    document.addEventListener("input", (e) => {
      const id = e.target.id;
      if (id === "hbSloganInput") {
        updateHeroModalPreview();
        return;
      }
      if (state.isComposingSearch) return;
      if (id === "modSearchInput" || id === "srcSearchInput" || id === "dedupSearchInput" || id === "g3SearchInput") {
        scheduleSearch(id, e.target.value);
      }
    });

    // 专注微卡键盘快捷键 + 全局字号快捷调节（Alt+= / Alt+- / Alt+0）+ 手机连接弹窗 Ctrl+C 快捷复制
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "c" || e.key === "C")) {
        const urlInp = $("#mobileSyncUrl");
        const modalOpen = urlInp && $("#modalBackdrop") && !$("#modalBackdrop").classList.contains("hidden");
        if (modalOpen) {
          const selText = window.getSelection ? String(window.getSelection()).trim() : "";
          const activeEl = document.activeElement;
          const isEditingOther = activeEl && activeEl !== urlInp && ["INPUT", "TEXTAREA"].includes(activeEl.tagName);
          if (!isEditingOther && (!selText || activeEl === urlInp)) {
            e.preventDefault();
            copyTextRobust(urlInp.value, urlInp).then((ok) => {
              showToast(ok ? "已复制手机同步地址" : "已全选地址，请重试 Ctrl+C");
            });
            return;
          }
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          applyFontScale(currentFontScale() + FONT_STEP, true);
          return;
        }
        if (e.key === "-") {
          e.preventDefault();
          applyFontScale(currentFontScale() - FONT_STEP, true);
          return;
        }
        if (e.key === "0") {
          e.preventDefault();
          applyFontScale(calcAutoFontScale(), false);
          return;
        }
      }

      const tag = (e.target && e.target.tagName) || "";
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

      if (e.key === "Escape") {
        if (cselectActive.selectEl) {
          const prevTrig = cselectActive.triggerEl;
          closeCustomSelectMenu();
          if (prevTrig) prevTrig.focus();
          return;
        }
        const dictPop = $("#dictPopover");
        if (dictPop && !dictPop.classList.contains("hidden")) {
          hideDictPopover();
          return;
        }
        if (!$("#modalBackdrop").classList.contains("hidden")) closeModal();
        else if (state.focusMode === "pack") {
          const btn = document.querySelector("[data-action='pause-focus']");
          if (btn) btn.click();
        } else if (state.focusMode === "blitz") {
          closeFocusOverlay(true);
        } else if (document.body.classList.contains("has-kp-spotlight")) {
          setKpSpotlightMode("normal");
        }
        return;
      }
      // 列表聚光键盘 ↑ / ↓ 快捷切条（仅当无弹窗、无微卡且非输入状态时）
      if (
        (e.key === "ArrowDown" || e.key === "ArrowUp") &&
        !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
        !state.focusMode &&
        $("#modalBackdrop").classList.contains("hidden") &&
        !cselectActive.selectEl &&
        state.kpSpotlightEnabled &&
        isKpSpotlightContext() &&
        document.body.classList.contains("has-kp-spotlight")
      ) {
        e.preventDefault();
        stepKpSpotlight(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (state.focusMode === "blitz" && state.blitz && !state.blitz.finished && !state.blitz.locked) {
        if (["1", "2", "3", "4"].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const q = state.blitz.questions[state.blitz.index];
          if (q && q.choices && idx < q.choices.length) {
            e.preventDefault();
            pickBlitzChoice(idx);
          }
        }
        return;
      }
      if (state.focusMode !== "pack" || state.packJustDone) return;
      if (e.code === "Space" && !state.cardRevealed) {
        e.preventDefault();
        state.cardRevealed = true;
        renderFocusOverlay();
      } else if (state.cardRevealed && ["1", "2", "3"].includes(e.key)) {
        e.preventDefault();
        answerCurrentCard(Number(e.key));
      }
    });
  }

  // ── 全站纯 DOM 自定义下拉选择器（替代系统原生弹窗，桌面浏览器与 IDE 实时预览均稳定可用） ──
  const cselectActive = { selectEl: null, triggerEl: null };

  function ensureCustomSelectMenu() {
    let menu = $("#cselectMenu");
    if (!menu) {
      menu = document.createElement("div");
      menu.id = "cselectMenu";
      menu.className = "cselect-menu hidden";
      menu.setAttribute("role", "listbox");
      document.body.appendChild(menu);
    }
    return menu;
  }

  function closeCustomSelectMenu() {
    const menu = $("#cselectMenu");
    if (menu) {
      menu.classList.add("hidden");
      menu.innerHTML = "";
    }
    if (cselectActive.triggerEl) {
      cselectActive.triggerEl.classList.remove("open");
      cselectActive.triggerEl.setAttribute("aria-expanded", "false");
    }
    cselectActive.selectEl = null;
    cselectActive.triggerEl = null;
  }

  function syncCustomSelectTrigger(sel) {
    if (!sel) return;
    const wrap = sel.closest(".cselect-wrap");
    const trig = wrap ? wrap.querySelector(".cselect-trigger") : null;
    if (!trig) return;
    const opt = sel.options[sel.selectedIndex] || sel.options[0];
    const lbl = trig.querySelector(".cselect-label");
    if (lbl) lbl.textContent = opt ? opt.textContent : "";
    // 只有包含「全部/空值」占位项的筛选框，在选中具体项时高亮 .is-filtered
    const hasEmptyOpt = Array.from(sel.options).some((o) => o.value === "");
    trig.classList.toggle("is-filtered", hasEmptyOpt && sel.value !== "");
    if (sel.getAttribute("aria-label")) {
      trig.setAttribute("aria-label", sel.getAttribute("aria-label"));
    }
  }

  function enhanceOneSelect(sel) {
    if (!sel || sel.dataset.cselectReady === "1") {
      syncCustomSelectTrigger(sel);
      return;
    }
    sel.dataset.cselectReady = "1";
    const wrap = document.createElement("span");
    wrap.className = "cselect-wrap";
    if (sel.id) wrap.dataset.cselectFor = sel.id;
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add("cselect-native");
    sel.setAttribute("tabindex", "-1");
    sel.setAttribute("aria-hidden", "true");

    const trig = document.createElement("button");
    trig.type = "button";
    trig.className = "cselect-trigger";
    trig.setAttribute("role", "combobox");
    trig.setAttribute("aria-haspopup", "listbox");
    trig.setAttribute("aria-expanded", "false");
    if (sel.id) trig.dataset.forSelect = sel.id;
    trig.innerHTML = `
      <span class="cselect-label"></span>
      <svg class="cselect-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
    `;
    wrap.appendChild(trig);
    syncCustomSelectTrigger(sel);
  }

  function syncCustomSelects(root) {
    const scope = root || document;
    scope.querySelectorAll("select.select").forEach((sel) => enhanceOneSelect(sel));
  }

  function openCustomSelectMenu(sel, trig) {
    if (!sel || !trig) return;
    if (cselectActive.selectEl === sel) {
      closeCustomSelectMenu();
      return;
    }
    closeCustomSelectMenu();
    hideDictPopover();

    const menu = ensureCustomSelectMenu();
    const curVal = sel.value;
    const opts = Array.from(sel.options);
    if (!opts.length) return;

    menu.innerHTML = opts.map((o, idx) => {
      const isSel = o.value === curVal;
      return `
        <button
          type="button"
          class="cselect-opt ${isSel ? "selected" : ""}"
          role="option"
          aria-selected="${isSel ? "true" : "false"}"
          data-opt-idx="${idx}"
        >
          <span class="cselect-opt-text">${esc(o.textContent || "")}</span>
          <svg class="cselect-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
      `;
    }).join("");

    cselectActive.selectEl = sel;
    cselectActive.triggerEl = trig;
    trig.classList.add("open");
    trig.setAttribute("aria-expanded", "true");

    // 先不可见测量尺寸，再定位，彻底规避视口边缘裁切与父容器 overflow 裁剪
    menu.style.visibility = "hidden";
    menu.classList.remove("hidden");
    const rect = trig.getBoundingClientRect();
    const minW = Math.max(rect.width, 168);
    const maxW = Math.min(380, window.innerWidth - 20);
    menu.style.minWidth = `${Math.min(minW, maxW)}px`;
    menu.style.maxWidth = `${maxW}px`;
    const menuRect = menu.getBoundingClientRect();
    const menuW = Math.min(Math.max(menuRect.width, minW), maxW);
    const menuH = Math.min(menuRect.height, 290);
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - menuW - 10));
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const top = (spaceBelow >= Math.min(menuH, 180) || spaceBelow >= spaceAbove)
      ? Math.min(rect.bottom + 6, Math.max(10, window.innerHeight - menuH - 10))
      : Math.max(10, rect.top - menuH - 6);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.visibility = "visible";

    const selOpt = menu.querySelector(".cselect-opt.selected");
    if (selOpt && selOpt.scrollIntoView) {
      selOpt.scrollIntoView({ block: "nearest" });
    }
  }

  function applyCustomSelectIndex(idx) {
    const sel = cselectActive.selectEl;
    const trig = cselectActive.triggerEl;
    if (!sel) return;
    const opt = sel.options[idx];
    if (!opt) return;
    const changed = sel.value !== opt.value;
    sel.selectedIndex = idx;
    sel.value = opt.value;
    syncCustomSelectTrigger(sel);
    closeCustomSelectMenu();
    if (trig) trig.focus();
    if (changed) {
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function bindCustomSelectEvents() {
    document.addEventListener("click", (e) => {
      const menu = $("#cselectMenu");
      const optBtn = menu && menu.contains(e.target) ? e.target.closest(".cselect-opt") : null;
      if (optBtn) {
        e.stopPropagation();
        applyCustomSelectIndex(Number(optBtn.dataset.optIdx));
        return;
      }
      const trig = e.target.closest(".cselect-trigger");
      if (trig) {
        e.stopPropagation();
        const wrap = trig.closest(".cselect-wrap");
        const sel = wrap ? wrap.querySelector("select.select") : null;
        openCustomSelectMenu(sel, trig);
        return;
      }
      // 点击 .src-field 的文字标签（如「学段 / 资料类型 / 年份」）同样顺手展开下拉
      const fieldBox = e.target.closest(".src-field");
      if (fieldBox) {
        const innerTrig = fieldBox.querySelector(".cselect-trigger");
        const innerSel = fieldBox.querySelector("select.select");
        if (innerTrig && innerSel) {
          e.stopPropagation();
          openCustomSelectMenu(innerSel, innerTrig);
          return;
        }
      }
      if (cselectActive.selectEl && (!menu || !menu.contains(e.target))) {
        closeCustomSelectMenu();
      }
    });

    document.addEventListener("keydown", (e) => {
      const trig = e.target && e.target.closest ? e.target.closest(".cselect-trigger") : null;
      if (trig && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const wrap = trig.closest(".cselect-wrap");
        const sel = wrap ? wrap.querySelector("select.select") : null;
        if (cselectActive.selectEl !== sel) openCustomSelectMenu(sel, trig);
        const menu = $("#cselectMenu");
        const first = menu && (menu.querySelector(".cselect-opt.selected") || menu.querySelector(".cselect-opt"));
        if (first) first.focus();
        return;
      }
      if (cselectActive.selectEl && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const menu = $("#cselectMenu");
        const opts = menu ? Array.from(menu.querySelectorAll(".cselect-opt")) : [];
        if (!opts.length) return;
        e.preventDefault();
        const curIdx = opts.indexOf(document.activeElement);
        const nextIdx = e.key === "ArrowDown"
          ? (curIdx < 0 ? 0 : (curIdx + 1) % opts.length)
          : (curIdx <= 0 ? opts.length - 1 : curIdx - 1);
        opts[nextIdx].focus();
      }
    });

    window.addEventListener("resize", () => {
      if (cselectActive.selectEl) closeCustomSelectMenu();
    });
    window.addEventListener("scroll", (e) => {
      const y = window.scrollY;
      const topBtn = $("#backToHeadBtn");
      if (topBtn) {
        topBtn.classList.toggle("hidden", y < 220);
      }
      const menu = $("#cselectMenu");
      if (cselectActive.selectEl && e.target !== menu && (!menu || !menu.contains(e.target))) {
        closeCustomSelectMenu();
      }
    }, true);
  }

  async function init() {
    initTheme();
    syncMobileBodyClass();
    initFontScale();
    bindCustomSelectEvents();
    bindEvents();

    if (window.ZXAuth && window.ZXAuth.initBridge) {
      window.ZXAuth.initBridge({
        api,
        showToast,
        openModal,
        closeModal,
        copyText: copyTextRobust,
        syncCustomSelects,
        getAccount: () => currentAccount(),
        renderHeroBannerSectionHtml: () => renderHeroBannerSectionHtml(state.boot && state.boot.active_profile),
        syncHeroBannerPreview: () => updateHeroModalPreview(),
        async onAuthenticated(account, csrfToken, preloadedBoot) {
          closeModal();
          closeCustomSelectMenu();
          state.account = account || null;
          state.csrfToken = csrfToken || "";
          state.boot = null;
          state.tab = "today";
          state.libSub = "modules";
          resetProfileScopedState();
          syncViewVisibility();
          if (preloadedBoot && preloadedBoot.ok && preloadedBoot.active_profile) {
            applyBootstrapData(preloadedBoot);
          } else {
            await loadBootstrap("");
          }
        },
        onAccountUpdated(account, csrfToken) {
          if (account) state.account = account;
          if (csrfToken) state.csrfToken = csrfToken;
          if (state.boot && account) state.boot.account = account;
          renderTopbar();
          if (state.tab === "today") renderToday();
        },
        onLoggedOut() {
          closeModal();
          clearAllSensitiveSessionState();
        },
      });
      await window.ZXAuth.checkAuthAndBoot();
      return;
    }

    try {
      await loadBootstrap();
    } catch (e) {
      $("#viewToday").innerHTML = `<div class="panel card-pad" style="max-width:600px;margin:40px auto">加载失败：${esc(e.message)}</div>`;
    }
  }

  // ── 全局英文「点词即译」浮卡（资料预览 / 阅读 / 完形 / 语篇 / 长句通用） ──
  const dictCache = new Map();

  function hideDictPopover() {
    const pop = $("#dictPopover");
    if (pop) pop.classList.add("hidden");
  }

  function extractEnglishWordAtPoint(x, y) {
    let range = null;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(x, y);
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(x, y);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
      }
    }
    if (!range || !range.startContainer || range.startContainer.nodeType !== Node.TEXT_NODE) return "";
    const text = range.startContainer.textContent || "";
    const offset = range.startOffset;
    if (!text) return "";
    const isWordChar = (ch) => /[A-Za-z'\u2018\u2019\-]/.test(ch);
    let idx = offset;
    if (idx >= text.length || !isWordChar(text[idx])) {
      if (idx > 0 && isWordChar(text[idx - 1])) idx -= 1;
      else return "";
    }
    // 连续两个及以上连字符视为破折号（如 two---the），不跨越拼成怪词
    const isDashAt = (pos) => text[pos] === "-" && (text[pos - 1] === "-" || text[pos + 1] === "-");
    if (isDashAt(idx)) return "";
    let start = idx;
    let end = idx;
    while (start > 0 && isWordChar(text[start - 1]) && !isDashAt(start - 1)) start -= 1;
    while (end < text.length && isWordChar(text[end]) && !isDashAt(end)) end += 1;
    const raw = text
      .slice(start, end)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/^['\-]+|['\-]+$/g, "");
    if (!/^[A-Za-z][A-Za-z'\-]{1,30}$/.test(raw)) return "";
    return raw;
  }

  function positionDictPopover(x, y) {
    const pop = $("#dictPopover");
    if (!pop) return;
    const pw = Math.min(340, window.innerWidth - 20);
    const left = Math.max(10, Math.min(window.innerWidth - pw - 10, x - 36));
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(12, y + 14)}px`;
    requestAnimationFrame(() => {
      const rect = pop.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 10) {
        pop.style.top = `${Math.max(10, y - rect.height - 12)}px`;
      }
    });
  }

  async function showDictForWord(word, x, y) {
    const pop = $("#dictPopover");
    if (!pop) return;
    const seq = ++state.reqSeq.dict;
    const key = word.toLowerCase();
    pop.innerHTML = `<div class="dict-loading">正在查询 <strong>${esc(word)}</strong>…</div>`;
    pop.classList.remove("hidden");
    positionDictPopover(x, y);

    let data = dictCache.get(key);
    if (!data) {
      try {
        data = await api(`/api/dict?word=${encodeURIComponent(word)}`);
        if (data && data.found) {
          dictCache.set(key, data);
        }
      } catch (e) {
        if (seq !== state.reqSeq.dict) return;
        pop.innerHTML = `<div class="dict-empty">查询失败：${esc(e.message)}</div>`;
        return;
      }
    }
    if (seq !== state.reqSeq.dict) return;

    if (!data || !data.found) {
      pop.innerHTML = `
        <div class="dict-head">
          <div class="dict-word-row">
            <strong>${esc(word)}</strong>
            <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(word)}" type="button" title="朗读">读</button>
          </div>
          <button class="dict-close" type="button" aria-label="关闭">×</button>
        </div>
        <div class="dict-empty">未查到该词释义（可能是人名/缩略残片，可尝试点击原形词）。</div>
      `;
      positionDictPopover(x, y);
      return;
    }

    const vf = data.verb_forms;
    const rm = data.rare_meaning;
    const forms = Array.isArray(data.word_forms) ? data.word_forms : [];
    const examTags = Array.isArray(data.exam_tags) ? data.exam_tags : [];
    const inflections = Array.isArray(data.inflections) ? data.inflections : [];
    const srcLabel = data.source_label || (data.kp_id ? "考纲词库" : "扩展词典");
    const isCore = data.source === "core" || !!data.kp_id;
    const speakText = (data.source === "compound" ? word : (data.matched || word));

    pop.innerHTML = `
      <div class="dict-head">
        <div class="dict-word-row">
          <strong>${esc(data.query || word)}</strong>
          ${data.lemma ? `<span class="dict-lemma">原型 ${esc(data.lemma)}</span>` : ""}
          ${data.ipa ? `<span class="dict-ipa">${esc(data.ipa)}</span>` : ""}
          <button class="bi-speak-btn" data-action="speak-card" data-text="${esc(speakText)}" type="button" title="朗读">读</button>
        </div>
        <button class="dict-close" type="button" aria-label="关闭">×</button>
      </div>
      <div class="dict-meta-row">
        <span class="dict-src-pill ${isCore ? "is-core" : ""}">${esc(srcLabel)}</span>
        ${examTags.map((t) => `<span class="dict-exam-tag">${esc(t)}</span>`).join("")}
      </div>
      ${data.form_note ? `<div class="dict-form-note">${esc(data.form_note)}</div>` : ""}
      <div class="dict-meaning">${esc(data.summary)}</div>
      ${vf && (vf.past || vf.pp || vf.ing) ? `<div class="dict-extra"><span>时态变形：</span>${esc(vf.past || "-")} / ${esc(vf.pp || "-")} / ${esc(vf.ing || "-")}</div>` : ""}
      ${inflections.length ? `<div class="dict-extra"><span>词形变化：</span>${esc(inflections.join(" · "))}</div>` : ""}
      ${rm && rm.rare ? `<div class="dict-extra is-rare"><span>上海熟词僻义：</span>${esc(rm.rare)}</div>` : ""}
      ${forms.length ? `<div class="dict-extra"><span>派生词：</span>${forms.map((f) => `${esc(f.w)}(${esc(f.p || "")})`).join(" · ")}</div>` : ""}
    `;
    positionDictPopover(x, y);
  }

  function bindDictClickLookup() {
    document.addEventListener("click", (e) => {
      const pop = $("#dictPopover");
      if (pop && pop.contains(e.target)) {
        if (e.target.closest(".dict-close")) hideDictPopover();
        return;
      }
      if (e.target.closest("button, a, input, select, textarea, summary, .pen-popover, .doc-ans-mask, .sb-ans-mask, .doc-cell-mask, .cselect-trigger, .cselect-menu, .cselect-opt")) {
        hideDictPopover();
        return;
      }
      const sel = window.getSelection ? String(window.getSelection()).trim() : "";
      if (sel.length > 0) {
        hideDictPopover();
        return;
      }
      const area = e.target.closest(".doc-reader, .ex-passage, .ex-questions, .bi-en, .ls-sent-box, .ls-origin-text, .ls-seg-en, .inline-examples, .example-block, .meaning-main, .wr-sample-line, .wr-sent-text, .wr-extra-sample, .wr-extra-guide, .sb-bi-en, .sb-cloze-opt, .sb-q-stem, .ve-rare-ex, .ex-ans-body, .gr-drill-q, .gr-table-wrap, .gr-rules, .sk-doc, .inline-notes, .g75-opt-text");
      if (!area) {
        hideDictPopover();
        return;
      }
      const word = extractEnglishWordAtPoint(e.clientX, e.clientY);
      if (!word) {
        hideDictPopover();
        return;
      }
      showDictForWord(word, e.clientX, e.clientY);
    });
  }

  bindDictClickLookup();
  init();
})();
