/* 专注学堂 · 账号注册登录、安全绑定与超级管理员分区后台 (专注学堂/assets/auth_admin.js)
 * 通过 window.ZXAuth 与 app.js 双向桥接：
 * - 登录/注册全屏浅色门禁（手机号 / 微信 ID / 邮箱 / 用户名 + 图形验证码 + 分区邀请码）
 * - 个人账号与安全弹窗（查看所属分区权限、多方式绑定/解绑、改密轮换会话）
 * - 超级管理员「账号与分区管理」后台（账号列表、16 分区精细授权、预设模板、邀请码签发、注册策略与审计日志）
 */
(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const REG_TYPE_META = {
    phone:     { label: "手机号", placeholder: "输入 11 位中国大陆手机号", hint: "例如：13800138000，无需短信通道，配图形验证码即时注册" },
    wechat_id: { label: "微信 ID", placeholder: "输入微信号（字母开头，6–20 位）", hint: "例如：stacy_study2026，支持字母、数字、下划线与短横线" },
    email:     { label: "邮箱", placeholder: "输入常用电子邮箱", hint: "例如：parent@example.com，便于记忆与找回识别" },
    username:  { label: "用户名", placeholder: "输入 3–24 位中文/字母/数字", hint: "适合给孩子直接起易记账号，如 xiaoming_2027" },
  };

  const STAGE_TEXT = { senior: "高考英语", junior: "中考英语" };

  const AUDIT_ACTION_TEXT = {
    login_success: "登录成功",
    login_failed: "登录失败",
    register: "新账号注册",
    logout: "退出登录",
    update_bindings: "更新多方式绑定",
    change_password: "修改登录密码",
    admin_create_account: "超管新建账号",
    admin_update_account: "超管调整分区/状态",
    admin_reset_password: "超管重置密码",
    admin_create_invite: "签发分区邀请码",
    admin_invite_toggle: "启停邀请码",
    admin_invite_delete: "删除邀请码",
    admin_update_policy: "更新注册策略",
  };

  let bridge = null;

  const authUi = {
    mode: "login", // "login" | "register"
    regType: "phone",
    allowSelfRegister: true,
    captchaId: "",
    captchaSvg: "",
    noticeMsg: "",
    errorMsg: "",
    busy: false,
  };

  const adminState = {
    sub: "accounts", // "accounts" | "invites" | "policy"
    overview: null,
    accounts: [],
    invites: [],
    audit: [],
    q: "",
    status: "",
    loading: false,
  };

  function toast(msg, ms) {
    if (bridge && bridge.showToast) bridge.showToast(msg, ms);
  }

  async function reqApi(url, opts = {}) {
    if (bridge && bridge.api) return bridge.api(url, opts);
    const cfg = { method: opts.method || "GET", credentials: "same-origin", headers: {} };
    if (opts.body !== undefined) {
      cfg.headers["Content-Type"] = "application/json";
      cfg.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, cfg);
    const data = await res.json().catch(() => ({ ok: false, error: "响应解析失败" }));
    if (!res.ok || data.ok === false) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  // ── 1. 登录 / 注册全屏门禁 ────────────────────────────

  function setAppShellVisibility(loggedIn) {
    const topbar = $("#topbar");
    const main = $("#appMain");
    const mtab = $("#mobileTabbar");
    const gate = $("#authOverlay");
    if (topbar) topbar.classList.toggle("auth-hidden", !loggedIn);
    if (main) main.classList.toggle("auth-hidden", !loggedIn);
    if (mtab) mtab.classList.toggle("auth-hidden", !loggedIn);
    if (gate) gate.classList.toggle("hidden", loggedIn);
    document.body.classList.toggle("auth-gate-open", !loggedIn);
  }

  async function refreshCaptcha() {
    try {
      const data = await reqApi("/api/auth/captcha");
      authUi.captchaId = data.captcha_id || "";
      authUi.captchaSvg = data.svg_data_url || "";
      const img = $("#authCaptchaImg");
      if (img && authUi.captchaSvg) img.src = authUi.captchaSvg;
      const inp = $("#authCaptchaInput");
      if (inp) inp.value = "";
    } catch (e) {
      authUi.errorMsg = e.message || "图形验证码加载失败";
      renderAuthError();
    }
  }

  function renderAuthError() {
    const box = $("#authErrorBox");
    if (!box) return;
    if (authUi.errorMsg) {
      box.textContent = authUi.errorMsg;
      box.classList.remove("hidden");
    } else {
      box.textContent = "";
      box.classList.add("hidden");
    }
  }

  function renderAuthGate() {
    const host = $("#authOverlay");
    if (!host) return;
    const isReg = authUi.mode === "register";
    const rt = REG_TYPE_META[authUi.regType] || REG_TYPE_META.phone;
    const inviteOnly = !authUi.allowSelfRegister;

    const regTypeTabs = Object.entries(REG_TYPE_META).map(([k, m]) => `
      <button class="auth-type-chip ${authUi.regType === k ? "active" : ""}" data-auth-action="set-reg-type" data-type="${k}" type="button">
        ${esc(m.label)}
      </button>
    `).join("");

    const formBody = isReg ? `
      <form id="authRegisterForm" class="auth-form" autocomplete="on">
        <div class="auth-field">
          <label>选择注册方式（注册后可绑定多种方式）</label>
          <div class="auth-type-row" role="tablist">${regTypeTabs}</div>
        </div>
        <div class="auth-field">
          <label for="regIdentInput">${esc(rt.label)}</label>
          <input class="input" id="regIdentInput" name="identifier" required autocomplete="username" placeholder="${esc(rt.placeholder)}" />
          <span class="auth-hint">${esc(rt.hint)}</span>
        </div>
        <div class="auth-grid-2">
          <div class="auth-field">
            <label for="regNickInput">姓名 / 昵称</label>
            <input class="input" id="regNickInput" name="display_name" maxlength="24" placeholder="如：小明 / 高三冲刺" />
          </div>
          <div class="auth-field">
            <label for="regStageSel">默认学习学段</label>
            <select class="select" id="regStageSel" name="stage_choice">
              <option value="both">高考 + 中考全学段</option>
              <option value="senior">仅高考英语（高中）</option>
              <option value="junior">仅中考英语（初中）</option>
            </select>
          </div>
        </div>
        <div class="auth-grid-2">
          <div class="auth-field">
            <label for="regPwInput">设置密码（至少 6 位）</label>
            <input class="input" id="regPwInput" name="password" type="password" required minlength="6" maxlength="72" autocomplete="new-password" placeholder="建议字母 + 数字组合" />
          </div>
          <div class="auth-field">
            <label for="regPw2Input">确认密码</label>
            <input class="input" id="regPw2Input" name="password2" type="password" required minlength="6" maxlength="72" autocomplete="new-password" placeholder="再输入一次密码" />
          </div>
        </div>
        <div class="auth-field">
          <label for="regInviteInput">
            分区邀请码${inviteOnly ? ' <span class="auth-req-tag">必填</span>' : ' <span class="auth-opt-tag">选填 · 填写后自动进入对应专属分区</span>'}
          </label>
          <input class="input" id="regInviteInput" name="invite_code" ${inviteOnly ? "required" : ""} maxlength="24" placeholder="${inviteOnly ? "请输入管理员发放的分区邀请码" : "如有校内/专班邀请码请在此填写，留空进入公开分区"}" style="text-transform:uppercase" />
        </div>
        <div class="auth-field">
          <label for="authCaptchaInput">图形验证码（点击图片可换一张）</label>
          <div class="auth-captcha-row">
            <input class="input auth-captcha-inp" id="authCaptchaInput" name="captcha_code" required maxlength="6" autocomplete="off" placeholder="输入右侧 4 位字符" />
            <button class="auth-captcha-btn" data-auth-action="refresh-captcha" type="button" title="点击刷新图形验证码">
              <img id="authCaptchaImg" src="${esc(authUi.captchaSvg)}" alt="图形验证码" width="140" height="44" />
            </button>
          </div>
        </div>
        <div class="auth-error hidden" id="authErrorBox" role="alert"></div>
        <button class="btn btn-primary auth-submit-btn" id="authSubmitBtn" type="submit">注册并进入专属学习空间</button>
      </form>
    ` : `
      <form id="authLoginForm" class="auth-form" autocomplete="on">
        <div class="auth-field">
          <label for="loginIdentInput">账号标识</label>
          <input class="input" id="loginIdentInput" name="identifier" required autocomplete="username" placeholder="手机号 / 微信 ID / 邮箱 / 用户名" />
        </div>
        <div class="auth-field">
          <label for="loginPwInput">登录密码</label>
          <div class="auth-pw-wrap">
            <input class="input" id="loginPwInput" name="password" type="password" required autocomplete="current-password" placeholder="请输入登录密码" />
            <button class="auth-pw-toggle" data-auth-action="toggle-pw" data-target="loginPwInput" type="button" aria-label="显示或隐藏密码">显示</button>
          </div>
        </div>
        <div class="auth-field">
          <label for="authCaptchaInput">图形验证码（点击图片刷新）</label>
          <div class="auth-captcha-row">
            <input class="input auth-captcha-inp" id="authCaptchaInput" name="captcha_code" required maxlength="6" autocomplete="off" placeholder="输入右侧 4 位字符" />
            <button class="auth-captcha-btn" data-auth-action="refresh-captcha" type="button" title="点击刷新图形验证码">
              <img id="authCaptchaImg" src="${esc(authUi.captchaSvg)}" alt="图形验证码" width="140" height="44" />
            </button>
          </div>
        </div>
        <div class="auth-opts-row">
          <label class="auth-check-label">
            <input type="checkbox" name="remember" checked />
            <span>30 天内保持本设备登录</span>
          </label>
          <span class="auth-tip-link">忘记密码请联系超级管理员重置</span>
        </div>
        <div class="auth-error hidden" id="authErrorBox" role="alert"></div>
        <button class="btn btn-primary auth-submit-btn" id="authSubmitBtn" type="submit">登录专注学堂</button><button class="btn btn-secondary auth-submit-btn" style="margin-top:8px" data-auth-action="demo-reenter" type="button">免密一键进入体验版</button>
      </form>
    `;

    host.innerHTML = `
      <div class="auth-shell">
        <aside class="auth-brand-pane">
          <div class="auth-brand-top">
            <img class="auth-logo" src="./icon-180x180.png" alt="专注学堂" width="44" height="44" />
            <div>
              <div class="auth-brand-name">专注学堂</div>
              <div class="auth-brand-sub">高考 · 中考英语多账号分区学习系统</div>
            </div>
          </div>
          <h1 class="auth-hero-title">独立学习空间，<br />按账号精细分区管理</h1>
          <p class="auth-hero-desc">每个账号拥有独立记忆曲线、荧光笔标注与私有资料夹；同时按学段与资料来源分区授权，电脑端与手机专注版实时同步。</p>
          <div class="auth-feature-list">
            <div class="auth-feature-item">
              <span class="auth-feature-dot"></span>
              <div>
                <strong>多种方式自由注册与绑定</strong>
                <p>支持手机号、微信 ID、邮箱、用户名密码登录，配合图形验证码与分区邀请码，免外部短信渠道即可用。</p>
              </div>
            </div>
            <div class="auth-feature-item">
              <span class="auth-feature-dot"></span>
              <div>
                <strong>数据隔离 + 资料库分区权限</strong>
                <p>不同账号可分配不同学段（高考 / 中考）与 16 个资料来源分区，校内专属分区默认隔离保护。</p>
              </div>
            </div>
            <div class="auth-feature-item">
              <span class="auth-feature-dot"></span>
              <div>
                <strong>超级管理员集中统筹</strong>
                <p>原「大宝」「二宝」学习测试数据保留在超级管理员账号名下，内置账号与分区管理后台随时调配。</p>
              </div>
            </div>
          </div>
        </aside>

        <section class="auth-card-pane">
          <div class="auth-card">
            <div class="auth-mobile-brand">
              <img class="auth-logo" src="./icon-180x180.png" alt="专注学堂" width="32" height="32" />
              <div>
                <div class="auth-brand-name">专注学堂</div>
                <div class="auth-brand-sub">账号分区登录</div>
              </div>
            </div>
            ${authUi.noticeMsg ? `<div class="auth-notice-bar">${esc(authUi.noticeMsg)}</div>` : ""}
            <div class="auth-mode-tabs" role="tablist">
              <button class="auth-mode-tab ${!isReg ? "active" : ""}" data-auth-action="set-mode" data-mode="login" type="button" role="tab" aria-selected="${!isReg}">登录账号</button>
              <button class="auth-mode-tab ${isReg ? "active" : ""}" data-auth-action="set-mode" data-mode="register" type="button" role="tab" aria-selected="${isReg}">注册新账号</button>
            </div>
            ${formBody}
          </div>
        </section>
      </div>
    `;
    renderAuthError();
    if (bridge && bridge.syncCustomSelects) bridge.syncCustomSelects(host);
  }

  async function showAuthGate(notice = "") {
    authUi.noticeMsg = notice || "";
    authUi.errorMsg = "";
    setAppShellVisibility(false);
    renderAuthGate();
    await refreshCaptcha();
  }

  async function handleLoginSubmit(form) {
    if (authUi.busy) return;
    const fd = new FormData(form);
    const identifier = String(fd.get("identifier") || "").trim();
    const password = String(fd.get("password") || "");
    const captcha_code = String(fd.get("captcha_code") || "").trim();
    const remember = Boolean(fd.get("remember"));

    authUi.errorMsg = "";
    renderAuthError();
    authUi.busy = true;
    const btn = $("#authSubmitBtn");
    if (btn) { btn.disabled = true; btn.textContent = "登录校验中…"; }
    try {
      const res = await reqApi("/api/auth/login", {
        method: "POST",
        body: { identifier, password, captcha_id: authUi.captchaId, captcha_code, remember },
      });
      if (bridge && bridge.onAuthenticated) {
        setAppShellVisibility(true);
        await bridge.onAuthenticated(res.account, res.csrf_token);
      }
      toast(`欢迎回来，${res.account.display_name || "学习者"}`);
    } catch (e) {
      authUi.errorMsg = e.message || "登录失败";
      renderAuthError();
      await refreshCaptcha();
    } finally {
      authUi.busy = false;
      const b2 = $("#authSubmitBtn");
      if (b2) { b2.disabled = false; b2.textContent = "登录专注学堂"; }
    }
  }

  async function handleRegisterSubmit(form) {
    if (authUi.busy) return;
    const fd = new FormData(form);
    const identifier = String(fd.get("identifier") || "").trim();
    const display_name = String(fd.get("display_name") || "").trim();
    const stage_choice = String(fd.get("stage_choice") || "both").trim();
    const password = String(fd.get("password") || "");
    const password2 = String(fd.get("password2") || "");
    const invite_code = String(fd.get("invite_code") || "").trim().toUpperCase();
    const captcha_code = String(fd.get("captcha_code") || "").trim();

    if (password !== password2) {
      authUi.errorMsg = "两次输入的密码不一致，请核对";
      renderAuthError();
      return;
    }

    authUi.errorMsg = "";
    renderAuthError();
    authUi.busy = true;
    const btn = $("#authSubmitBtn");
    if (btn) { btn.disabled = true; btn.textContent = "正在创建专属分区账号…"; }
    try {
      const res = await reqApi("/api/auth/register", {
        method: "POST",
        body: {
          reg_type: authUi.regType,
          identifier,
          display_name,
          stage_choice,
          password,
          invite_code,
          captcha_id: authUi.captchaId,
          captcha_code,
          remember: true,
        },
      });
      if (bridge && bridge.onAuthenticated) {
        setAppShellVisibility(true);
        await bridge.onAuthenticated(res.account, res.csrf_token);
      }
      toast(`注册成功！已为你分配「${res.account.partition_name}」学习空间`, 4000);
    } catch (e) {
      authUi.errorMsg = e.message || "注册失败";
      renderAuthError();
      await refreshCaptcha();
    } finally {
      authUi.busy = false;
      const b2 = $("#authSubmitBtn");
      if (b2) { b2.disabled = false; b2.textContent = "注册并进入专属学习空间"; }
    }
  }

  async function checkAuthAndBoot() {
    try {
      const st = await reqApi("/api/auth/status?boot=1");
      authUi.allowSelfRegister = st.allow_self_register !== false;
      if (st.authenticated && st.account) {
        setAppShellVisibility(true);
        if (bridge && bridge.onAuthenticated) {
          await bridge.onAuthenticated(st.account, st.csrf_token, st.bootstrap || null);
        }
        return true;
      }
      await showAuthGate("");
      return false;
    } catch (e) {
      await showAuthGate(e.message || "请登录账号继续使用");
      return false;
    }
  }

  function clearAdminCache() {
    adminState.sub = "accounts";
    adminState.overview = null;
    adminState.accounts = [];
    adminState.invites = [];
    adminState.audit = [];
    adminState.q = "";
    adminState.status = "";
    adminState.loading = false;
    const host = $("#viewAdmin");
    if (host) host.innerHTML = "";
  }

  async function logout() {
    try {
      await reqApi("/api/auth/logout", { method: "POST", body: {} });
    } catch (_) {
      // 忽略网络异常，强制清态
    }
    clearAdminCache();
    if (bridge && bridge.onLoggedOut) bridge.onLoggedOut();
    await showAuthGate("已安全退出登录");
  }

  // ── 2. 个人信息与账号安全页（分区权限 / 个性表头选择 / 多方式绑定 / 修改密码） ──

  function openAccountSecurityModal(focusSection = "") {
    const acc = bridge && bridge.getAccount ? bridge.getAccount() : null;
    if (!acc || !bridge || !bridge.openModal) return;

    const stagesLabel = (acc.allowed_stages || []).map((s) => STAGE_TEXT[s] || s).join(" / ");
    const orgs = acc.allowed_orgs || ["*"];
    const orgsDesc = acc.is_admin || orgs.includes("*")
      ? "全部公共资料分区"
      : `${orgs.length} 个授权分区（${orgs.slice(0, 4).join("、")}${orgs.length > 4 ? " 等" : ""}）`;
    const heroBannerSectionHtml = bridge.renderHeroBannerSectionHtml ? bridge.renderHeroBannerSectionHtml() : "";

    bridge.openModal(`
      <div class="modal-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <h3>个人信息与账号设置</h3>
          <span class="badge ${acc.is_admin ? "badge-primary" : ""}">${acc.is_admin ? "超级管理员" : esc(acc.partition_name)}</span>
        </div>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>

      <div class="sec-modal-body">
        ${acc.must_change_password ? `
          <div class="sec-warn-banner">
            <strong>安全提醒：</strong>当前账号使用的是初始/重置密码，建议先在下方修改为自己的专属密码，并顺手绑定手机号或微信 ID。
          </div>
        ` : ""}

        <section class="sec-scope-card">
          <div class="sec-scope-title">当前账号分区权限</div>
          <div class="sec-scope-grid">
            <div><span class="sec-k">所属分区</span><strong>${esc(acc.partition_name)}</strong></div>
            <div><span class="sec-k">开放学段</span><strong>${esc(stagesLabel || "无")}</strong></div>
            <div><span class="sec-k">资料库范围</span><strong>${esc(orgsDesc)}</strong></div>
            <div><span class="sec-k">星级与上传</span><strong>${acc.min_star_rating > 0 ? `仅 ≥${acc.min_star_rating}★` : "全星级"} · ${acc.is_admin || acc.can_rate ? "可改星级" : "只读星级"} · ${acc.can_upload ? "可传私有资料" : "只读浏览"}</strong></div>
          </div>
        </section>

        ${heroBannerSectionHtml ? `<section class="sec-section sec-hero-section" id="secHeroBannerSection">${heroBannerSectionHtml}</section>` : ""}

        <form id="secBindingsForm" class="sec-section">
          <div class="sec-section-head">
            <h4>多方式登录绑定</h4>
            <span>已绑定的手机号、微信 ID、邮箱、用户名均可直接登录同一个学习空间</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="bindNick">账号昵称</label>
              <input class="input" id="bindNick" name="display_name" maxlength="24" value="${esc(acc.display_name)}" required />
            </div>
            <div class="field">
              <label for="bindUsername">用户名</label>
              <input class="input" id="bindUsername" name="username" maxlength="24" value="${esc(acc.username)}" placeholder="3–24 位中文/字母/数字" />
            </div>
            <div class="field">
              <label for="bindPhone">手机号</label>
              <input class="input" id="bindPhone" name="phone" maxlength="15" value="${esc(acc.phone)}" placeholder="11 位中国大陆手机号" />
            </div>
            <div class="field">
              <label for="bindWechat">微信 ID（微信号）</label>
              <input class="input" id="bindWechat" name="wechat_id" maxlength="20" value="${esc(acc.wechat_id)}" placeholder="字母开头，6–20 位" />
            </div>
            <div class="field">
              <label for="bindEmail">电子邮箱</label>
              <input class="input" id="bindEmail" name="email" type="email" maxlength="120" value="${esc(acc.email)}" placeholder="name@example.com" />
            </div>
            <div class="field">
              <label for="bindCurPw">当前密码（变更绑定凭据时必填）</label>
              <input class="input" id="bindCurPw" name="current_password" type="password" placeholder="仅改昵称可留空" />
            </div>
          </div>
          <div class="sec-actions">
            <button class="btn btn-primary btn-sm" type="submit">保存绑定信息</button>
          </div>
        </form>

        <form id="secPasswordForm" class="sec-section">
          <div class="sec-section-head">
            <h4>修改登录密码</h4>
            <span>修改成功后将自动下线其他已登录设备</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="chgOldPw">当前密码</label>
              <input class="input" id="chgOldPw" name="current_password" type="password" required placeholder="输入当前登录密码" />
            </div>
            <div class="field">
              <label for="chgNewPw">新密码（至少 6 位）</label>
              <input class="input" id="chgNewPw" name="new_password" type="password" required minlength="6" maxlength="72" placeholder="输入新密码" />
            </div>
            <div class="field full">
              <label for="chgNewPw2">确认新密码</label>
              <input class="input" id="chgNewPw2" name="new_password2" type="password" required minlength="6" maxlength="72" placeholder="再次输入新密码" />
            </div>
          </div>
          <div class="sec-actions">
            <button class="btn btn-secondary btn-sm" type="submit">更新登录密码</button>
          </div>
        </form>
      </div>
    `, true);

    if (bridge.syncHeroBannerPreview) {
      bridge.syncHeroBannerPreview();
    }
    if (focusSection === "banner") {
      requestAnimationFrame(() => {
        const sec = document.getElementById("secHeroBannerSection");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  // ── 3. 超级管理员「账号与分区管理」后台视图 ──────────────

  async function loadAdminData() {
    adminState.loading = true;
    const host = $("#viewAdmin");
    if (host && !adminState.overview) {
      host.innerHTML = '<div class="panel card-pad" style="text-align:center;color:var(--muted-foreground)">正在加载账号与分区管理后台…</div>';
    }
    try {
      const qs = new URLSearchParams();
      if (adminState.q) qs.set("q", adminState.q);
      if (adminState.status) qs.set("status", adminState.status);
      const [ov, accRes, invRes, audRes] = await Promise.all([
        reqApi("/api/admin/overview"),
        reqApi(`/api/admin/accounts?${qs.toString()}`),
        reqApi("/api/admin/invites"),
        reqApi("/api/admin/audit"),
      ]);
      adminState.overview = ov;
      adminState.accounts = accRes.items || [];
      adminState.invites = invRes.items || [];
      adminState.audit = audRes.items || [];
      renderAdminPanel(true);
    } catch (e) {
      if (host) {
        host.innerHTML = `<div class="panel card-pad">加载管理后台失败：${esc(e.message)}</div>`;
      }
    } finally {
      adminState.loading = false;
    }
  }

  function formatAccountIdentChips(a) {
    const chips = [];
    if (a.username) chips.push(`<span class="adm-id-chip">账号: ${esc(a.username)}</span>`);
    if (a.phone) chips.push(`<span class="adm-id-chip">手机: ${esc(a.phone)}</span>`);
    if (a.wechat_id) chips.push(`<span class="adm-id-chip">微信: ${esc(a.wechat_id)}</span>`);
    if (a.email) chips.push(`<span class="adm-id-chip">邮箱: ${esc(a.email)}</span>`);
    return chips.join("");
  }

  function renderAdminPanel(skipFetch = false) {
    const host = $("#viewAdmin");
    if (!host) return;
    const acc = bridge && bridge.getAccount ? bridge.getAccount() : null;
    if (!acc || !acc.is_admin) {
      host.innerHTML = '<div class="panel card-pad">仅超级管理员可访问账号与分区管理后台。</div>';
      return;
    }
    if (!skipFetch && !adminState.overview) {
      loadAdminData();
      return;
    }
    const ov = adminState.overview || { stats: {}, public_orgs: [], presets: [], policy: {} };
    const st = ov.stats || {};
    const pol = ov.policy || {};

    let bodyHtml = "";
    if (adminState.sub === "accounts") {
      const rowsHtml = adminState.accounts.length ? adminState.accounts.map((a) => {
        const isSuper = a.role === "super_admin";
        const stageTags = (a.allowed_stages || []).map((s) => `<span class="badge">${esc(STAGE_TEXT[s] || s)}</span>`).join(" ");
        const orgSummary = isSuper || (a.allowed_orgs || []).includes("*")
          ? "全部公共分区"
          : `${(a.allowed_orgs || []).length} 个指定分区`;
        const isDisabled = a.status !== "active";
        return `
          <tr class="${isDisabled ? "adm-row-disabled" : ""}">
            <td>
              <div class="adm-acc-name">
                <strong>${esc(a.display_name)}</strong>
                ${isSuper ? '<span class="badge badge-primary">超级管理员</span>' : ""}
                ${isDisabled ? '<span class="badge badge-danger">已停用</span>' : '<span class="badge badge-success">正常</span>'}
              </div>
              <div class="adm-id-row">${formatAccountIdentChips(a)}</div>
              <div class="adm-sub-meta">档案 ${a.profile_count || 0} 个 · 私有资料 ${a.private_src_count || 0} 份 · 最近登录：${esc(a.last_login_at || "尚未登录")}</div>
            </td>
            <td>
              <div class="adm-part-name">${esc(a.partition_name)}</div>
              <div class="adm-stage-row">${stageTags}</div>
            </td>
            <td>
              <div class="adm-org-summary">${esc(orgSummary)}</div>
              <div class="adm-sub-meta">${a.min_star_rating > 0 ? `限 ≥${a.min_star_rating}★` : "不限星级"} · ${a.can_upload ? "允许私有上传" : "禁止上传"}${isSuper || a.can_rate ? " · 允许资料打星" : ""}</div>
            </td>
            <td style="text-align:right;white-space:nowrap">
              ${!isSuper ? `<button class="btn btn-primary btn-sm" data-auth-action="adm-edit-partition" data-id="${esc(a.id)}" type="button">配置分区</button>` : '<span class="adm-sub-meta">全库最高权限</span>'}
              <button class="btn btn-secondary btn-sm" data-auth-action="adm-reset-pw" data-id="${esc(a.id)}" data-name="${esc(a.display_name)}" type="button">重置密码</button>
              ${!isSuper ? `<button class="btn btn-ghost btn-sm" data-auth-action="adm-toggle-status" data-id="${esc(a.id)}" data-next="${isDisabled ? "active" : "disabled"}" type="button">${isDisabled ? "启用" : "停用"}</button>` : ""}
            </td>
          </tr>
        `;
      }).join("") : `<tr><td colspan="4" style="text-align:center;padding:28px;color:var(--muted-foreground)">没有匹配的账号</td></tr>`;

      bodyHtml = `
        <div class="adm-toolbar">
          <div class="adm-filter-left">
            <input class="input" id="admAccSearch" type="search" value="${esc(adminState.q)}" placeholder="搜索昵称 / 手机号 / 微信 ID / 邮箱 / 分区名…" />
            <select class="select" id="admAccStatus">
              <option value="" ${adminState.status === "" ? "selected" : ""}>全部状态</option>
              <option value="active" ${adminState.status === "active" ? "selected" : ""}>仅正常</option>
              <option value="disabled" ${adminState.status === "disabled" ? "selected" : ""}>已停用</option>
            </select>
            <button class="btn btn-secondary btn-sm" data-auth-action="adm-search-acc" type="button">查询</button>
          </div>
          <button class="btn btn-primary btn-sm" data-auth-action="adm-open-create-acc" type="button">+ 新建分区账号</button>
        </div>
        <div class="adm-table-wrap">
          <table class="data-table adm-table">
            <thead>
              <tr>
                <th>账号与多方式绑定</th>
                <th>所属分区与学段</th>
                <th>资料库权限</th>
                <th style="text-align:right">管理操作</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    } else if (adminState.sub === "invites") {
      const invRows = adminState.invites.length ? adminState.invites.map((iv) => {
        const stages = (iv.allowed_stages || []).map((s) => STAGE_TEXT[s] || s).join(" / ");
        const orgText = (iv.allowed_orgs || []).includes("*") ? "全部公共分区" : `${(iv.allowed_orgs || []).length} 个指定分区`;
        const quotaText = iv.max_uses > 0 ? `${iv.used_count} / ${iv.max_uses} 次` : `已用 ${iv.used_count} 次（不限）`;
        return `
          <tr class="${iv.is_active ? "" : "adm-row-disabled"}">
            <td>
              <div class="adm-code-cell">
                <code class="adm-invite-code">${esc(iv.code)}</code>
                <button class="btn btn-ghost btn-sm" data-auth-action="copy-text" data-text="${esc(iv.code)}" type="button">复制</button>
              </div>
              <div class="adm-sub-meta">${esc(iv.label || iv.partition_name)} · 创建于 ${esc(iv.created_at || "")}</div>
            </td>
            <td>
              <div class="adm-part-name">${esc(iv.partition_name)}</div>
              <div class="adm-sub-meta">${esc(stages)} · ${esc(orgText)}</div>
            </td>
            <td>
              <div>${esc(quotaText)}</div>
              <div class="adm-sub-meta">${iv.expires_at ? `截止 ${esc(iv.expires_at)}` : "长期有效"} · ${iv.min_star_rating > 0 ? `限 ≥${iv.min_star_rating}★` : "全星级"}</div>
            </td>
            <td style="text-align:right;white-space:nowrap">
              <span class="badge ${iv.is_active ? "badge-success" : "badge-danger"}" style="margin-right:6px">${iv.is_active ? "启用中" : "已停用"}</span>
              <button class="btn btn-secondary btn-sm" data-auth-action="adm-toggle-invite" data-id="${iv.id}" data-op="toggle" type="button">${iv.is_active ? "停用" : "启用"}</button>
              <button class="btn btn-ghost btn-sm" data-auth-action="adm-toggle-invite" data-id="${iv.id}" data-op="delete" type="button">删除</button>
            </td>
          </tr>
        `;
      }).join("") : `<tr><td colspan="4" style="text-align:center;padding:28px;color:var(--muted-foreground)">还没有分区邀请码，点击右上角「+ 生成分区邀请码」发给指定班级或孩子注册即可自动落入专属分区。</td></tr>`;

      bodyHtml = `
        <div class="adm-toolbar">
          <div class="adm-sub-meta">用户注册时填写对应邀请码，将自动获得该邀请码预设的学段与资料分区权限。</div>
          <button class="btn btn-primary btn-sm" data-auth-action="adm-open-create-invite" type="button">+ 生成分区邀请码</button>
        </div>
        <div class="adm-table-wrap">
          <table class="data-table adm-table">
            <thead>
              <tr>
                <th>邀请码</th>
                <th>绑定分区与学段</th>
                <th>用量与有效期</th>
                <th style="text-align:right">状态与操作</th>
              </tr>
            </thead>
            <tbody>${invRows}</tbody>
          </table>
        </div>
      `;
    } else {
      const logRows = adminState.audit.length ? adminState.audit.map((l) => `
        <tr>
          <td class="tabular" style="white-space:nowrap">${esc(l.created_at)}</td>
          <td><strong>${esc(l.actor_name || l.account_id || "系统")}</strong></td>
          <td><span class="badge">${esc(AUDIT_ACTION_TEXT[l.action] || l.action)}</span></td>
          <td class="adm-sub-meta">${esc(l.detail || "-")}</td>
          <td class="tabular adm-sub-meta">${esc(l.client_ip || "-")}</td>
        </tr>
      `).join("") : `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--muted-foreground)">暂无审计日志</td></tr>`;

      bodyHtml = `
        <form id="admPolicyForm" class="adm-policy-card">
          <h4>全站注册与默认分区策略</h4>
          <div class="adm-policy-grid">
            <label class="adm-switch-row">
              <input type="checkbox" name="allow_self_register" ${pol.allow_self_register !== false ? "checked" : ""} />
              <div>
                <strong>允许自助注册新账号</strong>
                <span>关闭后，仅持有管理员发放的分区邀请码才能完成注册</span>
              </div>
            </label>
            <label class="adm-switch-row">
              <input type="checkbox" name="exclude_restricted_orgs" ${pol.exclude_restricted_orgs !== false ? "checked" : ""} />
              <div>
                <strong>自助注册默认隔离校内专享区（XY校园分区）</strong>
                <span>开启后，自助注册账号看不到校内资料，需超管手动授权或凭邀请码进入</span>
              </div>
            </label>
            <label class="adm-switch-row">
              <input type="checkbox" name="default_can_upload" ${pol.default_can_upload ? "checked" : ""} />
              <div>
                <strong>自助注册账号允许上传私有学习资料</strong>
                <span>上传的资料严格隔离在该账号「我的私有资料」分区，其他账号不可见</span>
              </div>
            </label>
            <div class="field">
              <label for="polMinStar">自助注册账号默认资料最低星级门槛</label>
              <select class="select" id="polMinStar" name="default_min_star_rating">
                <option value="0" ${Number(pol.default_min_star_rating || 0) === 0 ? "selected" : ""}>不限星级（全部授权分区资料可见）</option>
                <option value="4" ${Number(pol.default_min_star_rating || 0) === 4 ? "selected" : ""}>仅限 ≥4★ 高质量资料</option>
                <option value="5" ${Number(pol.default_min_star_rating || 0) === 5 ? "selected" : ""}>仅限 5★ 结构化核心精选</option>
              </select>
            </div>
          </div>
          <div class="sec-actions">
            <button class="btn btn-primary btn-sm" type="submit">保存策略配置</button>
          </div>
        </form>

        <div class="adm-audit-wrap">
          <h4>最近安全与分区变更日志（最新 60 条）</h4>
          <div class="adm-table-wrap">
            <table class="data-table adm-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>账号</th>
                  <th>动作</th>
                  <th>详情</th>
                  <th>来源 IP</th>
                </tr>
              </thead>
              <tbody>${logRows}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="section-stack">
        <div class="adm-head-bar">
          <div>
            <h1 class="today-greeting" style="margin:0">账号与分区管理后台</h1>
            <p class="today-sub" style="margin:4px 0 0">统一管理多方式注册账号、分配学段与 16 个资料来源分区权限、签发分区邀请码。</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-auth-action="adm-refresh" type="button">刷新数据</button>
        </div>

        <div class="adm-kpi-grid tabular">
          <div class="adm-kpi-card"><span>总注册账号</span><strong>${st.total_accounts || 0}</strong></div>
          <div class="adm-kpi-card"><span>正常活跃账号</span><strong>${st.active_accounts || 0}</strong></div>
          <div class="adm-kpi-card"><span>启用中邀请码</span><strong>${st.active_invites || 0}</strong></div>
          <div class="adm-kpi-card"><span>公共资料分区 / 私有资料</span><strong>${st.public_orgs_count || 0} 区 · ${st.private_sources_count || 0} 份</strong></div>
        </div>

        <div class="subtab-bar">
          <div class="seg-group" role="tablist">
            <button class="seg-btn ${adminState.sub === "accounts" ? "active" : ""}" data-auth-action="adm-sub" data-sub="accounts" type="button">账号与分区权限（${adminState.accounts.length}）</button>
            <button class="seg-btn ${adminState.sub === "invites" ? "active" : ""}" data-auth-action="adm-sub" data-sub="invites" type="button">分区邀请码（${adminState.invites.length}）</button>
            <button class="seg-btn ${adminState.sub === "policy" ? "active" : ""}" data-auth-action="adm-sub" data-sub="policy" type="button">注册策略与安全日志</button>
          </div>
        </div>

        <div class="panel card-pad">${bodyHtml}</div>
      </div>
    `;
    if (bridge && bridge.syncCustomSelects) bridge.syncCustomSelects(host);
  }

  // ── 4. 超管分区权限弹窗 / 新建账号弹窗 / 生成邀请码弹窗 ──

  function renderPartitionSelectorBlock(prefix, initCfg) {
    const ov = adminState.overview || { public_orgs: [], presets: [] };
    const presets = ov.presets || [];
    const orgs = ov.public_orgs || [];
    const curStages = new Set(initCfg.allowed_stages || ["senior"]);
    const curOrgs = initCfg.allowed_orgs || ["*"];
    const isAllOrgs = curOrgs.includes("*");
    const orgSet = new Set(curOrgs);

    const presetBtns = presets.map((p) => `
      <button class="vg-chip" data-auth-action="apply-preset" data-prefix="${prefix}" data-preset="${esc(p.id)}" type="button" title="${esc(p.desc)}">
        ${esc(p.name)}
      </button>
    `).join("");

    const orgCheckboxes = orgs.map((o) => {
      const stLbl = (o.stages || []).map((s) => (s === "junior" ? "初中" : "高中")).join("/");
      const checked = isAllOrgs || orgSet.has(o.name);
      return `
        <label class="adm-org-check ${o.restricted_default ? "is-restricted" : ""}">
          <input type="checkbox" class="adm-org-cb" data-prefix="${prefix}" name="allowed_orgs" value="${esc(o.name)}" ${checked ? "checked" : ""} />
          <span>
            <strong>${esc(o.name)}</strong>
            <small>${esc(stLbl)} · ${o.total} 份${o.star5 ? ` · ${o.star5} 份5★` : ""}${o.restricted_default ? " · 校内专享" : ""}</small>
          </span>
        </label>
      `;
    }).join("");

    return `
      <div class="adm-preset-bar">
        <span class="adm-preset-lbl">一键套用分区模板：</span>
        <div class="adm-preset-chips">${presetBtns}</div>
      </div>

      <div class="form-grid" style="margin-top:10px">
        <div class="field">
          <label for="${prefix}PartName">分区显示名称</label>
          <input class="input" id="${prefix}PartName" name="partition_name" required maxlength="32" value="${esc(initCfg.partition_name || "自定义学习区")}" />
        </div>
        <div class="field">
          <label for="${prefix}MinStar">资料库最低星级门槛</label>
          <select class="select" id="${prefix}MinStar" name="min_star_rating">
            <option value="0" ${Number(initCfg.min_star_rating || 0) === 0 ? "selected" : ""}>不限星级（全部可见）</option>
            <option value="4" ${Number(initCfg.min_star_rating || 0) === 4 ? "selected" : ""}>仅 ≥4★ 高质量</option>
            <option value="5" ${Number(initCfg.min_star_rating || 0) === 5 ? "selected" : ""}>仅 5★ 核心精选</option>
          </select>
        </div>
        <div class="field">
          <label>开放学段（可多选）</label>
          <div class="adm-inline-checks">
            <label><input type="checkbox" name="allowed_stages" value="senior" ${curStages.has("senior") ? "checked" : ""} /> 高考英语（高中）</label>
            <label><input type="checkbox" name="allowed_stages" value="junior" ${curStages.has("junior") ? "checked" : ""} /> 中考英语（初中）</label>
          </div>
        </div>
        <div class="field">
          <label>资料上传与打星权限</label>
          <div class="adm-inline-checks">
            <label><input type="checkbox" id="${prefix}CanUpload" name="can_upload" ${initCfg.can_upload ? "checked" : ""} /> 允许上传本人私有资料</label>
            <label><input type="checkbox" id="${prefix}CanRate" name="can_rate" ${initCfg.can_rate ? "checked" : ""} /> 允许修改可见资料星级（含批量设 5★）</label>
          </div>
        </div>
      </div>

      <div class="adm-org-box">
        <div class="adm-org-box-head">
          <label class="adm-all-orgs-toggle">
            <input type="checkbox" id="${prefix}AllOrgs" data-auth-action="toggle-all-orgs" data-prefix="${prefix}" ${isAllOrgs ? "checked" : ""} />
            <strong>开放全部公共资料分区（含今后新增公共分区）</strong>
          </label>
          <span class="adm-sub-meta">取消勾选后可精细挑选下方 16 个分区</span>
        </div>
        <div class="adm-org-grid ${isAllOrgs ? "is-all-mode" : ""}" id="${prefix}OrgGrid">${orgCheckboxes}</div>
      </div>
    `;
  }

  function collectPartitionFromForm(formEl, prefix) {
    const fd = new FormData(formEl);
    const stages = fd.getAll("allowed_stages").map(String);
    const allOrgsCb = $(`#${prefix}AllOrgs`);
    const allowed_orgs = allOrgsCb && allOrgsCb.checked
      ? ["*"]
      : fd.getAll("allowed_orgs").map(String);
    return {
      partition_name: String(fd.get("partition_name") || "").trim(),
      allowed_stages: stages.length ? stages : ["senior"],
      allowed_orgs,
      min_star_rating: Number(fd.get("min_star_rating") || 0),
      can_upload: Boolean(fd.get("can_upload")),
      can_rate: Boolean(fd.get("can_rate")),
    };
  }

  function applyPresetToForm(prefix, presetId) {
    const ov = adminState.overview;
    if (!ov) return;
    const p = (ov.presets || []).find((x) => x.id === presetId);
    if (!p) return;
    const form = $(`#${prefix}PartName`) ? $(`#${prefix}PartName`).closest("form") : null;
    if (!form) return;

    $(`#${prefix}PartName`).value = p.name;
    const minStarSel = $(`#${prefix}MinStar`);
    if (minStarSel) minStarSel.value = String(p.min_star_rating || 0);
    const cu = $(`#${prefix}CanUpload`);
    if (cu) cu.checked = Boolean(p.can_upload);
    const cr = $(`#${prefix}CanRate`);
    if (cr) cr.checked = Boolean(p.can_rate);

    const stSet = new Set(p.allowed_stages || ["senior"]);
    form.querySelectorAll('input[name="allowed_stages"]').forEach((cb) => {
      cb.checked = stSet.has(cb.value);
    });

    const isAll = (p.allowed_orgs || []).includes("*");
    const allCb = $(`#${prefix}AllOrgs`);
    const grid = $(`#${prefix}OrgGrid`);
    if (allCb) allCb.checked = isAll;
    if (grid) grid.classList.toggle("is-all-mode", isAll);
    const orgSet = new Set(p.allowed_orgs || []);
    form.querySelectorAll(`.adm-org-cb[data-prefix="${prefix}"]`).forEach((cb) => {
      cb.checked = isAll || orgSet.has(cb.value);
    });
    if (bridge && bridge.syncCustomSelects) bridge.syncCustomSelects(form);
    toast(`已套用「${p.name}」分区配置`);
  }

  function openEditPartitionModal(accountId) {
    const target = adminState.accounts.find((a) => a.id === accountId);
    if (!target || !bridge || !bridge.openModal) return;
    bridge.openModal(`
      <div class="modal-head">
        <h3>配置账号分区 · ${esc(target.display_name)}</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <form id="admEditPartForm">
        <input type="hidden" name="account_id" value="${esc(target.id)}" />
        ${renderPartitionSelectorBlock("ep", target)}
        <div class="sec-actions" style="margin-top:16px">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" type="submit">保存分区权限</button>
        </div>
      </form>
    `, true);
  }

  function openCreateAccountModal() {
    if (!bridge || !bridge.openModal) return;
    bridge.openModal(`
      <div class="modal-head">
        <h3>新建分区账号</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <form id="admCreateAccForm">
        <div class="form-grid" style="margin-bottom:12px">
          <div class="field">
            <label for="caNick">账号昵称</label>
            <input class="input" id="caNick" name="display_name" required maxlength="24" placeholder="如：王同学（高二）" />
          </div>
          <div class="field">
            <label for="caPw">初始登录密码（至少 6 位）</label>
            <input class="input" id="caPw" name="password" type="text" required minlength="6" maxlength="72" placeholder="首次登录后会提醒用户改密" />
          </div>
          <div class="field">
            <label for="caPhone">手机号（四选一必填）</label>
            <input class="input" id="caPhone" name="phone" maxlength="15" placeholder="11 位手机号" />
          </div>
          <div class="field">
            <label for="caWechat">微信 ID（选填）</label>
            <input class="input" id="caWechat" name="wechat_id" maxlength="20" placeholder="微信号" />
          </div>
          <div class="field">
            <label for="caUsername">用户名（选填）</label>
            <input class="input" id="caUsername" name="username" maxlength="24" placeholder="易记用户名" />
          </div>
          <div class="field">
            <label for="caEmail">邮箱（选填）</label>
            <input class="input" id="caEmail" name="email" type="email" maxlength="120" placeholder="name@example.com" />
          </div>
        </div>
        ${renderPartitionSelectorBlock("ca", {
          partition_name: "上海高考核心区",
          allowed_stages: ["senior"],
          allowed_orgs: (adminState.overview?.presets?.[1]?.allowed_orgs) || ["*"],
          min_star_rating: 0,
          can_upload: 1,
        })}
        <div class="sec-actions" style="margin-top:16px">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" type="submit">创建账号</button>
        </div>
      </form>
    `, true);
  }

  function openCreateInviteModal() {
    if (!bridge || !bridge.openModal) return;
    bridge.openModal(`
      <div class="modal-head">
        <h3>生成分区邀请码</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <form id="admCreateInvForm">
        <div class="form-grid" style="margin-bottom:12px">
          <div class="field">
            <label for="ciCode">邀请码（留空自动生成随机码）</label>
            <input class="input" id="ciCode" name="code" maxlength="24" placeholder="如：XY-2027 或留空自动生成" style="text-transform:uppercase" />
          </div>
          <div class="field">
            <label for="ciLabel">用途备注</label>
            <input class="input" id="ciLabel" name="label" maxlength="48" placeholder="如：XY高二英语专班邀请码" />
          </div>
          <div class="field">
            <label for="ciMax">最大使用次数（0 表示不限）</label>
            <input class="input" id="ciMax" name="max_uses" type="number" min="0" max="10000" value="30" />
          </div>
          <div class="field">
            <label for="ciDays">有效天数（0 表示长期有效）</label>
            <input class="input" id="ciDays" name="expires_days" type="number" min="0" max="3650" value="30" />
          </div>
        </div>
        ${renderPartitionSelectorBlock("ci", {
          partition_name: "XY校园专属区",
          allowed_stages: ["senior"],
          allowed_orgs: (adminState.overview?.presets?.[2]?.allowed_orgs) || ["*"],
          min_star_rating: 0,
          can_upload: 1,
        })}
        <div class="sec-actions" style="margin-top:16px">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" type="submit">立即生成邀请码</button>
        </div>
      </form>
    `, true);
  }

  function openResetPasswordModal(accountId, displayName) {
    if (!bridge || !bridge.openModal) return;
    bridge.openModal(`
      <div class="modal-head">
        <h3>重置登录密码 · ${esc(displayName)}</h3>
        <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">关闭</button>
      </div>
      <form id="admResetPwForm" class="form-grid">
        <input type="hidden" name="account_id" value="${esc(accountId)}" />
        <div class="field full">
          <label for="admNewPwInp">设置新的临时密码（至少 6 位，重置后将立即踢出旧会话）</label>
          <input class="input" id="admNewPwInp" name="new_password" type="text" required minlength="6" maxlength="72" placeholder="例如：Zx202688" />
        </div>
        <div class="field full sec-actions">
          <button class="btn btn-secondary" data-action="close-modal" type="button">取消</button>
          <button class="btn btn-primary" type="submit">确认重置密码</button>
        </div>
      </form>
    `, false);
  }

  // ── 5. 全局事件绑定（不干扰 app.js 原有动作） ────────────

  function bindAuthAdminEvents() {
    document.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-auth-action]");
      if (!el) return;
      const act = el.dataset.authAction;

      if (act === "set-mode") {
        authUi.mode = el.dataset.mode === "register" ? "register" : "login";
        authUi.errorMsg = "";
        renderAuthGate();
        await refreshCaptcha();
      } else if (act === "set-reg-type") {
        authUi.regType = el.dataset.type || "phone";
        authUi.errorMsg = "";
        renderAuthGate();
        await refreshCaptcha();
      } else if (act === "demo-reenter") {
        try { localStorage.removeItem("zx_demo_logged_out"); } catch (_) {}
        await checkAuthAndBoot();
      } else if (act === "refresh-captcha") {
        await refreshCaptcha();
      } else if (act === "toggle-pw") {
        const inp = document.getElementById(el.dataset.target || "");
        if (inp) {
          const isPw = inp.type === "password";
          inp.type = isPw ? "text" : "password";
          el.textContent = isPw ? "隐藏" : "显示";
        }
      } else if (act === "adm-sub") {
        adminState.sub = el.dataset.sub || "accounts";
        renderAdminPanel(true);
      } else if (act === "adm-refresh") {
        await loadAdminData();
        toast("后台数据已刷新");
      } else if (act === "adm-search-acc") {
        adminState.q = ($("#admAccSearch")?.value || "").trim();
        adminState.status = ($("#admAccStatus")?.value || "").trim();
        await loadAdminData();
      } else if (act === "adm-open-create-acc") {
        openCreateAccountModal();
      } else if (act === "adm-open-create-invite") {
        openCreateInviteModal();
      } else if (act === "adm-edit-partition") {
        openEditPartitionModal(el.dataset.id);
      } else if (act === "adm-reset-pw") {
        openResetPasswordModal(el.dataset.id, el.dataset.name || "");
      } else if (act === "adm-toggle-status") {
        const nextSt = el.dataset.next;
        try {
          await reqApi("/api/admin/accounts/update", {
            method: "POST",
            body: { account_id: el.dataset.id, status: nextSt },
          });
          toast(nextSt === "disabled" ? "已停用该账号并强制下线" : "已重新启用该账号");
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (act === "adm-toggle-invite") {
        try {
          await reqApi("/api/admin/invites/toggle", {
            method: "POST",
            body: { id: Number(el.dataset.id), action: el.dataset.op || "toggle" },
          });
          toast(el.dataset.op === "delete" ? "已删除邀请码" : "已切换邀请码状态");
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (act === "apply-preset") {
        applyPresetToForm(el.dataset.prefix, el.dataset.preset);
      } else if (act === "copy-text") {
        const txt = el.dataset.text || "";
        let ok = false;
        if (bridge && bridge.copyText) {
          ok = await bridge.copyText(txt);
        } else {
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(txt);
              ok = true;
            }
          } catch (_) {}
          if (!ok) {
            try {
              const ta = document.createElement("textarea");
              ta.value = txt;
              ta.setAttribute("readonly", "");
              ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
              document.body.appendChild(ta);
              ta.select();
              ok = Boolean(document.execCommand && document.execCommand("copy"));
              document.body.removeChild(ta);
            } catch (_) {}
          }
        }
        toast(ok ? `已复制：${txt}` : `请手动复制：${txt}`);
      }
    });

    document.addEventListener("change", (e) => {
      const cb = e.target;
      if (cb && cb.dataset && cb.dataset.authAction === "toggle-all-orgs") {
        const prefix = cb.dataset.prefix;
        const grid = $(`#${prefix}OrgGrid`);
        if (grid) grid.classList.toggle("is-all-mode", cb.checked);
        document.querySelectorAll(`.adm-org-cb[data-prefix="${prefix}"]`).forEach((x) => {
          if (cb.checked) x.checked = true;
        });
      }
    });

    document.addEventListener("submit", async (e) => {
      const form = e.target;
      if (!form || !form.id) return;

      if (form.id === "authLoginForm") {
        e.preventDefault();
        await handleLoginSubmit(form);
      } else if (form.id === "authRegisterForm") {
        e.preventDefault();
        await handleRegisterSubmit(form);
      } else if (form.id === "secBindingsForm") {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          const res = await reqApi("/api/auth/bindings", {
            method: "POST",
            body: {
              display_name: String(fd.get("display_name") || "").trim(),
              username: String(fd.get("username") || "").trim(),
              phone: String(fd.get("phone") || "").trim(),
              wechat_id: String(fd.get("wechat_id") || "").trim(),
              email: String(fd.get("email") || "").trim(),
              current_password: String(fd.get("current_password") || ""),
            },
          });
          if (bridge && bridge.onAccountUpdated) bridge.onAccountUpdated(res.account);
          toast("账号绑定信息已更新");
          openAccountSecurityModal();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "secPasswordForm") {
        e.preventDefault();
        const fd = new FormData(form);
        const np1 = String(fd.get("new_password") || "");
        const np2 = String(fd.get("new_password2") || "");
        if (np1 !== np2) {
          toast("两次输入的新密码不一致");
          return;
        }
        try {
          const res = await reqApi("/api/auth/password", {
            method: "POST",
            body: {
              current_password: String(fd.get("current_password") || ""),
              new_password: np1,
            },
          });
          if (bridge && bridge.onAccountUpdated) bridge.onAccountUpdated(res.account, res.csrf_token);
          toast("密码修改成功，旧设备会话已自动失效");
          if (bridge && bridge.closeModal) bridge.closeModal();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "admEditPartForm") {
        e.preventDefault();
        const fd = new FormData(form);
        const part = collectPartitionFromForm(form, "ep");
        try {
          await reqApi("/api/admin/accounts/update", {
            method: "POST",
            body: { account_id: String(fd.get("account_id") || ""), ...part },
          });
          toast("已更新账号分区权限");
          if (bridge && bridge.closeModal) bridge.closeModal();
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "admCreateAccForm") {
        e.preventDefault();
        const fd = new FormData(form);
        const part = collectPartitionFromForm(form, "ca");
        try {
          await reqApi("/api/admin/accounts/create", {
            method: "POST",
            body: {
              display_name: String(fd.get("display_name") || "").trim(),
              password: String(fd.get("password") || ""),
              phone: String(fd.get("phone") || "").trim(),
              wechat_id: String(fd.get("wechat_id") || "").trim(),
              username: String(fd.get("username") || "").trim(),
              email: String(fd.get("email") || "").trim(),
              ...part,
            },
          });
          toast("新分区账号创建成功");
          if (bridge && bridge.closeModal) bridge.closeModal();
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "admCreateInvForm") {
        e.preventDefault();
        const fd = new FormData(form);
        const part = collectPartitionFromForm(form, "ci");
        try {
          const res = await reqApi("/api/admin/invites/create", {
            method: "POST",
            body: {
              code: String(fd.get("code") || "").trim().toUpperCase(),
              label: String(fd.get("label") || "").trim(),
              max_uses: Number(fd.get("max_uses") || 0),
              expires_days: Number(fd.get("expires_days") || 0),
              ...part,
            },
          });
          toast(`邀请码 ${res.code} 已生成`);
          if (bridge && bridge.closeModal) bridge.closeModal();
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "admResetPwForm") {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await reqApi("/api/admin/accounts/reset_password", {
            method: "POST",
            body: {
              account_id: String(fd.get("account_id") || ""),
              new_password: String(fd.get("new_password") || ""),
            },
          });
          toast("已重置该账号密码并注销其旧会话");
          if (bridge && bridge.closeModal) bridge.closeModal();
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      } else if (form.id === "admPolicyForm") {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await reqApi("/api/admin/policy", {
            method: "POST",
            body: {
              allow_self_register: Boolean(fd.get("allow_self_register")),
              exclude_restricted_orgs: Boolean(fd.get("exclude_restricted_orgs")),
              default_can_upload: Boolean(fd.get("default_can_upload")),
              default_min_star_rating: Number(fd.get("default_min_star_rating") || 0),
            },
          });
          toast("注册与默认分区策略已保存");
          await loadAdminData();
        } catch (err) {
          toast(err.message);
        }
      }
    });
  }

  bindAuthAdminEvents();

  window.ZXAuth = {
    initBridge(b) {
      bridge = b;
    },
    checkAuthAndBoot,
    showAuthGate,
    openAccountSecurityModal,
    renderAdminPanel(forceReload = false) {
      if (forceReload) {
        adminState.overview = null;
        loadAdminData();
      } else {
        renderAdminPanel(false);
      }
    },
    clearAdminCache,
    logout,
  };
})();
