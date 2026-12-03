/* PayPulse Stage 2 Interactive Prototype Controller
 * Hash routes: #/, #/platform, #/integrations, #/solutions, #/login, #/onboarding, #/app/<view>
 */

(function () {
  const DATA = window.PAYPULSE_DATA;

  const state = {
    route: "#/",
    simScenario: "overdue_scan",
    simApproved: false,
    pipelineStage: 0,
    bentoFilter: "all",
    bentoCompany: "indus-microfinance",
    roleTab: "officer",
    solutionIndustry: "microfinance",
    cadenceIndex: 0,
    activeCompanySlug: "indus-microfinance",
    dueQueueTab: "overdue",
    upcomingDays: 7,
    borrowerSubTab: "loans",
    mobileMenuOpen: false,
    dashSidebarOpen: false,
    modalType: null, // 'dispatch' | 'new_loan' | null
    modalReminderId: null,
    dispatchedIds: {},
    syncToast: ""
  };

  /* -------------------- Utilities -------------------- */
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMoney(amount, currency) {
    const num = Number(amount || 0);
    if (currency === "USD") {
      return "$" + num.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    }
    return currency + " " + num.toLocaleString("en-US");
  }

  function iconSvg(name, size = 18) {
    const props = `width="${size}" height="${size}" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
    const paths = {
      arrowUpRight: `<line x1="64" y1="192" x2="192" y2="64"/><polyline points="88 64 192 64 192 168"/>`,
      arrowRight: `<line x1="40" y1="128" x2="216" y2="128"/><polyline points="144 56 216 128 144 200"/>`,
      shieldCheck: `<path d="M216,112V56a8,8,0,0,0-8-8H48a8,8,0,0,0-8,8v56c0,96,88,120,88,120S216,208,216,112Z"/><polyline points="88 136 112 160 168 104"/>`,
      sparkles: `<path d="M128,24l18,54,54,18-54,18-18,54-18-54L56,96l54-18Z"/><path d="M196,156l10,28,28,10-28,10-10,28-10-28-28-10,28-10Z"/>`,
      building: `<path d="M16,216H240"/><path d="M144,216V40a8,8,0,0,0-8-8H40a8,8,0,0,0-8,8V216"/><path d="M224,216V104a8,8,0,0,0-8-8H144"/><line x1="64" y1="72" x2="88" y2="72"/><line x1="64" y1="112" x2="88" y2="112"/><line x1="64" y1="152" x2="88" y2="152"/><line x1="176" y1="136" x2="192" y2="136"/><line x1="176" y1="176" x2="192" y2="176"/>`,
      wallet: `<path d="M40,64V192a16,16,0,0,0,16,16H208a8,8,0,0,0,8-8V88a8,8,0,0,0-8-8H56a16,16,0,0,1,0-32H192"/>`,
      clock: `<circle cx="128" cy="128" r="96"/><polyline points="128 72 128 128 184 128"/>`,
      chatCircle: `<path d="M45.4,177A95.9,95.9,0,1,1,79,210.6L45.8,220a7.9,7.9,0,0,1-9.8-9.8Z"/>`,
      send: `<path d="M224,128a96,96,0,0,1-144,83.2L45.8,220a7.9,7.9,0,0,1-9.8-9.8L44.8,176A96,96,0,1,1,224,128Z"/><polyline points="96 128 116 148 164 100"/>`,
      table: `<rect x="32" y="48" width="192" height="160" rx="8"/><line x1="32" y1="104" x2="224" y2="104"/><line x1="32" y1="156" x2="224" y2="156"/><line x1="96" y1="104" x2="96" y2="208"/>`,
      envelope: `<rect x="32" y="56" width="192" height="144" rx="8"/><polyline points="224 56 128 144 32 56"/>`,
      gear: `<circle cx="128" cy="128" r="40"/><path d="M128,24V48M128,208v24M48,128H24M232,128H208M60.6,60.6l17,17M178.4,178.4l17,17M195.4,60.6l-17,17M77.6,178.4l-17,17"/>`,
      users: `<circle cx="96" cy="108" r="36"/><path d="M32,208c8.8-24.6,34.4-44,64-44s55.2,19.4,64,44"/><path d="M168,75.4a32,32,0,0,1,0,61.2"/><path d="M176,164c23.2,4.4,41.6,19.2,48,44"/>`,
      check: `<polyline points="40 144 96 200 224 72"/>`,
      refresh: `<polyline points="176 48 216 48 216 88"/><path d="M216,48l-38,38A80,80,0,1,0,194,168"/>`,
      plus: `<line x1="40" y1="128" x2="216" y2="128"/><line x1="128" y1="40" x2="128" y2="216"/>`,
      menu: `<line x1="40" y1="128" x2="216" y2="128"/><line x1="40" y1="64" x2="216" y2="64"/><line x1="40" y1="192" x2="216" y2="192"/>`,
      close: `<line x1="184" y1="72" x2="72" y2="184"/><line x1="72" y1="72" x2="184" y2="184"/>`,
      layers: `<polygon points="128 32 32 88 128 144 224 88 128 32"/><polyline points="32 136 128 192 224 136"/>`
    };
    return `<svg ${props}>${paths[name] || paths.sparkles}</svg>`;
  }

  function statusBadgeForBucket(bucket, daysDelta) {
    if (bucket === "overdue") {
      return `<span class="status-pill status-danger">Overdue ${Math.abs(daysDelta)}d</span>`;
    }
    if (bucket === "due_today") {
      return `<span class="status-pill status-warning">Due Today</span>`;
    }
    if (bucket === "upcoming") {
      return `<span class="status-pill status-info">Upcoming (${daysDelta}d)</span>`;
    }
    return `<span class="status-pill status-emerald">Settled</span>`;
  }

  function getActiveCompany() {
    return DATA.companies[state.activeCompanySlug] || DATA.companies["indus-microfinance"];
  }

  /* -------------------- Shared Public Chrome -------------------- */
  function renderPublicNav(currentRoute) {
    const links = [
      { hash: "#/", label: "Overview" },
      { hash: "#/platform", label: "Capabilities" },
      { hash: "#/integrations", label: "Google & Channels" },
      { hash: "#/solutions", label: "Lending Teams" }
    ];

    return `
      <header class="public-nav-wrapper">
        <nav class="public-nav-pill" aria-label="Primary navigation">
          <a href="#/" class="brand-lockup">
            <span class="brand-mark">${iconSvg("sparkles", 18)}</span>
            <span>PayPulse</span>
            <span class="status-pill status-emerald" style="font-size:10px;padding:2px 8px;">Agentic SaaS</span>
          </a>

          <div class="nav-links-row">
            ${links
              .map(
                (l) =>
                  `<a href="${l.hash}" class="nav-link-pill ${currentRoute === l.hash ? "active" : ""}">${l.label}</a>`
              )
              .join("")}
          </div>

          <div class="nav-actions-row">
            <a href="#/login" class="nav-signin-btn">Company Sign In</a>
            <a href="#/app/overview" class="btn-pill btn-pill-primary" style="min-height:40px;padding:4px 6px 4px 16px;font-size:13px;">
              <span>Open Dashboard</span>
              <span class="btn-icon-nest" style="width:30px;height:30px;">${iconSvg("arrowUpRight", 15)}</span>
            </a>
          </div>

          <button type="button" id="hamburgerToggle" class="hamburger-btn" aria-label="Toggle navigation menu" aria-expanded="${state.mobileMenuOpen}">
            <span class="hamburger-line top"></span>
            <span class="hamburger-line bottom"></span>
          </button>
        </nav>
      </header>

      <div id="mobileOverlayMenu" class="mobile-menu-overlay ${state.mobileMenuOpen ? "open" : ""}" aria-hidden="${!state.mobileMenuOpen}">
        <div>
          <div style="font-size:11px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.14em;color:#94a3b8;margin-bottom:14px;">Navigation</div>
          ${links
            .map(
              (l) => `
              <a href="${l.hash}" class="mobile-nav-item" data-close-mobile>
                <span>${l.label}</span>
                <span>${iconSvg("arrowRight", 20)}</span>
              </a>`
            )
            .join("")}
          <a href="#/login" class="mobile-nav-item" data-close-mobile>
            <span>Company Sign In & Onboarding</span>
            <span>${iconSvg("arrowRight", 20)}</span>
          </a>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <a href="#/app/overview" class="btn-pill btn-pill-primary" style="justify-content:space-between;" data-close-mobile>
            <span>Enter Multi-Company Dashboard</span>
            <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
          </a>
        </div>
      </div>
    `;
  }

  function renderPublicFooter() {
    return `
      <footer class="site-footer">
        <div class="container-editorial">
          <div class="footer-grid">
            <div>
              <div class="brand-lockup" style="color:#ffffff;margin-bottom:12px;">
                <span class="brand-mark">${iconSvg("sparkles", 18)}</span>
                <span>PayPulse</span>
              </div>
              <p style="font-size:14px;line-height:1.65;color:#94a3b8;max-width:38ch;margin:0 0 18px;">
                Autonomous AI payment recovery and loan return operations for lending organizations. Multi-tenant company isolation, Google ecosystem sync, and human-approved WhatsApp delivery.
              </p>
              <div class="status-pill status-emerald" style="background:rgba(16,185,129,0.12);color:#6ee7b7;border-color:rgba(16,185,129,0.3);">
                <span class="pulse-dot pulse-dot-bright"></span>
                <span>Stage 2 Interactive Visual Prototype</span>
              </div>
            </div>

            <div>
              <div style="font-size:12px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.1em;color:#ffffff;margin-bottom:14px;">Website</div>
              <div style="display:flex;flex-direction:column;gap:10px;font-size:14px;">
                <a href="#/">Flagship Homepage</a>
                <a href="#/platform">Agent Capabilities</a>
                <a href="#/integrations">Google & Channels</a>
                <a href="#/solutions">Lending Teams</a>
              </div>
            </div>

            <div>
              <div style="font-size:12px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.1em;color:#ffffff;margin-bottom:14px;">Company Portal</div>
              <div style="display:flex;flex-direction:column;gap:10px;font-size:14px;">
                <a href="#/login">Company Sign In</a>
                <a href="#/onboarding">Register New Company</a>
                <a href="#/app/overview">Live Dashboard Demo</a>
                <a href="#/app/borrowers">Borrowers & Loans</a>
              </div>
            </div>

            <div>
              <div style="font-size:12px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.1em;color:#ffffff;margin-bottom:14px;">Live Verification</div>
              <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;color:#94a3b8;">
                <span>Frontend: paypulse-omega.vercel.app</span>
                <span>WhatsApp: Green-API + Meta Cloud API</span>
                <span>Human Gate: reviewer_confirmed</span>
                <span>Planned: Full Google Stack + Multi-Tenant DB</span>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;padding-top:24px;font-size:12.5px;color:#64748b;">
            <span>PayPulse Agentic Operations Platform — Prototype Preview</span>
            <span>Tokens: Emerald Ledger (#059669) + Obsidian AI Surfaces (#0F172A)</span>
          </div>
        </div>
      </footer>
    `;
  }

  /* -------------------- Page 1: Flagship Homepage -------------------- */
  function renderHomepage() {
    const sim = DATA.simScenarios[state.simScenario];
    const stage = DATA.pipelineStages[state.pipelineStage];
    const bentoCompany = DATA.companies[state.bentoCompany];
    const filteredLoans = bentoCompany.loans.filter((l) =>
      state.bentoFilter === "all" ? true : l.dueBucket === state.bentoFilter
    );
    const role = DATA.rolesShowcase[state.roleTab];

    return `
      ${renderPublicNav("#/")}

      <main>
        <!-- HERO: Editorial Split + Gemini-Caliber Interactive Agent Simulator -->
        <section class="hero-section">
          <div class="container-editorial">
            <div class="hero-split-grid">
              <div>
                <span class="eyebrow-pill">
                  <span class="pulse-dot"></span>
                  <span>Autonomous Recovery Agent + Multi-Company SaaS</span>
                </span>

                <h1 class="hero-title">
                  Autonomous AI for loan returns, built with human control.
                </h1>

                <p class="hero-lead">
                  Every lending company gets its own isolated dashboard to track borrowers, loan principals, installment return dates, and personalized WhatsApp reminders — powered by Google integrations and real delivery verification.
                </p>

                <div class="hero-cta-cluster">
                  <a href="#/app/overview" class="btn-pill btn-pill-primary">
                    <span>Launch Company Dashboard</span>
                    <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
                  </a>
                  <a href="#/platform" class="btn-secondary-link">
                    <span>Explore Agent Workflow</span>
                    <span>${iconSvg("arrowRight", 15)}</span>
                  </a>
                </div>

                <div class="hero-trust-strip">
                  <div class="hero-trust-item">
                    <span style="color:var(--color-primary);display:inline-flex;">${iconSvg("shieldCheck", 18)}</span>
                    <span>Mandatory Human Approval Gate</span>
                  </div>
                  <div class="hero-trust-item">
                    <span style="color:var(--color-primary);display:inline-flex;">${iconSvg("building", 18)}</span>
                    <span>Isolated Dashboard Per Company</span>
                  </div>
                  <div class="hero-trust-item">
                    <span style="color:var(--color-primary);display:inline-flex;">${iconSvg("table", 18)}</span>
                    <span>Google Gemini + Sheets + Sign-In</span>
                  </div>
                  <div class="hero-trust-item">
                    <span style="color:var(--color-primary);display:inline-flex;">${iconSvg("send", 18)}</span>
                    <span>Live Green-API & Meta Receipts</span>
                  </div>
                </div>
              </div>

              <!-- Interactive Obsidian Simulator -->
              <div class="bezel-dark-outer">
                <div class="bezel-dark-inner">
                  <div class="sim-header">
                    <div style="display:flex;align-items:center;gap:10px;">
                      <span class="eyebrow-pill eyebrow-pill-dark">
                        <span class="pulse-dot pulse-dot-bright"></span>
                        <span>Live Agent Trace</span>
                      </span>
                    </div>
                    <span class="font-mono" style="font-size:11.5px;color:#94a3b8;">${esc(sim.modelTag)}</span>
                  </div>

                  <div class="sim-body">
                    <div class="sim-scenario-tabs" role="tablist" aria-label="Simulator scenarios">
                      ${Object.values(DATA.simScenarios)
                        .map(
                          (sc) => `
                        <button type="button"
                          class="sim-tab-btn ${state.simScenario === sc.id ? "active" : ""}"
                          data-sim-tab="${sc.id}">
                          ${esc(sc.tabLabel)}
                        </button>`
                        )
                        .join("")}
                    </div>

                    <div class="sim-prompt-box">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                        <span style="font-size:11px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.08em;color:#6ee7b7;">${esc(sim.companyBadge)}</span>
                        <span style="font-size:11px;font-family:var(--font-mono);color:#94a3b8;">SSE Stream</span>
                      </div>
                      <div style="font-size:13.5px;color:#f1f5f9;font-weight:500;">"${esc(sim.userPrompt)}"</div>
                    </div>

                    <div>
                      ${sim.steps
                        .map(
                          (st, idx) => `
                        <div class="sim-trace-step">
                          <span style="width:22px;height:22px;border-radius:6px;background:rgba(52,211,153,0.16);color:#6ee7b7;font-family:var(--font-mono);font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                            ${idx + 1}
                          </span>
                          <div style="min-width:0;flex:1;">
                            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                              <span class="font-mono" style="font-size:12px;color:#a7f3d0;font-weight:600;">${esc(st.tool)}()</span>
                              <span class="font-mono" style="font-size:11px;color:#94a3b8;">${esc(st.latency)}</span>
                            </div>
                            <div style="font-size:12.5px;color:#cbd5e1;margin-top:3px;line-height:1.45;">${esc(st.detail)}</div>
                          </div>
                        </div>`
                        )
                        .join("")}
                    </div>

                    <div class="sim-draft-card">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                        <span style="font-size:12px;font-weight:700;color:#6ee7b7;">Prepared Draft -> ${esc(sim.draftTarget)}</span>
                      </div>
                      <p style="margin:0;font-size:13px;line-height:1.55;color:#e2e8f0;font-style:italic;">
                        "${esc(sim.draftMessage)}"
                      </p>

                      <div class="sim-approve-row">
                        <span style="font-size:12px;color:#94a3b8;">
                          ${state.simApproved
                            ? `Receipt ID <span class="font-mono" style="color:#6ee7b7;">${esc(sim.sentReceipt.messageId)}</span> — ${esc(sim.sentReceipt.status)}`
                            : esc(sim.gateNote)}
                        </span>
                        <button type="button" id="simApproveBtn" class="btn-sim-approve ${state.simApproved ? "dispatched" : ""}">
                          ${iconSvg(state.simApproved ? "check" : "send", 15)}
                          <span>${state.simApproved ? "Dispatched & Verified" : "Approve & Dispatch"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 2: Interactive 6-Stage Autonomous Recovery Loop -->
        <section class="section-breath">
          <div class="container-editorial">
            <div class="section-header-split" data-reveal>
              <div>
                <span class="eyebrow-pill">End-to-End Architecture</span>
                <h2 class="section-title">How PayPulse operates from loan entry to verified receipt.</h2>
              </div>
              <p class="section-subtitle">
                Unlike generic chatbots, PayPulse binds deterministic loan database math with AI message drafting and a strict operator approval boundary.
              </p>
            </div>

            <div class="pipeline-layout" data-reveal>
              <div class="pipeline-steps-rail" role="tablist" aria-label="Autonomous workflow stages">
                ${DATA.pipelineStages
                  .map(
                    (st, idx) => `
                  <button type="button" class="pipeline-step-btn ${state.pipelineStage === idx ? "active" : ""}" data-pipeline-idx="${idx}">
                    <span class="step-num-badge">${esc(st.num)}</span>
                    <div style="flex:1;min-width:0;">
                      <div style="font-family:var(--font-heading);font-weight:700;font-size:15px;color:var(--color-ink);">${esc(st.title)}</div>
                      <div style="font-size:12.5px;color:var(--color-ink-muted);margin-top:2px;">Stage ${esc(st.num)} · ${esc(st.shortTag)}</div>
                    </div>
                    <span style="color:var(--color-ink-muted);display:inline-flex;">${iconSvg("arrowRight", 16)}</span>
                  </button>`
                  )
                  .join("")}
              </div>

              <div class="bezel-outer">
                <div class="bezel-inner" style="padding:32px;display:flex;flex-direction:column;justify-content:space-between;gap:24px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
                      <span class="eyebrow-pill">Stage ${esc(stage.num)} Inspection</span>
                      <span class="status-pill status-emerald">${esc(stage.shortTag)} Verified</span>
                    </div>
                    <h3 style="font-size:24px;font-weight:800;margin-bottom:12px;">${esc(stage.title)}</h3>
                    <p style="font-size:15.5px;color:var(--color-ink-secondary);line-height:1.65;margin:0 0 24px;">
                      ${esc(stage.summary)}
                    </p>

                    <div style="background:var(--color-obsidian-panel);color:#e2e8f0;border-radius:16px;padding:18px 20px;border:1px solid rgba(15,23,42,0.12);">
                      <div style="font-family:var(--font-mono);font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6ee7b7;margin-bottom:10px;">
                        ${esc(stage.payloadTitle)}
                      </div>
                      <pre class="font-mono" style="margin:0;font-size:12.5px;line-height:1.65;white-space:pre-wrap;color:#f1f5f9;">${esc(stage.codeLines.join("\n"))}</pre>
                    </div>
                  </div>

                  <div style="display:flex;align-items:center;gap:10px;padding-top:16px;border-top:1px solid var(--color-border);font-size:13.5px;color:var(--color-ink-secondary);">
                    <span style="color:var(--color-primary);display:inline-flex;">${iconSvg("shieldCheck", 18)}</span>
                    <span><strong>Invariant:</strong> ${esc(stage.rule)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 3: What It Covers — Asymmetrical Bento (Zero 3-Card Symmetry) -->
        <section class="section-breath" style="background:var(--color-surface);border-block:1px solid var(--color-border);">
          <div class="container-editorial">
            <div class="section-header-split" data-reveal>
              <div>
                <span class="eyebrow-pill">Core Platform Coverage</span>
                <h2 class="section-title">One system for borrowers, loan returns, and multi-company control.</h2>
              </div>
              <p class="section-subtitle">
                Inspect live interactive widgets below to see how each company manages active loans, return schedules, and honest delivery logs.
              </p>
            </div>

            <div class="bento-asymmetric" data-reveal>
              <!-- Wide Tile (8 cols): Loan Portfolio & Return Schedule -->
              <div class="bezel-outer span-8">
                <div class="bezel-inner bento-card-pad">
                  <div>
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
                      <div>
                        <span class="font-mono" style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:var(--color-primary-ink);font-weight:600;">Loan & Return Engine</span>
                        <h3 style="font-size:21px;font-weight:800;margin-top:4px;">Active Borrower Loans — ${esc(bentoCompany.name)}</h3>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${[
                          { id: "all", label: "All" },
                          { id: "overdue", label: "Overdue" },
                          { id: "due_today", label: "Due Today" },
                          { id: "upcoming", label: "Upcoming" }
                        ]
                          .map(
                            (f) => `
                          <button type="button" class="status-pill ${state.bentoFilter === f.id ? "status-emerald" : "status-neutral"}" style="cursor:pointer;min-height:32px;padding:4px 12px;" data-bento-filter="${f.id}">
                            ${f.label}
                          </button>`
                          )
                          .join("")}
                      </div>
                    </div>

                    <div class="data-table-wrap">
                      <table class="ledger-table">
                        <thead>
                          <tr>
                            <th>Loan Ref</th>
                            <th>Borrower</th>
                            <th>Principal + Return</th>
                            <th>Next Return</th>
                            <th>Due Date</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${filteredLoans
                            .slice(0, 4)
                            .map(
                              (ln) => `
                            <tr>
                              <td class="font-mono" style="font-weight:600;">${esc(ln.loanRef)}</td>
                              <td>
                                <div style="font-weight:600;color:var(--color-ink);">${esc(ln.borrowerName)}</div>
                                <div class="font-mono" style="font-size:11.5px;color:var(--color-ink-muted);">${esc(ln.phone)}</div>
                              </td>
                              <td class="font-mono">${formatMoney(ln.principal, bentoCompany.currency)} + ${formatMoney(ln.returnAmount, bentoCompany.currency)}</td>
                              <td class="font-mono" style="font-weight:700;">${formatMoney(ln.nextDueAmount, bentoCompany.currency)}</td>
                              <td class="font-mono">${esc(ln.dueDate)}</td>
                              <td>${statusBadgeForBucket(ln.dueBucket, ln.daysDelta)}</td>
                            </tr>`
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <span style="font-size:13px;color:var(--color-ink-muted);">Tracks disbursed principal, markup/return balance, installment # and partial payments.</span>
                    <a href="#/app/borrowers" class="btn-secondary-link" style="min-height:36px;padding:6px 14px;font-size:12.5px;">Open Full Ledger</a>
                  </div>
                </div>
              </div>

              <!-- Side Tile (4 cols): Human Gate Shield -->
              <div class="bezel-dark-outer span-4">
                <div class="bezel-dark-inner bento-card-pad">
                  <div>
                    <span class="eyebrow-pill eyebrow-pill-dark">Strict Guardrail</span>
                    <h3 style="font-size:21px;font-weight:800;color:#ffffff;margin-top:14px;margin-bottom:10px;">
                      Zero unapproved messages leave your company.
                    </h3>
                    <p style="font-size:14px;color:#cbd5e1;line-height:1.65;margin:0 0 20px;">
                      Every AI-drafted return reminder enters a staging state until an authorized team member inspects the recipient, amount, and copy.
                    </p>
                  </div>

                  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:16px;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:12px;color:#94a3b8;">
                      <span>Dispatch Policy</span>
                      <span class="font-mono" style="color:#6ee7b7;">ENFORCED</span>
                    </div>
                    <div class="font-mono" style="font-size:12.5px;color:#f1f5f9;">
                      reviewer_confirmed === true
                    </div>
                    <div style="font-size:12px;color:#94a3b8;margin-top:8px;">
                      Dry-Run Preview available prior to every live WhatsApp API call.
                    </div>
                  </div>
                </div>
              </div>

              <!-- Tile (5 cols): Honest Delivery Telemetry -->
              <div class="bezel-outer span-5">
                <div class="bezel-inner bento-card-pad">
                  <div>
                    <span class="font-mono" style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:var(--color-primary-ink);font-weight:600;">Delivery Integrity</span>
                    <h3 style="font-size:21px;font-weight:800;margin-top:4px;margin-bottom:10px;">
                      Honest receipt tracking from queue to read.
                    </h3>
                    <p style="font-size:14px;color:var(--color-ink-secondary);line-height:1.6;margin:0 0 18px;">
                      PayPulse never marks an accepted queue request as "Delivered" prematurely. Live webhooks and Sync Delivery expose true handset delivery.
                    </p>

                    <div style="display:flex;flex-direction:column;gap:8px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--color-canvas);border:1px solid var(--color-border);">
                        <span style="font-size:13px;font-weight:600;">1. Queued (Unconfirmed)</span>
                        <span class="status-pill status-warning">API Accepted</span>
                      </div>
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--color-canvas);border:1px solid var(--color-border);">
                        <span style="font-size:13px;font-weight:600;">2. Sent -> Delivered</span>
                        <span class="status-pill status-emerald">Webhook Verified</span>
                      </div>
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--color-canvas);border:1px solid var(--color-border);">
                        <span style="font-size:13px;font-weight:600;">3. Failed Delivery</span>
                        <span class="status-pill status-danger">Exact Failure Reason</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Wide Tile (7 cols): Multi-Company Tenant Isolation -->
              <div class="bezel-outer span-7">
                <div class="bezel-inner bento-card-pad">
                  <div>
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
                      <div>
                        <span class="font-mono" style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:var(--color-primary-ink);font-weight:600;">Multi-Company Workspace</span>
                        <h3 style="font-size:21px;font-weight:800;margin-top:4px;">Each company runs its own isolated dashboard</h3>
                      </div>
                    </div>

                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
                      ${Object.values(DATA.companies)
                        .map(
                          (cmp) => `
                        <button type="button"
                          class="btn-secondary-link"
                          style="min-height:38px;padding:6px 14px;font-size:13px;${state.bentoCompany === cmp.slug ? "background:var(--color-primary-soft);border-color:var(--color-primary);color:var(--color-primary-ink);font-weight:700;" : ""}"
                          data-bento-company="${cmp.slug}">
                          ${esc(cmp.name)}
                        </button>`
                        )
                        .join("")}
                    </div>

                    <div class="bento-tenant-metrics">
                      <div>
                        <div style="font-size:12px;color:var(--color-ink-muted);">Borrowers</div>
                        <div class="font-mono" style="font-size:20px;font-weight:700;margin-top:4px;">${bentoCompany.borrowers.length} Profiles</div>
                      </div>
                      <div>
                        <div style="font-size:12px;color:var(--color-ink-muted);">WhatsApp Sender</div>
                        <div style="font-size:13px;font-weight:700;margin-top:6px;">${esc(bentoCompany.whatsappProvider)}</div>
                      </div>
                      <div>
                        <div style="font-size:12px;color:var(--color-ink-muted);">Google Sync</div>
                        <div style="font-size:13px;font-weight:700;color:var(--color-primary-ink);margin-top:6px;">${esc(bentoCompany.aiModel)}</div>
                      </div>
                    </div>
                  </div>

                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <span style="font-size:13px;color:var(--color-ink-muted);">Separate SQL tenant boundaries, WhatsApp API keys, and AI copilot context per organization.</span>
                    <button type="button" class="btn-pill btn-pill-dark" style="min-height:40px;padding:4px 6px 4px 16px;font-size:13px;" data-open-company="${bentoCompany.slug}">
                      <span>Inspect ${esc(bentoCompany.name.split(" ")[0])} Dashboard</span>
                      <span class="btn-icon-nest" style="width:30px;height:30px;">${iconSvg("arrowUpRight", 14)}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 4: Dedicated Google Ecosystem & Connected Channels Showcase -->
        <section class="section-breath">
          <div class="container-editorial">
            <div class="section-header-split" data-reveal>
              <div>
                <span class="eyebrow-pill">Google Ecosystem & Channels</span>
                <h2 class="section-title">Deep Google integration paired with verified WhatsApp rails.</h2>
              </div>
              <p class="section-subtitle">
                Designed around the workflows lending teams already trust — from Google Gemini reasoning and Google Sheets loan books to live Green-API WhatsApp messaging.
              </p>
            </div>

            <div class="integration-split-grid" data-reveal>
              <div class="bezel-outer">
                <div class="bezel-inner" style="padding:26px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
                    <h3 style="font-size:20px;font-weight:800;">Full Google Integration Stack</h3>
                    <a href="#/integrations" class="status-pill status-info" style="cursor:pointer;">Inspect Integration Hub</a>
                  </div>

                  <div class="integration-list-row">
                    <div class="integration-tile">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">Google Gemini AI</strong>
                        <span class="status-pill status-info">Stage 3 Target</span>
                      </div>
                      <p style="margin:0;font-size:13.5px;color:var(--color-ink-secondary);">
                        Native Gemini 2.5 reasoning for bilingual loan return drafting and natural-language portfolio audits alongside Groq & OpenAI.
                      </p>
                    </div>

                    <div class="integration-tile">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">Google Sheets Sync</strong>
                        <span class="status-pill status-info">Stage 3 Target</span>
                      </div>
                      <p style="margin:0;font-size:13.5px;color:var(--color-ink-secondary);">
                        Connect your company loan sheet so new borrowers, principals, and return payments stay synchronized automatically.
                      </p>
                    </div>

                    <div class="integration-tile">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">Google Sign-In OAuth</strong>
                        <span class="status-pill status-info">Stage 3 Target</span>
                      </div>
                      <p style="margin:0;font-size:13.5px;color:var(--color-ink-secondary);">
                        Instant Workspace access for company admins and loan officers with domain-verified team roles.
                      </p>
                    </div>

                    <div class="integration-tile">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">Gmail Formal Notices</strong>
                        <span class="status-pill status-info">Stage 3 Target</span>
                      </div>
                      <p style="margin:0;font-size:13.5px;color:var(--color-ink-secondary);">
                        Automated email fallback and settlement receipts sent seamlessly when borrowers require formal documentation.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div class="bezel-dark-outer">
                <div class="bezel-dark-inner" style="padding:26px;display:flex;flex-direction:column;justify-content:space-between;height:100%;">
                  <div>
                    <span class="eyebrow-pill eyebrow-pill-dark">Production WhatsApp Rails</span>
                    <h3 style="font-size:21px;font-weight:800;color:#ffffff;margin:14px 0 10px;">
                      Green-API & Meta Cloud API working side by side.
                    </h3>
                    <p style="font-size:14px;color:#cbd5e1;line-height:1.65;margin:0 0 18px;">
                      Choose direct QR-linked WhatsApp messaging without Meta template delays, or run official verified business templates — configurable per company.
                    </p>
                  </div>

                  <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
                    <div style="padding:12px 14px;border-radius:12px;background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.28);display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-size:13.5px;font-weight:700;color:#ffffff;">Green-API Direct Text</div>
                        <div style="font-size:12px;color:#a7f3d0;">Full return messages + /webhooks/green-api</div>
                      </div>
                      <span class="status-pill status-emerald">Live</span>
                    </div>

                    <div style="padding:12px 14px;border-radius:12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-size:13.5px;font-weight:700;color:#ffffff;">Meta WhatsApp Cloud API</div>
                        <div style="font-size:12px;color:#94a3b8;">Preflight check + template dispatch</div>
                      </div>
                      <span class="status-pill status-emerald">Live Ready</span>
                    </div>
                  </div>

                  <a href="#/integrations" class="btn-pill btn-pill-primary" style="justify-content:space-between;width:100%;">
                    <span>Explore All Integrations</span>
                    <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 5: Interactive Role Switcher + Final Conversion -->
        <section class="section-breath" style="background:var(--color-surface);border-top:1px solid var(--color-border);">
          <div class="container-editorial">
            <div class="bezel-outer" data-reveal>
              <div class="bezel-inner" style="padding:36px;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:28px;">
                  <div>
                    <span class="eyebrow-pill">Built for Every Role</span>
                    <h2 style="font-size:28px;font-weight:800;margin-top:10px;">How your lending team uses PayPulse daily</h2>
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${Object.entries(DATA.rolesShowcase)
                      .map(
                        ([key, val]) => `
                      <button type="button" class="btn-secondary-link"
                        style="min-height:40px;padding:8px 16px;${state.roleTab === key ? "background:var(--color-ink);color:#ffffff;border-color:var(--color-ink);" : ""}"
                        data-role-tab="${key}">
                        ${esc(val.label)}
                      </button>`
                      )
                      .join("")}
                  </div>
                </div>

                <div class="role-split-responsive">
                  <div>
                    <h3 style="font-size:22px;font-weight:700;margin-bottom:14px;">${esc(role.headline)}</h3>
                    <div style="display:flex;flex-direction:column;gap:12px;">
                      ${role.bullets
                        .map(
                          (b) => `
                        <div style="display:flex;align-items:flex-start;gap:10px;font-size:15px;color:var(--color-ink-secondary);">
                          <span style="color:var(--color-primary);margin-top:2px;flex-shrink:0;">${iconSvg("check", 17)}</span>
                          <span>${esc(b)}</span>
                        </div>`
                        )
                        .join("")}
                    </div>
                  </div>

                  <div style="background:var(--color-canvas);border:1px solid var(--color-border);border-radius:20px;padding:24px;">
                    <div style="font-size:12px;font-family:var(--font-mono);text-transform:uppercase;color:var(--color-ink-muted);margin-bottom:8px;">
                      ${esc(role.metricLabel)}
                    </div>
                    <div class="font-mono" style="font-size:40px;font-weight:700;color:var(--color-primary);line-height:1;">
                      ${esc(role.metricValue)}
                    </div>
                    <div style="margin-top:20px;">
                      <a href="#/onboarding" class="btn-pill btn-pill-primary" style="width:100%;justify-content:space-between;">
                        <span>Create Company Account</span>
                        <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      ${renderPublicFooter()}
    `;
  }

  /* -------------------- Page 2: Agent Capabilities & Architecture -------------------- */
  function renderPlatformPage() {
    const tools = [
      {
        name: "Borrower & Loan Lookup",
        endpoint: "Scoped SQL Query Tool",
        desc: "Retrieves exact customer contact profiles, active loans, disbursed principal, markup/return schedule, and settled payment history within the active company tenant."
      },
      {
        name: "Return Schedule Classification",
        endpoint: "GET /payments/due",
        desc: "Deterministic date evaluator classifying company obligations into Overdue, Due Today, and configurable Upcoming (1-30 day) return windows."
      },
      {
        name: "Contextual Return Drafting",
        endpoint: "Gemini / Groq / OpenAI",
        desc: "Generates polite, relationship-preserving reminders incorporating exact amounts, due dates, loan references, and optional bilingual tone."
      },
      {
        name: "Human-in-the-Loop Gate",
        endpoint: "reviewer_confirmed = true",
        desc: "Strict safety invariant blocking autonomous dispatch. Drafts pause in pending review until a human company operator explicitly approves."
      },
      {
        name: "Verified WhatsApp & Gmail Dispatch",
        endpoint: "Green-API / Meta / Gmail",
        desc: "Routes approved notices with dry-run support, idempotency protection, and clear separation between API queue acceptance and handset delivery."
      },
      {
        name: "On-Demand Delivery Sync",
        endpoint: "POST /reminders/sync-delivery",
        desc: "Reconciles provider journals and webhook events on demand so operators immediately know which return notices were delivered or failed."
      }
    ];

    return `
      ${renderPublicNav("#/platform")}

      <main>
        <section class="subpage-header">
          <div class="container-editorial">
            <span class="eyebrow-pill">Platform Architecture</span>
            <h1 class="hero-title" style="max-width:20ch;">Inside the PayPulse agentic reasoning loop.</h1>
            <p class="hero-lead">
              Built on streaming tool execution, strict company tenant isolation, and deterministic financial guardrails so your recovery agent never fabricates balances or fires unapproved texts.
            </p>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              <a href="#/app/agent" class="btn-pill btn-pill-primary">
                <span>Try Company AI Copilot</span>
                <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
              </a>
              <a href="#/integrations" class="btn-secondary-link">Inspect Google & WhatsApp Stack</a>
            </div>
          </div>
        </section>

        <section class="section-breath">
          <div class="container-editorial">
            <div class="bezel-dark-outer" style="margin-bottom:56px;" data-reveal>
              <div class="bezel-dark-inner" style="padding:32px;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px;">
                  <div>
                    <span class="eyebrow-pill eyebrow-pill-dark">SSE Streaming Telemetry</span>
                    <h2 style="font-size:24px;color:#ffffff;margin-top:10px;">Real-time Reasoning vs. Deterministic Action</h2>
                  </div>
                  <span class="font-mono" style="font-size:12px;color:#94a3b8;">POST /agent/chat/stream</span>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px;">
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:#6ee7b7;">01 · GROUNDED SQL</div>
                    <h3 style="font-size:16px;color:#ffffff;margin:8px 0 6px;">Zero Numeric Hallucination</h3>
                    <p style="font-size:13.5px;color:#cbd5e1;margin:0;">Every loan balance, installment date, and phone number originates strictly from your company's database rows.</p>
                  </div>
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:#6ee7b7;">02 · STREAMING TRACE</div>
                    <h3 style="font-size:16px;color:#ffffff;margin:8px 0 6px;">Auditable Step-by-Step Logs</h3>
                    <p style="font-size:13.5px;color:#cbd5e1;margin:0;">Loan officers inspect every tool invocation live before trusting or approving the AI agent's recommendation.</p>
                  </div>
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:#6ee7b7;">03 · IDEMPOTENT DISPATCH</div>
                    <h3 style="font-size:16px;color:#ffffff;margin:8px 0 6px;">Duplicate-Send Prevention</h3>
                    <p style="font-size:13.5px;color:#cbd5e1;margin:0;">Guards against accidental double-messaging the same borrower for the same installment return cycle.</p>
                  </div>
                </div>
              </div>
            </div>

            <h2 style="font-size:28px;font-weight:800;margin-bottom:24px;">Complete Agent Capability Matrix</h2>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:18px;" data-reveal>
              ${tools
                .map(
                  (t) => `
                <div class="bezel-outer">
                  <div class="bezel-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
                      <strong style="font-size:17px;">${esc(t.name)}</strong>
                    </div>
                    <div class="font-mono" style="font-size:11.5px;color:var(--color-primary-ink);background:var(--color-primary-soft);display:inline-block;padding:3px 10px;border-radius:6px;margin-bottom:12px;">
                      ${esc(t.endpoint)}
                    </div>
                    <p style="margin:0;font-size:14px;color:var(--color-ink-secondary);line-height:1.6;">${esc(t.desc)}</p>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </section>
      </main>

      ${renderPublicFooter()}
    `;
  }

  /* -------------------- Page 3: Google & Messaging Integrations -------------------- */
  function renderIntegrationsPage() {
    return `
      ${renderPublicNav("#/integrations")}

      <main>
        <section class="subpage-header">
          <div class="container-editorial">
            <span class="eyebrow-pill">Google + Messaging Ecosystem</span>
            <h1 class="hero-title" style="max-width:21ch;">Connected to Google Workspace & verified WhatsApp infrastructure.</h1>
            <p class="hero-lead">
              Each lending company plugs in its preferred Google workflow (Gemini LLM, Google Sheets loan books, Google Sign-In, Gmail notices) alongside live Green-API or Meta WhatsApp delivery.
            </p>
          </div>
        </section>

        <section class="section-breath">
          <div class="container-editorial">
            <div class="integration-split-grid" data-reveal>
              <!-- Google Sheets Interactive Live Sync Mapping Preview -->
              <div class="bezel-outer">
                <div class="bezel-inner" style="padding:28px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
                    <h2 style="font-size:22px;font-weight:800;">Google Sheets Two-Way Loan Sync</h2>
                    <span class="status-pill status-info">Stage 3 Integration</span>
                  </div>
                  <p style="font-size:14.5px;color:var(--color-ink-secondary);margin:0 0 18px;">
                    Operations teams can maintain existing Google Sheets while PayPulse pulls new borrowers & loan due dates and writes settled return timestamps right back.
                  </p>

                  <div class="data-table-wrap">
                    <table class="ledger-table">
                      <thead>
                        <tr>
                          <th>Sheet Column</th>
                          <th>PayPulse Field</th>
                          <th>Sync Direction</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td class="font-mono">A: Borrower_Name</td>
                          <td>Customer Directory -> Full Name</td>
                          <td><span class="status-pill status-emerald">Sheet -> DB</span></td>
                        </tr>
                        <tr>
                          <td class="font-mono">B: Phone_WhatsApp</td>
                          <td>E.164 WhatsApp Target</td>
                          <td><span class="status-pill status-emerald">Sheet -> DB</span></td>
                        </tr>
                        <tr>
                          <td class="font-mono">C: Loan_Principal</td>
                          <td>Loan Record -> Principal + Return</td>
                          <td><span class="status-pill status-emerald">Sheet -> DB</span></td>
                        </tr>
                        <tr>
                          <td class="font-mono">D: Return_Due_Date</td>
                          <td>Due & Return Classifier</td>
                          <td><span class="status-pill status-info">Two-Way</span></td>
                        </tr>
                        <tr>
                          <td class="font-mono">E: Delivery_Status</td>
                          <td>Green-API / Meta Delivery Receipt</td>
                          <td><span class="status-pill status-warning">DB -> Sheet</span></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <!-- Google AI, Auth & Gmail Card -->
              <div style="display:flex;flex-direction:column;gap:18px;">
                <div class="bezel-outer">
                  <div class="bezel-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <strong style="font-size:17px;">Google Gemini Reasoning Engine</strong>
                      <span class="status-pill status-info">Selectable Provider</span>
                    </div>
                    <p style="margin:0;font-size:14px;color:var(--color-ink-secondary);">
                      Pair Google Gemini 2.5 Pro/Flash alongside existing Groq (openai/gpt-oss-120b) and OpenAI engines for nuanced bilingual payment follow-ups and portfolio Q&A.
                    </p>
                  </div>
                </div>

                <div class="bezel-outer">
                  <div class="bezel-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <strong style="font-size:17px;">Google OAuth 2.0 + Gmail Fallback</strong>
                      <span class="status-pill status-info">Per-Company Config</span>
                    </div>
                    <p style="margin:0;font-size:14px;color:var(--color-ink-secondary);">
                      Company admins sign in securely with Google Workspace credentials and trigger formal Gmail settlement receipts whenever WhatsApp delivery fails or formal notices are required.
                    </p>
                  </div>
                </div>

                <div class="bezel-dark-outer">
                  <div class="bezel-dark-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <strong style="font-size:17px;color:#ffffff;">Green-API + Meta WhatsApp Rails</strong>
                      <span class="status-pill status-emerald">Live Verified</span>
                    </div>
                    <p style="margin:0;font-size:14px;color:#cbd5e1;">
                      Production-proven WhatsApp dispatch via QR-linked Green-API instances or approved Meta templates, backed by /webhooks/green-api, /webhooks/whatsapp, and on-demand delivery sync.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      ${renderPublicFooter()}
    `;
  }

  /* -------------------- Page 4: Lending Teams & Solutions -------------------- */
  function renderSolutionsPage() {
    const industry = DATA.solutionsIndustries[state.solutionIndustry];
    const cadence = DATA.cadenceSteps[state.cadenceIndex];

    return `
      ${renderPublicNav("#/solutions")}

      <main>
        <section class="subpage-header">
          <div class="container-editorial">
            <span class="eyebrow-pill">Solutions by Lending Vertical</span>
            <h1 class="hero-title" style="max-width:21ch;">Tailored return workflows for every company whose customers hold loans.</h1>
            <p class="hero-lead">
              Select your lending vertical below to see how organizations structure borrower ledgers, return cadences, and human approval rules inside PayPulse.
            </p>
          </div>
        </section>

        <section class="section-breath">
          <div class="container-editorial">
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:28px;" data-reveal>
              ${Object.entries(DATA.solutionsIndustries)
                .map(
                  ([key, val]) => `
                <button type="button" class="btn-secondary-link"
                  style="${state.solutionIndustry === key ? "background:var(--color-ink);color:#ffffff;border-color:var(--color-ink);" : ""}"
                  data-solution-tab="${key}">
                  ${esc(val.title)}
                </button>`
                )
                .join("")}
            </div>

            <div class="bezel-outer" style="margin-bottom:56px;" data-reveal>
              <div class="bezel-inner" style="padding:32px;">
                <h2 style="font-size:26px;font-weight:800;margin-bottom:8px;">${esc(industry.title)}</h2>
                <p style="font-size:16px;color:var(--color-ink-secondary);margin:0 0 26px;">${esc(industry.tagline)}</p>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:14px;margin-bottom:26px;">
                  ${industry.kpis
                    .map(
                      (k) => `
                    <div style="background:var(--color-canvas);border:1px solid var(--color-border);border-radius:14px;padding:16px;">
                      <div style="font-size:12px;color:var(--color-ink-muted);">${esc(k.label)}</div>
                      <div class="font-mono" style="font-size:18px;font-weight:700;color:var(--color-primary-ink);margin-top:6px;">${esc(k.val)}</div>
                    </div>`
                    )
                    .join("")}
                </div>

                <div style="display:flex;flex-direction:column;gap:12px;">
                  ${industry.workflow
                    .map(
                      (w) => `
                    <div style="display:flex;align-items:flex-start;gap:10px;font-size:15px;color:var(--color-ink-secondary);">
                      <span style="color:var(--color-primary);margin-top:2px;flex-shrink:0;">${iconSvg("check", 17)}</span>
                      <span>${esc(w)}</span>
                    </div>`
                    )
                    .join("")}
                </div>
              </div>
            </div>

            <!-- Interactive Reminder Cadence Timeline Simulator -->
            <div class="bezel-dark-outer" data-reveal>
              <div class="bezel-dark-inner" style="padding:32px;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px;">
                  <div>
                    <span class="eyebrow-pill eyebrow-pill-dark">Return Cadence Simulator</span>
                    <h2 style="font-size:24px;color:#ffffff;margin-top:10px;">Inspect tone evolution across loan return milestones</h2>
                  </div>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:10px;margin-bottom:20px;">
                  ${DATA.cadenceSteps
                    .map(
                      (c, idx) => `
                    <button type="button" class="sim-tab-btn ${state.cadenceIndex === idx ? "active" : ""}" style="text-align:left;padding:12px 14px;" data-cadence-idx="${idx}">
                      <div class="font-mono" style="font-size:11px;opacity:0.85;">${esc(c.offset)}</div>
                      <div style="font-size:13.5px;font-weight:700;margin-top:3px;">${esc(c.title)}</div>
                    </button>`
                    )
                    .join("")}
                </div>

                <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:22px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
                    <strong style="font-size:16px;color:#ffffff;">${esc(cadence.offset)} — ${esc(cadence.title)}</strong>
                    <span class="status-pill ${cadence.badgeClass}">${esc(cadence.status)}</span>
                  </div>
                  <p style="margin:0;font-size:14.5px;line-height:1.65;color:#e2e8f0;font-style:italic;">
                    "${esc(cadence.sampleText)}"
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      ${renderPublicFooter()}
    `;
  }

  /* -------------------- Page 5A & 5B: Company Login & Onboarding -------------------- */
  function renderAuthPage(isOnboarding) {
    return `
      ${renderPublicNav("#/login")}

      <main class="container-editorial">
        <div class="auth-split-shell">
          <div>
            <span class="eyebrow-pill">Company Workspace Access</span>
            <h1 class="hero-title" style="font-size:clamp(2rem,3.4vw,3rem);">
              ${isOnboarding ? "Register your company loan dashboard." : "Sign in to your company recovery workspace."}
            </h1>
            <p class="hero-lead">
              Each organization receives an isolated portal for its borrowers, active loans, return schedules, Google Sheets sync, and dedicated WhatsApp dispatch channel.
            </p>

            <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
              <div style="font-size:13px;font-weight:700;color:var(--color-ink);">Quick Jump into Live Sample Company Dashboards:</div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                ${Object.values(DATA.companies)
                  .map(
                    (c) => `
                  <button type="button" class="btn-secondary-link" data-open-company="${c.slug}">
                    <span>${esc(c.name)} (${esc(c.currency)})</span>
                    <span>${iconSvg("arrowRight", 14)}</span>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <div class="bezel-outer">
            <div class="bezel-inner" style="padding:30px;">
              <div style="display:flex;gap:8px;margin-bottom:22px;padding-bottom:14px;border-bottom:1px solid var(--color-border);">
                <a href="#/login" class="status-pill ${!isOnboarding ? "status-emerald" : "status-neutral"}" style="padding:7px 14px;font-size:13px;">Sign In</a>
                <a href="#/onboarding" class="status-pill ${isOnboarding ? "status-emerald" : "status-neutral"}" style="padding:7px 14px;font-size:13px;">Create Company Workspace</a>
              </div>

              ${
                !isOnboarding
                  ? `
                <button type="button" class="btn-secondary-link" style="width:100%;justify-content:center;margin-bottom:18px;font-weight:700;" data-open-company="indus-microfinance">
                  <span>Continue with Google Workspace OAuth 2.0</span>
                </button>
                <form id="loginMockForm">
                  <div class="form-field">
                    <label for="loginEmail">Work Email</label>
                    <input id="loginEmail" class="form-control" type="email" value="ayesha@indusmicrofinance.pk" required />
                  </div>
                  <div class="form-field">
                    <label for="loginCompany">Target Company Workspace</label>
                    <select id="loginCompany" class="form-control">
                      ${Object.values(DATA.companies)
                        .map((c) => `<option value="${c.slug}">${esc(c.name)} (${esc(c.currency)})</option>`)
                        .join("")}
                    </select>
                  </div>
                  <button type="submit" class="btn-pill btn-pill-primary" style="width:100%;justify-content:space-between;margin-top:8px;">
                    <span>Sign In & Open Company Dashboard</span>
                    <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                  </button>
                </form>`
                  : `
                <form id="onboardingForm">
                  <div class="form-field">
                    <label for="cmpName">Company Name</label>
                    <input id="cmpName" class="form-control" type="text" placeholder="e.g. Crescent SME Finance Ltd." required />
                  </div>
                  <div class="form-field">
                    <label for="cmpSector">Lending Type</label>
                    <input id="cmpSector" class="form-control" type="text" value="SME & Installment Lending" required />
                  </div>
                  <div class="form-row-2">
                    <div class="form-field">
                      <label for="cmpCurrency">Primary Currency</label>
                      <select id="cmpCurrency" class="form-control">
                        <option value="PKR">PKR</option>
                        <option value="USD">USD</option>
                        <option value="AED">AED</option>
                      </select>
                    </div>
                    <div class="form-field">
                      <label for="cmpChannel">WhatsApp Rail</label>
                      <select id="cmpChannel" class="form-control">
                        <option value="Green-API Direct">Green-API Direct</option>
                        <option value="Meta Cloud API">Meta Cloud API</option>
                      </select>
                    </div>
                  </div>
                  <div class="form-field">
                    <label for="cmpAi">Preferred AI Engine</label>
                    <select id="cmpAi" class="form-control">
                      <option value="Gemini 2.5 Pro">Google Gemini 2.5 Pro</option>
                      <option value="Groq (openai/gpt-oss-120b)">Groq (openai/gpt-oss-120b)</option>
                      <option value="OpenAI gpt-4o-mini">OpenAI gpt-4o-mini</option>
                    </select>
                  </div>
                  <button type="submit" class="btn-pill btn-pill-primary" style="width:100%;justify-content:space-between;margin-top:8px;">
                    <span>Provision Isolated Company Dashboard</span>
                    <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                  </button>
                </form>`
              }
            </div>
          </div>
        </div>
      </main>
    `;
  }

  /* -------------------- Page 6: Isolated Per-Company Loan Dashboard -------------------- */
  function renderDashboard(viewKey) {
    const cmp = getActiveCompany();
    const totalPrincipal = cmp.loans.reduce((a, l) => a + l.principal, 0);
    const totalExpectedReturn = cmp.loans.reduce((a, l) => a + l.totalPayable, 0);
    const totalRecovered = cmp.loans.reduce((a, l) => a + l.paidSoFar, 0);
    const overdueExposure = cmp.loans
      .filter((l) => l.dueBucket === "overdue")
      .reduce((a, l) => a + l.nextDueAmount, 0);

    const overdueCount = cmp.loans.filter((l) => l.dueBucket === "overdue").length;
    const pendingApprovals = cmp.reminders.filter((r) => r.status === "queued" && !state.dispatchedIds[r.id]).length;

    const navItems = [
      { key: "overview", hash: "#/app/overview", label: "Overview", icon: "layers", badge: "" },
      { key: "borrowers", hash: "#/app/borrowers", label: "Borrowers & Loans", icon: "wallet", badge: String(cmp.loans.length) },
      { key: "due-queue", hash: "#/app/due-queue", label: "Due & Return Queue", icon: "clock", badge: overdueCount ? String(overdueCount) : "" },
      { key: "reminders", hash: "#/app/reminders", label: "Reminders & Delivery", icon: "send", badge: pendingApprovals ? String(pendingApprovals) : "" },
      { key: "agent", hash: "#/app/agent", label: "Company AI Agent", icon: "sparkles", badge: "" },
      { key: "settings", hash: "#/app/settings", label: "Company Settings", icon: "gear", badge: "" }
    ];

    let bodyHtml = "";

    if (viewKey === "overview") {
      bodyHtml = `
        <div class="kpi-grid-4">
          <div class="kpi-block">
            <div style="font-size:12px;color:var(--color-ink-muted);font-weight:600;">Total Principal Disbursed</div>
            <div class="font-mono" style="font-size:24px;font-weight:700;margin-top:8px;">${formatMoney(totalPrincipal, cmp.currency)}</div>
            <div style="font-size:12px;color:var(--color-ink-secondary);margin-top:6px;">Across ${cmp.borrowers.length} company borrowers</div>
          </div>
          <div class="kpi-block">
            <div style="font-size:12px;color:var(--color-ink-muted);font-weight:600;">Total Expected Return</div>
            <div class="font-mono" style="font-size:24px;font-weight:700;margin-top:8px;">${formatMoney(totalExpectedReturn, cmp.currency)}</div>
            <div style="font-size:12px;color:var(--color-primary-ink);margin-top:6px;">Principal + contractual markup</div>
          </div>
          <div class="kpi-block">
            <div style="font-size:12px;color:var(--color-ink-muted);font-weight:600;">Recovered to Date</div>
            <div class="font-mono" style="font-size:24px;font-weight:700;color:var(--color-primary);margin-top:8px;">${formatMoney(totalRecovered, cmp.currency)}</div>
            <div style="font-size:12px;color:var(--color-ink-secondary);margin-top:6px;">Synced from receipts & Sheets</div>
          </div>
          <div class="kpi-block" style="${overdueExposure > 0 ? "border-color:var(--color-danger-border);" : ""}">
            <div style="font-size:12px;color:var(--color-danger-ink);font-weight:600;">Overdue Return Exposure</div>
            <div class="font-mono" style="font-size:24px;font-weight:700;color:var(--color-danger);margin-top:8px;">${formatMoney(overdueExposure, cmp.currency)}</div>
            <div style="font-size:12px;color:var(--color-danger-ink);margin-top:6px;">${overdueCount} loans requiring follow-up</div>
          </div>
        </div>

        <div class="dash-two-col">
          <div class="dash-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
              <div>
                <h2 style="font-size:17px;font-weight:800;">Priority Return Schedule</h2>
                <p style="margin:2px 0 0;font-size:13px;color:var(--color-ink-muted);">Active loan installments owned by ${esc(cmp.name)}</p>
              </div>
              <button type="button" class="btn-secondary-link" style="min-height:36px;padding:6px 12px;font-size:12.5px;" data-open-new-loan>+ Issue Loan</button>
            </div>

            <div class="data-table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Loan & Borrower</th>
                    <th>Next Return</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${cmp.loans
                    .map(
                      (ln) => `
                    <tr>
                      <td>
                        <div style="font-weight:700;">${esc(ln.borrowerName)}</div>
                        <div class="font-mono" style="font-size:11.5px;color:var(--color-ink-muted);">${esc(ln.loanRef)} · Inst ${esc(ln.installment)}</div>
                      </td>
                      <td class="font-mono" style="font-weight:700;">${formatMoney(ln.nextDueAmount, cmp.currency)}</td>
                      <td class="font-mono">${esc(ln.dueDate)}</td>
                      <td>${statusBadgeForBucket(ln.dueBucket, ln.daysDelta)}</td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:18px;">
            <div class="dash-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <h2 style="font-size:17px;font-weight:800;">Pending Human Approval</h2>
                <span class="status-pill status-warning">${pendingApprovals} waiting</span>
              </div>
              ${
                cmp.reminders.length
                  ? cmp.reminders
                      .slice(0, 2)
                      .map((r) => {
                        const isSent = state.dispatchedIds[r.id] || r.status === "sent";
                        return `
                        <div style="padding:13px;border-radius:12px;background:var(--color-canvas);border:1px solid var(--color-border);margin-bottom:10px;">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <strong style="font-size:13.5px;">${esc(r.borrowerName)}</strong>
                            <span class="font-mono" style="font-size:12.5px;font-weight:700;">${formatMoney(r.amount, cmp.currency)}</span>
                          </div>
                          <div style="font-size:12px;color:var(--color-ink-muted);margin:4px 0 10px;">${esc(r.loanRef)} · ${isSent ? "Sent via WhatsApp" : esc(r.statusLabel)}</div>
                          <button type="button" class="btn-secondary-link" style="min-height:34px;padding:5px 12px;font-size:12px;" data-open-dispatch="${r.id}">
                            ${isSent ? "Inspect Receipt" : "Review & Send"}
                          </button>
                        </div>`;
                      })
                      .join("")
                  : `<p style="font-size:13.5px;color:var(--color-ink-muted);margin:0;">No staged reminders yet.</p>`
              }
            </div>

            <div class="dash-panel" style="background:var(--color-obsidian-panel);color:#ffffff;border-color:rgba(255,255,255,0.12);">
              <span class="eyebrow-pill eyebrow-pill-dark">Connected Infrastructure</span>
              <div style="margin-top:12px;font-size:13.5px;color:#cbd5e1;display:flex;flex-direction:column;gap:8px;">
                <div><strong>WhatsApp:</strong> ${esc(cmp.whatsappSender)}</div>
                <div><strong>AI Engine:</strong> ${esc(cmp.aiModel)}</div>
                <div><strong>Google Sync:</strong> ${esc(cmp.googleSheet)}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (viewKey === "borrowers") {
      bodyHtml = `
        <div class="dash-panel">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;margin-bottom:18px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-secondary-link" style="${state.borrowerSubTab === "loans" ? "background:var(--color-ink);color:#fff;border-color:var(--color-ink);" : ""}" data-borrower-subtab="loans">
                Loans & Return Ledger (${cmp.loans.length})
              </button>
              <button type="button" class="btn-secondary-link" style="${state.borrowerSubTab === "borrowers" ? "background:var(--color-ink);color:#fff;border-color:var(--color-ink);" : ""}" data-borrower-subtab="borrowers">
                Borrower Profiles (${cmp.borrowers.length})
              </button>
            </div>

            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn-pill btn-pill-primary" style="min-height:40px;padding:4px 8px 4px 16px;font-size:13px;" data-open-new-loan>
                <span>Add Borrower & Loan</span>
                <span class="btn-icon-nest" style="width:28px;height:28px;">${iconSvg("plus", 14)}</span>
              </button>
            </div>
          </div>

          ${
            state.borrowerSubTab === "loans"
              ? `
            <div class="data-table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Loan Ref</th>
                    <th>Borrower</th>
                    <th>Principal</th>
                    <th>Return / Markup</th>
                    <th>Paid So Far</th>
                    <th>Next Due</th>
                    <th>Return Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${cmp.loans
                    .map(
                      (ln) => `
                    <tr>
                      <td class="font-mono" style="font-weight:700;">${esc(ln.loanRef)}</td>
                      <td>
                        <div style="font-weight:600;">${esc(ln.borrowerName)}</div>
                        <div class="font-mono" style="font-size:11.5px;color:var(--color-ink-muted);">Inst ${esc(ln.installment)}</div>
                      </td>
                      <td class="font-mono">${formatMoney(ln.principal, cmp.currency)}</td>
                      <td class="font-mono">+${formatMoney(ln.returnAmount, cmp.currency)}</td>
                      <td class="font-mono">${formatMoney(ln.paidSoFar, cmp.currency)}</td>
                      <td class="font-mono" style="font-weight:700;">${formatMoney(ln.nextDueAmount, cmp.currency)}</td>
                      <td class="font-mono">${esc(ln.dueDate)}</td>
                      <td>${statusBadgeForBucket(ln.dueBucket, ln.daysDelta)}</td>
                      <td>
                        ${
                          ln.dueBucket === "settled"
                            ? `<span style="font-size:12px;color:var(--color-ink-muted);">Completed</span>`
                            : `<button type="button" class="btn-secondary-link" style="min-height:32px;padding:4px 10px;font-size:12px;" data-mark-settled="${esc(ln.loanRef)}">Mark Settled</button>`
                        }
                      </td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
              : `
            <div class="data-table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Borrower ID</th>
                    <th>Customer Name</th>
                    <th>WhatsApp Phone</th>
                    <th>Email (Gmail Fallback)</th>
                    <th>Risk Tier</th>
                    <th>Active Loans</th>
                  </tr>
                </thead>
                <tbody>
                  ${cmp.borrowers
                    .map(
                      (b) => `
                    <tr>
                      <td class="font-mono">${esc(b.id)}</td>
                      <td style="font-weight:700;">${esc(b.name)}</td>
                      <td class="font-mono">${esc(b.phone)}</td>
                      <td>${esc(b.email)}</td>
                      <td><span class="status-pill status-neutral">${esc(b.risk)}</span></td>
                      <td class="font-mono">${b.loansCount}</td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
          }
        </div>
      `;
    } else if (viewKey === "due-queue") {
      const queueLoans = cmp.loans.filter((l) => {
        if (state.dueQueueTab === "overdue") return l.dueBucket === "overdue";
        if (state.dueQueueTab === "due_today") return l.dueBucket === "due_today";
        return l.dueBucket === "upcoming" && l.daysDelta <= state.upcomingDays;
      });

      bodyHtml = `
        <div class="dash-panel">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;margin-bottom:20px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-secondary-link" style="${state.dueQueueTab === "overdue" ? "background:var(--color-danger-soft);border-color:var(--color-danger-border);color:var(--color-danger-ink);font-weight:700;" : ""}" data-due-tab="overdue">
                Overdue Returns
              </button>
              <button type="button" class="btn-secondary-link" style="${state.dueQueueTab === "due_today" ? "background:var(--color-warning-soft);border-color:var(--color-warning-border);color:var(--color-warning-ink);font-weight:700;" : ""}" data-due-tab="due_today">
                Due Today
              </button>
              <button type="button" class="btn-secondary-link" style="${state.dueQueueTab === "upcoming" ? "background:var(--color-info-soft);border-color:var(--color-info-border);color:var(--color-info-ink);font-weight:700;" : ""}" data-due-tab="upcoming">
                Upcoming (${state.upcomingDays}d Window)
              </button>
            </div>

            ${
              state.dueQueueTab === "upcoming"
                ? `
              <div style="display:flex;align-items:center;gap:10px;">
                <label for="windowRange" style="font-size:12.5px;font-weight:600;">Window: ${state.upcomingDays} days</label>
                <input id="windowRange" type="range" min="1" max="30" value="${state.upcomingDays}" />
              </div>`
                : ""
            }
          </div>

          ${
            queueLoans.length
              ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px;">
              ${queueLoans
                .map(
                  (ln) => `
                <div style="padding:18px;border-radius:14px;border:1px solid var(--color-border);background:var(--color-canvas);">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                    <div>
                      <strong style="font-size:15.5px;">${esc(ln.borrowerName)}</strong>
                      <div class="font-mono" style="font-size:12px;color:var(--color-ink-muted);margin-top:2px;">${esc(ln.loanRef)} · ${esc(ln.phone)}</div>
                    </div>
                    ${statusBadgeForBucket(ln.dueBucket, ln.daysDelta)}
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0;padding-block:10px;border-block:1px solid var(--color-border);">
                    <span style="font-size:13px;color:var(--color-ink-secondary);">Return Due (${esc(ln.dueDate)})</span>
                    <strong class="font-mono" style="font-size:17px;">${formatMoney(ln.nextDueAmount, cmp.currency)}</strong>
                  </div>
                  <button type="button" class="btn-pill btn-pill-dark" style="width:100%;justify-content:space-between;min-height:40px;padding:4px 8px 4px 16px;font-size:13px;" data-stage-reminder="${esc(ln.loanRef)}">
                    <span>Stage AI Return Reminder</span>
                    <span class="btn-icon-nest" style="width:28px;height:28px;">${iconSvg("sparkles", 14)}</span>
                  </button>
                </div>`
                )
                .join("")}
            </div>`
              : `
            <div style="padding:40px 20px;text-align:center;color:var(--color-ink-muted);">
              No loan returns fall in this bucket right now for ${esc(cmp.name)}.
            </div>`
          }
        </div>
      `;
    } else if (viewKey === "reminders") {
      bodyHtml = `
        <div class="dash-panel">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
            <div>
              <h2 style="font-size:18px;font-weight:800;">Reminders & Honest Delivery Receipts</h2>
              <p style="margin:3px 0 0;font-size:13px;color:var(--color-ink-muted);">Scoped strictly to ${esc(cmp.name)} · Active Provider: ${esc(cmp.whatsappProvider)}</p>
            </div>
            <button type="button" id="syncDeliveryBtn" class="btn-secondary-link" style="min-height:40px;">
              <span>${iconSvg("refresh", 16)}</span>
              <span>Sync Delivery</span>
            </button>
          </div>

          ${
            state.syncToast
              ? `<div class="status-pill status-emerald" style="margin-bottom:14px;padding:8px 14px;width:100%;justify-content:space-between;">
                  <span>${esc(state.syncToast)}</span>
                 </div>`
              : ""
          }

          <div class="data-table-wrap">
            <table class="ledger-table">
              <thead>
                <tr>
                  <th>ID & Time</th>
                  <th>Borrower & Loan</th>
                  <th>Amount</th>
                  <th>Provider Status</th>
                  <th>Message ID</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${cmp.reminders
                  .map((r) => {
                    const isDispatched = Boolean(state.dispatchedIds[r.id]) || r.status === "sent";
                    return `
                    <tr>
                      <td>
                        <div class="font-mono" style="font-weight:700;">${esc(r.id)}</div>
                        <div style="font-size:11.5px;color:var(--color-ink-muted);">${esc(r.timestamp)}</div>
                      </td>
                      <td>
                        <div style="font-weight:600;">${esc(r.borrowerName)}</div>
                        <div class="font-mono" style="font-size:11.5px;color:var(--color-ink-muted);">${esc(r.loanRef)} · ${esc(r.type)}</div>
                      </td>
                      <td class="font-mono" style="font-weight:700;">${formatMoney(r.amount, cmp.currency)}</td>
                      <td>
                        <span class="status-pill ${isDispatched ? "status-emerald" : "status-warning"}">
                          ${isDispatched ? "Sent -> Delivered" : esc(r.deliveryState)}
                        </span>
                      </td>
                      <td class="font-mono" style="font-size:12px;">${isDispatched && r.messageId === "—" ? "3EB088C12F994A01" : esc(r.messageId)}</td>
                      <td>
                        <button type="button" class="btn-secondary-link" style="min-height:34px;padding:4px 12px;font-size:12.5px;" data-open-dispatch="${esc(r.id)}">
                          ${isDispatched ? "Receipt" : "Approve & Send"}
                        </button>
                      </td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (viewKey === "agent") {
      bodyHtml = `
        <div class="dash-two-col">
          <div class="bezel-dark-outer">
            <div class="bezel-dark-inner" style="padding:24px;display:flex;flex-direction:column;justify-content:space-between;min-height:460px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,0.1);">
                  <span class="eyebrow-pill eyebrow-pill-dark">Tenant Copilot — ${esc(cmp.name)}</span>
                  <span class="font-mono" style="font-size:11.5px;color:#94a3b8;">${esc(cmp.aiModel)}</span>
                </div>

                <div style="display:flex;flex-direction:column;gap:14px;">
                  ${cmp.agentMessages
                    .map((m) =>
                      m.role === "user"
                        ? `<div style="align-self:flex-end;max-width:85%;background:var(--color-primary);color:#fff;padding:12px 16px;border-radius:16px 16px 4px 16px;font-size:14px;">${esc(m.text)}</div>`
                        : `<div style="align-self:flex-start;max-width:92%;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);padding:14px 16px;border-radius:16px 16px 16px 4px;">
                            <div class="font-mono" style="font-size:11px;color:#6ee7b7;margin-bottom:6px;">${esc(m.trace)}</div>
                            <div style="font-size:14px;color:#f1f5f9;line-height:1.6;">${esc(m.text)}</div>
                           </div>`
                    )
                    .join("")}
                </div>
              </div>

              <form id="agentPromptForm" style="display:flex;gap:10px;margin-top:20px;padding-top:14px;border-top:1px solid rgba(255,255,255,0.1);">
                <input id="agentPromptInput" aria-label="Ask Company AI Agent" class="form-control" style="background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.15);color:#fff;" placeholder="Ask about ${esc(cmp.name)} borrowers, overdue loans, or draft reminders..." />
                <button type="submit" class="btn-sim-approve" style="white-space:nowrap;">Run Agent</button>
              </form>
            </div>
          </div>

          <div class="dash-panel">
            <h3 style="font-size:17px;font-weight:800;margin-bottom:10px;">Tenant Guardrails Active</h3>
            <p style="font-size:13.5px;color:var(--color-ink-secondary);line-height:1.6;margin:0 0 16px;">
              This AI session has SQL read/draft access strictly inside <strong>${esc(cmp.id)}</strong> and cannot read any other organization's customers or loans.
            </p>
            <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
              <div class="status-pill status-emerald" style="justify-content:space-between;padding:8px 12px;">
                <span>Company Context Isolation</span><strong>Locked</strong>
              </div>
              <div class="status-pill status-emerald" style="justify-content:space-between;padding:8px 12px;">
                <span>Human Send Gate</span><strong>Required</strong>
              </div>
              <div class="status-pill status-info" style="justify-content:space-between;padding:8px 12px;">
                <span>AI Engine</span><strong>${esc(cmp.aiModel)}</strong>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="dash-two-col">
          <div class="dash-panel">
            <h2 style="font-size:18px;font-weight:800;margin-bottom:16px;">Company Profile & Integrations</h2>
            <div class="form-field">
              <label for="setOrgName">Organization Name</label>
              <input id="setOrgName" name="orgName" class="form-control" value="${esc(cmp.name)}" readonly />
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="setCurrency">Default Currency</label>
                <input id="setCurrency" name="defaultCurrency" class="form-control font-mono" value="${esc(cmp.currency)}" readonly />
              </div>
              <div class="form-field">
                <label for="setAiProvider">Preferred AI Provider</label>
                <input id="setAiProvider" name="aiProvider" class="form-control" value="${esc(cmp.aiModel)}" readonly />
              </div>
            </div>
            <div class="form-field">
              <label for="setSheets">Google Sheets Connected Workbook</label>
              <input id="setSheets" name="googleSheet" class="form-control font-mono" value="${esc(cmp.googleSheet)}" readonly />
            </div>
            <div class="form-field">
              <label for="setSender">WhatsApp Delivery Sender</label>
              <input id="setSender" name="whatsappSender" class="form-control font-mono" value="${esc(cmp.whatsappSender)}" readonly />
            </div>
          </div>

          <div class="dash-panel">
            <h2 style="font-size:18px;font-weight:800;margin-bottom:12px;">Channel & Safety Switches</h2>
            <div style="display:flex;flex-direction:column;gap:12px;font-size:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-radius:12px;background:var(--color-canvas);border:1px solid var(--color-border);">
                <div>
                  <strong>Google Sign-In Enforcement</strong>
                  <div style="font-size:12px;color:var(--color-ink-muted);">Require Google OAuth for operators</div>
                </div>
                <span class="status-pill status-emerald">${cmp.googleOAuth ? "Enabled" : "Off"}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-radius:12px;background:var(--color-canvas);border:1px solid var(--color-border);">
                <div>
                  <strong>Gmail Escalation Backup</strong>
                  <div style="font-size:12px;color:var(--color-ink-muted);">Send email notice if WhatsApp fails</div>
                </div>
                <span class="status-pill status-emerald">${cmp.gmailFallback ? "Active" : "Paused"}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-radius:12px;background:var(--color-canvas);border:1px solid var(--color-border);">
                <div>
                  <strong>Mandatory Human Approval</strong>
                  <div style="font-size:12px;color:var(--color-ink-muted);">Platform-wide safety lock</div>
                </div>
                <span class="status-pill status-emerald">Always On</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="dashboard-shell">
        <div id="mobileDashBackdrop" class="mobile-drawer-backdrop ${state.dashSidebarOpen ? "open" : ""}"></div>

        <aside id="dashSidebar" class="dash-sidebar ${state.dashSidebarOpen ? "open" : ""}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
              <a href="#/" class="brand-lockup">
                <span class="brand-mark">${iconSvg("sparkles", 17)}</span>
                <span>PayPulse</span>
              </a>
              <a href="#/" class="status-pill status-neutral" style="font-size:11px;">Public Site</a>
            </div>

            <div class="dash-company-card">
              <label for="companySwitcher" style="display:block;font-size:10.5px;font-family:var(--font-mono);text-transform:uppercase;color:var(--color-ink-muted);margin-bottom:6px;">Active Company Tenant</label>
              <select id="companySwitcher" class="form-control" style="min-height:36px;padding:6px 10px;font-size:13px;font-weight:700;">
                ${Object.values(DATA.companies)
                  .map(
                    (c) => `<option value="${c.slug}" ${c.slug === cmp.slug ? "selected" : ""}>${esc(c.name)} (${esc(c.currency)})</option>`
                  )
                  .join("")}
              </select>
              <div style="font-size:11.5px;color:var(--color-ink-muted);margin-top:6px;">${esc(cmp.sector)}</div>
            </div>

            <nav class="dash-nav-list" aria-label="Company dashboard navigation">
              ${navItems
                .map(
                  (item) => `
                <a href="${item.hash}" class="dash-nav-btn ${viewKey === item.key ? "active" : ""}" data-close-dash>
                  <span style="display:flex;align-items:center;gap:10px;">
                    ${iconSvg(item.icon, 17)}
                    <span>${esc(item.label)}</span>
                  </span>
                  ${item.badge ? `<span class="font-mono" style="font-size:11px;padding:2px 7px;border-radius:999px;background:rgba(15,23,42,0.08);">${esc(item.badge)}</span>` : ""}
                </a>`
                )
                .join("")}
            </nav>
          </div>

          <div style="padding-top:16px;border-top:1px solid var(--color-border);">
            <div style="font-size:12.5px;font-weight:700;">${esc(cmp.adminName)}</div>
            <div style="font-size:11.5px;color:var(--color-ink-muted);margin-bottom:10px;">${esc(cmp.adminRole)} · Google Verified</div>
            <a href="#/onboarding" class="btn-secondary-link" style="width:100%;justify-content:center;min-height:36px;font-size:12.5px;">+ New Company</a>
          </div>
        </aside>

        <div class="dash-main">
          <header class="dash-topbar">
            <div style="display:flex;align-items:center;gap:12px;">
              <button type="button" id="openDashDrawer" class="mobile-dash-drawer-btn" aria-label="Open company menu">
                ${iconSvg("menu", 19)}
              </button>
              <div>
                <h1 style="font-size:18px;font-weight:800;">${esc(cmp.name)}</h1>
                <div style="font-size:12px;color:var(--color-ink-muted);">Isolated Dashboard · ${esc(cmp.whatsappProvider)} · ${esc(cmp.aiModel)}</div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:10px;">
              <span class="status-pill status-emerald">
                <span class="pulse-dot"></span>
                <span>WhatsApp Connected</span>
              </span>
            </div>
          </header>

          <section class="dash-content">
            ${bodyHtml}
          </section>
        </div>
      </div>

      ${renderDashboardModals(cmp)}
    `;
  }

  function renderDashboardModals(cmp) {
    if (state.modalType === "dispatch") {
      const rem = cmp.reminders.find((r) => r.id === state.modalReminderId) || cmp.reminders[0];
      if (!rem) return "";
      const isDispatched = Boolean(state.dispatchedIds[rem.id]) || rem.status === "sent";

      return `
        <div class="modal-overlay open" role="dialog" aria-modal="true" aria-label="Approval & WhatsApp Dispatch">
          <div class="modal-dialog">
            <div style="padding:18px 22px;border-bottom:1px solid var(--color-border);display:flex;justify-content:space-between;align-items:center;">
              <div>
                <h2 style="font-size:17px;font-weight:800;">WhatsApp Dispatch — ${esc(rem.id)}</h2>
                <div style="font-size:12px;color:var(--color-ink-muted);">Company Sender: ${esc(cmp.whatsappSender)}</div>
              </div>
              <button type="button" class="hamburger-btn" style="display:inline-flex;width:36px;height:36px;" data-close-modal aria-label="Close modal">${iconSvg("close", 17)}</button>
            </div>
            <div class="modal-body-scroll">
              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:var(--color-canvas);border-radius:12px;border:1px solid var(--color-border);margin-bottom:14px;">
                <div>
                  <strong>${esc(rem.borrowerName)}</strong>
                  <div class="font-mono" style="font-size:12px;color:var(--color-ink-muted);">${esc(rem.loanRef)}</div>
                </div>
                <strong class="font-mono">${formatMoney(rem.amount, cmp.currency)}</strong>
              </div>
              <div style="padding:14px;border-radius:12px;background:var(--color-primary-soft);border:1px solid rgba(5,150,105,0.22);font-size:13.5px;color:var(--color-ink);margin-bottom:16px;">
                "${esc(rem.message)}"
              </div>
              <div style="display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" class="btn-secondary-link" style="min-height:40px;" data-close-modal>Close</button>
                <button type="button" class="btn-pill btn-pill-primary" style="min-height:40px;" id="confirmModalDispatch" data-rem-id="${esc(rem.id)}" ${isDispatched ? "disabled" : ""}>
                  <span>${isDispatched ? "Delivered & Verified" : "Confirm Human Approval & Send"}</span>
                  <span class="btn-icon-nest" style="width:28px;height:28px;">${iconSvg("send", 14)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (state.modalType === "new_loan") {
      return `
        <div class="modal-overlay open" role="dialog" aria-modal="true" aria-label="Add Borrower & Loan">
          <div class="modal-dialog">
            <div style="padding:18px 22px;border-bottom:1px solid var(--color-border);display:flex;justify-content:space-between;align-items:center;">
              <h2 style="font-size:17px;font-weight:800;">Issue Loan — ${esc(cmp.name)}</h2>
              <button type="button" class="hamburger-btn" style="display:inline-flex;width:36px;height:36px;" data-close-modal aria-label="Close modal">${iconSvg("close", 17)}</button>
            </div>
            <div class="modal-body-scroll">
              <form id="newLoanModalForm">
                <div class="form-field">
                  <label for="nlBorrower">Borrower Name</label>
                  <input id="nlBorrower" class="form-control" type="text" placeholder="e.g. Waqas Rashid" required />
                </div>
                <div class="form-field">
                  <label for="nlPhone">WhatsApp Phone</label>
                  <input id="nlPhone" class="form-control font-mono" type="text" placeholder="+92 315 554 9021" required />
                </div>
                <div class="form-row-2">
                  <div class="form-field">
                    <label for="nlPrincipal">Principal (${esc(cmp.currency)})</label>
                    <input id="nlPrincipal" class="form-control font-mono" type="number" value="100000" required />
                  </div>
                  <div class="form-field">
                    <label for="nlReturn">Return / Markup (${esc(cmp.currency)})</label>
                    <input id="nlReturn" class="form-control font-mono" type="number" value="12000" required />
                  </div>
                </div>
                <div class="form-field">
                  <label for="nlDueDate">Return Due Date</label>
                  <input id="nlDueDate" class="form-control font-mono" type="date" value="2026-12-09" required />
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
                  <button type="button" class="btn-secondary-link" style="min-height:40px;" data-close-modal>Cancel</button>
                  <button type="submit" class="btn-pill btn-pill-primary" style="min-height:40px;">Save Loan & Schedule Return</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      `;
    }

    return "";
  }

  /* -------------------- Render & Event Binding -------------------- */
  function setupRevealObserver() {
    const els = Array.from(document.querySelectorAll("[data-reveal]"));
    const revealVisibleAndPassed = (observer) => {
      const limit = window.innerHeight + 120;
      els.forEach((el) => {
        if (!el.classList.contains("revealed") && el.getBoundingClientRect().top <= limit) {
          el.classList.add("revealed");
          if (observer) observer.unobserve(el);
        }
      });
    };

    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("revealed"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((e) => e.isIntersecting);
        if (hit) revealVisibleAndPassed(observer);
      },
      { threshold: 0.02, rootMargin: "120px 0px" }
    );

    revealVisibleAndPassed(null);
    els.forEach((el) => {
      if (!el.classList.contains("revealed")) observer.observe(el);
    });
  }

  function render() {
    const route = window.location.hash || "#/";
    state.route = route;
    const root = document.getElementById("app");

    if (route.startsWith("#/app")) {
      const part = route.replace("#/app/", "").replace("#/app", "") || "overview";
      const valid = ["overview", "borrowers", "due-queue", "reminders", "agent", "settings"];
      const viewKey = valid.includes(part) ? part : "overview";
      root.innerHTML = renderDashboard(viewKey);
    } else if (route === "#/platform") {
      root.innerHTML = renderPlatformPage();
    } else if (route === "#/integrations") {
      root.innerHTML = renderIntegrationsPage();
    } else if (route === "#/solutions") {
      root.innerHTML = renderSolutionsPage();
    } else if (route === "#/login") {
      root.innerHTML = renderAuthPage(false);
    } else if (route === "#/onboarding") {
      root.innerHTML = renderAuthPage(true);
    } else {
      root.innerHTML = renderHomepage();
    }

    bindEvents();
    setupRevealObserver();
  }

  function bindEvents() {
    const hamburger = document.getElementById("hamburgerToggle");
    if (hamburger) {
      hamburger.addEventListener("click", () => {
        state.mobileMenuOpen = !state.mobileMenuOpen;
        render();
      });
    }

    document.querySelectorAll("[data-close-mobile]").forEach((el) => {
      el.addEventListener("click", () => {
        state.mobileMenuOpen = false;
      });
    });

    document.querySelectorAll("[data-sim-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.simScenario = btn.dataset.simTab;
        state.simApproved = false;
        render();
      });
    });

    const simApprove = document.getElementById("simApproveBtn");
    if (simApprove) {
      simApprove.addEventListener("click", () => {
        state.simApproved = !state.simApproved;
        render();
      });
    }

    document.querySelectorAll("[data-pipeline-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pipelineStage = Number(btn.dataset.pipelineIdx);
        render();
      });
    });

    document.querySelectorAll("[data-bento-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.bentoFilter = btn.dataset.bentoFilter;
        render();
      });
    });

    document.querySelectorAll("[data-bento-company]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.bentoCompany = btn.dataset.bentoCompany;
        state.bentoFilter = "all";
        render();
      });
    });

    function navigateTo(targetHash) {
      if (window.location.hash === targetHash) {
        render();
      } else {
        window.location.hash = targetHash;
      }
    }

    document.querySelectorAll("[data-open-company]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeCompanySlug = btn.dataset.openCompany;
        navigateTo("#/app/overview");
      });
    });

    document.querySelectorAll("[data-role-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.roleTab = btn.dataset.roleTab;
        render();
      });
    });

    document.querySelectorAll("[data-solution-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.solutionIndustry = btn.dataset.solutionTab;
        render();
      });
    });

    document.querySelectorAll("[data-cadence-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cadenceIndex = Number(btn.dataset.cadenceIdx);
        render();
      });
    });

    const loginForm = document.getElementById("loginMockForm");
    if (loginForm) {
      loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const select = document.getElementById("loginCompany");
        if (select) state.activeCompanySlug = select.value;
        navigateTo("#/app/overview");
      });
    }

    const onboardForm = document.getElementById("onboardingForm");
    if (onboardForm) {
      onboardForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = document.getElementById("cmpName").value.trim() || "Crescent SME Finance";
        const sector = document.getElementById("cmpSector").value.trim() || "SME Lending";
        const currency = document.getElementById("cmpCurrency").value;
        const provider = document.getElementById("cmpChannel").value;
        const aiModel = document.getElementById("cmpAi").value;
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "new-company";

        DATA.companies[slug] = {
          id: "cmp_" + slug.slice(0, 8),
          slug,
          name,
          sector,
          currency,
          adminName: "Workspace Owner",
          adminRole: "Company Admin",
          whatsappProvider: provider,
          whatsappSender: "Pending QR / Token Connection",
          whatsappConnected: true,
          aiModel,
          googleSheet: "Ready to connect Google Sheet",
          googleOAuth: true,
          gmailFallback: true,
          borrowers: [
            {
              id: "BR-001",
              name: "Sample Borrower — Imran Khalid",
              phone: "+92 300 551 8210",
              email: "imran.k@example.pk",
              risk: "Standard",
              loansCount: 1
            }
          ],
          loans: [
            {
              loanRef: "LN-NEW-101",
              borrowerId: "BR-001",
              borrowerName: "Imran Khalid",
              phone: "+92 300 551 8210",
              principal: 75000,
              returnAmount: 7500,
              totalPayable: 82500,
              paidSoFar: 0,
              nextDueAmount: 27500,
              installment: "1 / 3",
              disbursedDate: "2026-12-04",
              dueDate: "2026-12-09",
              dueBucket: "upcoming",
              daysDelta: 5
            }
          ],
          reminders: [],
          agentMessages: [
            {
              role: "agent",
              trace: "Initialized isolated tenant " + slug + " with " + aiModel,
              text: "Welcome to " + name + "! Your isolated borrower & loan dashboard is provisioned. Add borrowers or link a Google Sheet anytime."
            }
          ]
        };
        state.activeCompanySlug = slug;
        navigateTo("#/app/overview");
      });
    }

    const switcher = document.getElementById("companySwitcher");
    if (switcher) {
      switcher.addEventListener("change", () => {
        state.activeCompanySlug = switcher.value;
        state.syncToast = "";
        render();
      });
    }

    const openDrawer = document.getElementById("openDashDrawer");
    if (openDrawer) {
      openDrawer.addEventListener("click", () => {
        state.dashSidebarOpen = true;
        render();
      });
    }

    const backdrop = document.getElementById("mobileDashBackdrop");
    if (backdrop) {
      backdrop.addEventListener("click", () => {
        state.dashSidebarOpen = false;
        render();
      });
    }

    document.querySelectorAll("[data-close-dash]").forEach((el) => {
      el.addEventListener("click", () => {
        state.dashSidebarOpen = false;
      });
    });

    document.querySelectorAll("[data-borrower-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.borrowerSubTab = btn.dataset.borrowerSubtab;
        render();
      });
    });

    document.querySelectorAll("[data-due-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dueQueueTab = btn.dataset.dueTab;
        render();
      });
    });

    const range = document.getElementById("windowRange");
    if (range) {
      range.addEventListener("input", () => {
        state.upcomingDays = Number(range.value);
        render();
      });
    }

    document.querySelectorAll("[data-open-dispatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modalType = "dispatch";
        state.modalReminderId = btn.dataset.openDispatch;
        render();
      });
    });

    document.querySelectorAll("[data-open-new-loan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modalType = "new_loan";
        render();
      });
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modalType = null;
        render();
      });
    });

    const confirmDispatch = document.getElementById("confirmModalDispatch");
    if (confirmDispatch) {
      confirmDispatch.addEventListener("click", () => {
        state.dispatchedIds[confirmDispatch.dataset.remId] = true;
        state.modalType = null;
        render();
      });
    }

    const syncBtn = document.getElementById("syncDeliveryBtn");
    if (syncBtn) {
      syncBtn.addEventListener("click", () => {
        const cmp = getActiveCompany();
        state.syncToast = `Synced live provider receipts for ${cmp.name}: all queued dispatches reconciled.`;
        render();
      });
    }

    document.querySelectorAll("[data-mark-settled]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmp = getActiveCompany();
        const loan = cmp.loans.find((l) => l.loanRef === btn.dataset.markSettled);
        if (loan) {
          loan.dueBucket = "settled";
          loan.paidSoFar = loan.totalPayable;
          loan.nextDueAmount = 0;
          loan.installment = "Settled";
          render();
        }
      });
    });

    document.querySelectorAll("[data-stage-reminder]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmp = getActiveCompany();
        const loan = cmp.loans.find((l) => l.loanRef === btn.dataset.stageReminder);
        if (loan) {
          const newId = "REM-" + Math.floor(500 + Math.random() * 400);
          cmp.reminders.unshift({
            id: newId,
            borrowerName: loan.borrowerName,
            loanRef: loan.loanRef,
            amount: loan.nextDueAmount,
            type: loan.dueBucket === "overdue" ? "Overdue Reminder" : "Return Reminder",
            status: "queued",
            statusLabel: "Pending Human Approval",
            deliveryState: "Awaiting Approval",
            messageId: "—",
            timestamp: "Just now",
            message: `Assalam-o-Alaikum ${loan.borrowerName}, courteous return reminder from ${cmp.name}: ${formatMoney(loan.nextDueAmount, cmp.currency)} for Loan ${loan.loanRef} is due ${loan.dueDate}.`
          });
          state.modalType = "dispatch";
          state.modalReminderId = newId;
          navigateTo("#/app/reminders");
        }
      });
    });

    const newLoanForm = document.getElementById("newLoanModalForm");
    if (newLoanForm) {
      newLoanForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const cmp = getActiveCompany();
        const name = document.getElementById("nlBorrower").value.trim();
        const phone = document.getElementById("nlPhone").value.trim();
        const principal = Number(document.getElementById("nlPrincipal").value);
        const ret = Number(document.getElementById("nlReturn").value);
        const dueDate = document.getElementById("nlDueDate").value;
        const ref = "LN-" + cmp.id.slice(4, 7).toUpperCase() + "-" + Math.floor(1000 + Math.random() * 8999);

        cmp.borrowers.unshift({
          id: "BR-" + Math.floor(400 + Math.random() * 500),
          name,
          phone,
          email: "borrower@company.pk",
          risk: "Standard",
          loansCount: 1
        });
        cmp.loans.unshift({
          loanRef: ref,
          borrowerId: "BR-NEW",
          borrowerName: name,
          phone,
          principal,
          returnAmount: ret,
          totalPayable: principal + ret,
          paidSoFar: 0,
          nextDueAmount: Math.round((principal + ret) / 3),
          installment: "1 / 3",
          disbursedDate: "2026-12-04",
          dueDate,
          dueBucket: "upcoming",
          daysDelta: 5
        });
        state.borrowerSubTab = "loans";
        state.modalType = null;
        navigateTo("#/app/borrowers");
      });
    }

    const agentForm = document.getElementById("agentPromptForm");
    if (agentForm) {
      agentForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("agentPromptInput");
        const val = input.value.trim();
        if (!val) return;
        const cmp = getActiveCompany();
        const overdue = cmp.loans.filter((l) => l.dueBucket === "overdue");
        cmp.agentMessages.push({ role: "user", text: val });
        cmp.agentMessages.push({
          role: "agent",
          trace: `Scoped to ${cmp.name} (${cmp.id}) via ${cmp.aiModel}`,
          text: `Found ${overdue.length} overdue loan(s) and ${cmp.loans.length} total active facilities inside ${cmp.name}. Any drafted return reminders require human operator sign-off in Reminders before WhatsApp dispatch.`
        });
        render();
      });
    }
  }

  window.addEventListener("hashchange", () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    render();
  });

  window.addEventListener("DOMContentLoaded", render);
})();
