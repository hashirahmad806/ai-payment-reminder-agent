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
    integrationSyncPreviewRuns: 0,
    deliveryDemoStep: 0,
    activeCompanySlug: "indus-microfinance",
    dueQueueTab: "overdue",
    upcomingDays: 7,
    borrowerSubTab: "loans",
    mobileMenuOpen: false,
    dashSidebarOpen: false,
    modalType: null, // 'dispatch' | 'new_loan' | null
    modalReminderId: null,
    dispatchedIds: {},
    syncToast: "",
    faqOpen: 0,
    integrationsPaused: false,
    pendingScrollTarget: ""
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

  function closeDashDrawer() {
    state.dashSidebarOpen = false;
    const sidebar = document.getElementById("dashSidebar");
    const backdrop = document.getElementById("mobileDashBackdrop");
    const trigger = document.getElementById("openDashDrawer");
    if (sidebar) sidebar.classList.remove("open");
    if (backdrop) backdrop.classList.remove("open");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function setPublicMenuOpen(isOpen, restoreFocus = true) {
    state.mobileMenuOpen = isOpen;
    const overlay = document.getElementById("mobileOverlayMenu");
    const trigger = document.getElementById("hamburgerToggle");
    const closeButton = document.getElementById("closeMenuToggle");

    if (overlay) {
      overlay.classList.toggle("open", isOpen);
      overlay.setAttribute("aria-hidden", String(!isOpen));
    }
    if (trigger) trigger.setAttribute("aria-expanded", String(isOpen));
    document.body.classList.toggle("public-menu-open", isOpen);

    if ((isOpen && closeButton) || (restoreFocus && trigger)) {
      window.setTimeout(() => {
        if (state.mobileMenuOpen !== isOpen) return;
        const focusTarget = isOpen
          ? document.getElementById("closeMenuToggle")
          : document.getElementById("hamburgerToggle");
        if (focusTarget) focusTarget.focus();
      });
    }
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
      layers: `<polygon points="128 32 32 88 128 144 224 88 128 32"/><polyline points="32 136 128 192 224 136"/>`,
      pause: `<line x1="96" y1="56" x2="96" y2="200"/><line x1="160" y1="56" x2="160" y2="200"/>`,
      play: `<polygon points="80 56 200 128 80 200 80 56"/>`
    };
    return `<svg ${props}>${paths[name] || paths.sparkles}</svg>`;
  }

  let brandMarkSeq = 0;
  function brandMarkSvg(size = 34) {
    const uid = `ppMark${++brandMarkSeq}`;
    return `<svg class="brand-mark-svg" width="${size}" height="${size}" viewBox="0 0 128 128" role="img" aria-label="PayPulse">
      <defs>
        <linearGradient id="${uid}-tile" x1="12" y1="8" x2="116" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#24201D"/><stop offset="0.5" stop-color="#171412"/><stop offset="1" stop-color="#0B0908"/>
        </linearGradient>
        <radialGradient id="${uid}-glow" cx="104" cy="106" r="68" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#10B981" stop-opacity="0.24"/><stop offset="0.55" stop-color="#10B981" stop-opacity="0.07"/><stop offset="1" stop-color="#10B981" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${uid}-ink" x1="34" y1="24" x2="92" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#6EE7B7"/><stop offset="0.5" stop-color="#10B981"/><stop offset="1" stop-color="#047857"/>
        </linearGradient>
        <linearGradient id="${uid}-edge" x1="10" y1="10" x2="104" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#34D399" stop-opacity="0.6"/><stop offset="0.45" stop-color="#34D399" stop-opacity="0.12"/><stop offset="1" stop-color="#34D399" stop-opacity="0"/>
        </linearGradient>
        <clipPath id="${uid}-clip"><path d="M34 6H96L122 32V96A26 26 0 0 1 96 122H32A26 26 0 0 1 6 96V32A26 26 0 0 1 32 6Z"/></clipPath>
      </defs>
      <g clip-path="url(#${uid}-clip)">
        <path d="M34 6H96L122 32V96A26 26 0 0 1 96 122H32A26 26 0 0 1 6 96V32A26 26 0 0 1 32 6Z" fill="url(#${uid}-tile)"/>
        <rect width="128" height="128" fill="url(#${uid}-glow)"/>
        <circle cx="64" cy="64" r="48" fill="none" stroke="#10B981" stroke-opacity="0.09" stroke-width="2"/>
      </g>
      <path d="M34 6H96L122 32V96A26 26 0 0 1 96 122H32A26 26 0 0 1 6 96V32A26 26 0 0 1 32 6Z" fill="none" stroke="url(#${uid}-edge)" stroke-width="1.5"/>
      <path d="M36 98V30H62C80 30 92 39 92 51C92 63 80 72 62 72H36" fill="none" stroke="url(#${uid}-ink)" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M50 51H58L62 43L68 59L72 49H80" fill="none" stroke="#ECFDF5" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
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
      { hash: "#/platform", label: "Product" },
      { hash: "#/integrations", label: "Integrations" },
      { hash: "#/solutions", label: "Customers" },
      { hash: "#/", label: "Pricing", scrollTarget: "plans" }
    ];
    const authActions = `
      <div class="nav-actions-row public-nav-actions">
        <a href="#/login" class="nav-signin-btn">Sign In</a>
        <a href="#/onboarding" class="btn-pill btn-pill-primary public-nav-cta" aria-label="Get Started">
          <span>Get Started</span>
          <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
        </a>
      </div>
    `;

    return `
      <div class="announcement-ribbon">
        <div class="announcement-inner">
          <span class="announcement-badge">NEW</span>
          <span>PayPulse now ships with a full Google Stack and human-gated WhatsApp dispatch.</span>
          <a href="#/integrations">See the integration layer ${iconSvg("arrowRight", 13)}</a>
        </div>
      </div>

      <header class="public-nav-wrapper">
        <nav class="public-nav-pill" aria-label="Primary navigation">
          <button type="button" id="hamburgerToggle" class="nav-menu-trigger" aria-controls="mobileOverlayMenu" aria-expanded="${state.mobileMenuOpen}" aria-label="Open navigation menu">
            ${iconSvg("menu", 19)}
            <span>Menu</span>
          </button>
          <a href="#/" class="public-nav-brand" aria-label="PayPulse home">
            <span class="public-nav-brand-mark" aria-hidden="true">${brandMarkSvg(34)}</span>
            <span class="public-nav-brand-name">PayPulse</span>
          </a>
          ${authActions}
        </nav>
      </header>

      <div id="mobileOverlayMenu" class="public-menu-overlay ${state.mobileMenuOpen ? "open" : ""}" aria-hidden="${!state.mobileMenuOpen}">
        <section class="public-menu-panel" role="dialog" aria-modal="true" aria-labelledby="publicMenuTitle">
          <h2 id="publicMenuTitle" class="public-menu-visually-hidden">PayPulse navigation</h2>
          <header class="public-menu-header">
            <button type="button" id="closeMenuToggle" class="nav-menu-trigger public-menu-close" aria-label="Close navigation menu">
              ${iconSvg("close", 19)}
              <span>Close</span>
            </button>
            <a href="#/" class="public-nav-brand public-menu-brand" aria-label="PayPulse home" data-close-mobile>
              <span class="public-nav-brand-mark" aria-hidden="true">${brandMarkSvg(34)}</span>
              <span class="public-nav-brand-name">PayPulse</span>
            </a>
            ${authActions}
          </header>

          <div class="public-menu-content">
            <div class="public-menu-link-groups">
              <nav class="public-menu-link-group" aria-label="Explore PayPulse">
                <h3 class="public-menu-section-label">Explore</h3>
                ${links
                  .map(
                    (link, index) => `
                      <a href="${link.hash}" ${link.scrollTarget ? `data-scroll-target="${link.scrollTarget}"` : ""} class="public-menu-link ${currentRoute === link.hash && !link.scrollTarget ? "is-current" : ""}" ${currentRoute === link.hash && !link.scrollTarget ? 'aria-current="page"' : ""} data-close-mobile style="--menu-order:${index}">
                        <span>${link.label}</span>
                        <span class="public-menu-link-icon">${iconSvg("arrowUpRight", 17)}</span>
                      </a>`
                  )
                  .join("")}
              </nav>
              <nav class="public-menu-link-group" aria-label="Company">
                <h3 class="public-menu-section-label">Company</h3>
                <a href="#/login" class="public-menu-link" data-close-mobile style="--menu-order:0">
                  <span>Company Sign In</span>
                  <span class="public-menu-link-icon">${iconSvg("arrowUpRight", 17)}</span>
                </a>
                <a href="#/onboarding" class="public-menu-link" data-close-mobile style="--menu-order:1">
                  <span>Create Workspace</span>
                  <span class="public-menu-link-icon">${iconSvg("arrowUpRight", 17)}</span>
                </a>
                <a href="#/app/overview" class="public-menu-link" data-close-mobile style="--menu-order:2">
                  <span>Live Dashboard</span>
                  <span class="public-menu-link-icon">${iconSvg("arrowUpRight", 17)}</span>
                </a>
              </nav>
            </div>

            <aside class="public-menu-feature">
              <div class="public-menu-feature-top">
                <span>PayPulse Agent</span>
                <span class="public-menu-feature-status"><span></span> Human-gated</span>
              </div>
              <div class="public-menu-feature-visual" aria-hidden="true">
                <span class="public-menu-orbit public-menu-orbit-wide"></span>
                <span class="public-menu-orbit public-menu-orbit-tight"></span>
                <span class="public-menu-feature-mark">${brandMarkSvg(58)}</span>
              </div>
              <h3>Every reminder stays under human control.</h3>
              <p>Google-connected workflows with approval before WhatsApp dispatch.</p>
              <a href="#/integrations" class="public-menu-feature-link" data-close-mobile>
                <span>Explore integrations</span>
                ${iconSvg("arrowRight", 17)}
              </a>
            </aside>
          </div>
        </section>
      </div>
    `;
  }

  function renderPublicFooter() {
    const footerLinks = [
      {
        title: "Product",
        links: [
          { label: "Agent Overview", hash: "#/" },
          { label: "Capabilities", hash: "#/platform" },
          { label: "Live Dashboard", hash: "#/app/overview" },
          { label: "Google & Channels", hash: "#/integrations" }
        ]
      },
      {
        title: "Solutions",
        links: [
          { label: "Microfinance", hash: "#/solutions" },
          { label: "SME Credit", hash: "#/solutions" },
          { label: "BNPL & Solar", hash: "#/solutions" },
          { label: "Role Workflows", hash: "#/" }
        ]
      },
      {
        title: "Company",
        links: [
          { label: "Sign In", hash: "#/login" },
          { label: "Create Workspace", hash: "#/onboarding" },
          { label: "Borrowers & Loans", hash: "#/app/borrowers" },
          { label: "Reminder Delivery", hash: "#/app/reminders" }
        ]
      }
    ];

    return `
      <footer class="site-footer flint-footer">
        <div class="container-editorial footer-container">
          <div class="footer-grid">
            <div class="footer-brand-block">
              <div class="brand-lockup footer-brand-lockup">
                <span class="brand-mark">
                  <img class="footer-brand-logo" src="./paypulse-logo.svg" alt="PayPulse" />
                </span>
              </div>
              <p class="footer-description">
                Agentic loan-return operations for lending organizations. Google-aware, WhatsApp-native, and always gated by a human approval step.
              </p>
              <div class="status-pill status-emerald footer-status-pill">
                <span class="pulse-dot pulse-dot-bright"></span>
                <span>Stage 2 Interactive Visual Prototype</span>
              </div>
            </div>

            <nav class="footer-nav-columns" aria-label="Footer navigation">
              ${footerLinks
                .map(
                  (group) => `
                <div class="footer-link-group">
                  <h2 class="footer-group-title">${esc(group.title)}</h2>
                  <div class="footer-link-list">
                    ${group.links.map((l) => `<a class="footer-link" href="${l.hash}">${esc(l.label)}</a>`).join("")}
                  </div>
                </div>`
                )
                .join("")}
            </nav>
          </div>

          <section class="footer-safety" aria-label="Safety Surface">
            <h2 class="footer-safety-title">Safety Surface</h2>
            <div class="footer-safety-list">
              <div class="footer-safety-item"><span class="footer-safety-dot"></span><span>Human gate: reviewer_confirmed = true</span></div>
              <div class="footer-safety-item"><span class="footer-safety-dot"></span><span>Failed retry: allow_retry_failed = true</span></div>
              <div class="footer-safety-item"><span class="footer-safety-dot"></span><span>Preview default: dry_run = true</span></div>
              <div class="footer-safety-item"><span class="footer-safety-dot"></span><span>WhatsApp: Green-API + Meta Cloud API</span></div>
            </div>
          </section>

          <div class="footer-wordmark-band" data-reveal>
            <span class="footer-wordmark" aria-hidden="true">PayPulse</span>
          </div>

          <div class="footer-bottom">
            <span>PayPulse Agentic Operations Platform — Prototype Preview</span>
            <span>Emerald Ledger (#059669) + Warm Obsidian (#201D1D)</span>
          </div>
        </div>
      </footer>
    `;
  }

  /* -------------------- Page 1: Flint-Inspired Flagship Homepage -------------------- */
  function renderHomepage() {
    const sim = DATA.simScenarios[state.simScenario];
    const stage = DATA.pipelineStages[state.pipelineStage];
    const bentoCompany = DATA.companies[state.bentoCompany];
    const filteredLoans = bentoCompany.loans.filter((l) =>
      state.bentoFilter === "all" ? true : l.dueBucket === state.bentoFilter
    );
    const role = DATA.rolesShowcase[state.roleTab];
    const faqItems = [
      {
        q: "Why not just use a generic chatbot?",
        a: "A chatbot can write a polite message, but it cannot prove which loan record it read. PayPulse binds every draft to a tenant-scoped ledger row, a deterministic due-date calculation, a verified WhatsApp sender, and an operator sign-off trail."
      },
      {
        q: "Does PayPulse contact borrowers without a human?",
        a: "No. Every drafted reminder stays in a pending state until an authorized company reviewer inspects the borrower, amount, and exact copy. The dispatch endpoint rejects anything without reviewer_confirmed = true."
      },
      {
        q: "Can multiple lending companies share one platform safely?",
        a: "Each company receives its own isolated workspace with separate borrowers, loans, reminders, WhatsApp credentials, AI settings, and audit history. A loan officer only sees rows belonging to their own company_id."
      },
      {
        q: "What happens when WhatsApp delivery fails?",
        a: "Queued requests are never presented as delivered. PayPulse records API acceptance, webhook events, and Sync Delivery results separately, then exposes the exact failure reason so an operator can retry with allow_retry_failed = true."
      },
      {
        q: "Can it connect to our Google Sheets loan book?",
        a: "The platform is designed around Google Workspace. The prototype shows two-way Google Sheets sync, Google Sign-In OAuth, Gemini drafting, and Gmail formal-notice fallback alongside Green-API and Meta WhatsApp rails."
      }
    ];

    return `
      ${renderPublicNav("#/")}

      <main class="flint-page">
        <!-- HERO: Editorial split + animated autonomous loop motif -->
        <section class="flint-hero" id="top">
          <div class="container-editorial flint-hero-grid">
            <div class="flint-hero-copy" data-reveal>
              <span class="eyebrow-pill flint-eyebrow">
                <span class="pulse-dot"></span>
                <span>Agentic recovery, human-approved</span>
              </span>

              <h1 class="flint-hero-title">
                Agentic speed.<br />
                <span>Human control.</span>
              </h1>

              <p class="flint-hero-lead">
                PayPulse runs the entire loan-return loop for your lending company — finds due installments, drafts respectful WhatsApp reminders, waits for your approval, then verifies delivery.
              </p>

              <div class="hero-cta-cluster">
                <a href="#/onboarding" class="btn-pill btn-pill-primary">
                  <span>Get Started</span>
                  <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
                </a>
                <button type="button" class="btn-secondary-link" data-scroll-target="agent-demo">
                  <span>See the agent work</span>
                  <span>${iconSvg("arrowRight", 15)}</span>
                </button>
              </div>

              <div class="flint-proof-rail" aria-label="Platform proof points" data-reveal-stagger>
                <div class="flint-proof-item">
                  <span class="flint-proof-icon">${iconSvg("shieldCheck", 18)}</span>
                  <span><strong>100% gated</strong><br />Human approval required</span>
                </div>
                <div class="flint-proof-item">
                  <span class="flint-proof-icon">${iconSvg("building", 18)}</span>
                  <span><strong>Per-company</strong><br />Isolated tenant workspace</span>
                </div>
                <div class="flint-proof-item">
                  <span class="flint-proof-icon">${iconSvg("table", 18)}</span>
                  <span><strong>Google-native</strong><br />Sheets, Gemini, Gmail, OAuth</span>
                </div>
                <div class="flint-proof-item">
                  <span class="flint-proof-icon">${iconSvg("send", 18)}</span>
                  <span><strong>Verified receipts</strong><br />Green-API + Meta webhooks</span>
                </div>
              </div>
            </div>

            <div class="flint-hero-art" data-reveal>
              <div class="flint-loop-shell" role="img" aria-label="PayPulse loan-return loop: find dues, draft reminders, human approval, dispatch, verify, learn">
                <div class="flint-loop-glow flint-loop-glow-a"></div>
                <div class="flint-loop-glow flint-loop-glow-b"></div>
                <svg class="flint-loop-svg" viewBox="0 0 520 520" aria-hidden="true">
                  <defs>
                    <linearGradient id="flintLoopGradient" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stop-color="var(--color-primary)" />
                      <stop offset="48%" stop-color="var(--color-primary-lift)" />
                      <stop offset="100%" stop-color="var(--color-osmo-electric)" />
                    </linearGradient>
                    <filter id="flintLoopShadow" x="-40%" y="-40%" width="180%" height="180%">
                      <feGaussianBlur stdDeviation="9" />
                    </filter>
                  </defs>
                  <circle cx="260" cy="260" r="178" fill="none" stroke="rgba(32,29,29,0.08)" stroke-width="30" />
                  <circle cx="260" cy="260" r="178" fill="none" stroke="url(#flintLoopGradient)" stroke-width="14" stroke-linecap="round" stroke-dasharray="250 868" filter="url(#flintLoopShadow)" opacity="0.45" />
                  <circle cx="260" cy="260" r="178" fill="none" stroke="url(#flintLoopGradient)" stroke-width="8" stroke-linecap="round" stroke-dasharray="250 868" />
                  <circle cx="260" cy="82" r="7" fill="var(--color-primary)" />
                  <circle cx="438" cy="260" r="7" fill="var(--color-primary-lift)" />
                  <circle cx="260" cy="438" r="7" fill="var(--color-obsidian)" />
                  <circle cx="82" cy="260" r="7" fill="var(--color-primary-bright)" />
                </svg>

                <div class="flint-loop-core">
                  <span class="flint-loop-kicker">PAYPULSE AGENT</span>
                  <span class="flint-loop-mark">${iconSvg("sparkles", 30)}</span>
                  <strong>Return loop active</strong>
                  <span class="font-mono">tenant scoped · human gated</span>
                </div>

                <div class="flint-loop-node loop-node-a"><span>01</span> Find due</div>
                <div class="flint-loop-node loop-node-b"><span>02</span> Draft</div>
                <div class="flint-loop-node loop-node-c"><span>03</span> Approve</div>
                <div class="flint-loop-node loop-node-d"><span>04</span> Dispatch</div>
                <div class="flint-loop-node loop-node-e"><span>05</span> Verify</div>
                <div class="flint-loop-node loop-node-f"><span>06</span> Learn</div>
              </div>

              <div class="flint-hero-caption">
                <span class="pulse-dot pulse-dot-bright"></span>
                <span>Find due returns → draft → human gate → verified receipt → smarter next cycle</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Integrated-with band -->
        <section class="flint-integrated-band" aria-label="Integrated with">
          <div class="container-editorial flint-integrated-inner">
            <span class="flint-integrated-label">Integrated With</span>
            <div class="flint-integrated-logos osmo-marquee ${state.integrationsPaused ? "is-paused" : ""}" aria-label="Integrated with Google Gemini, Google Sheets, Google Sign-In, Gmail, Green-API and Meta WhatsApp">
              <div class="osmo-marquee-track">
                <div class="osmo-marquee-set">
                  <span class="osmo-marquee-item">Google Gemini</span>
                  <span class="osmo-marquee-item">Google Sheets</span>
                  <span class="osmo-marquee-item">Google Sign-In</span>
                  <span class="osmo-marquee-item">Gmail</span>
                  <span class="osmo-marquee-item">Green-API</span>
                  <span class="osmo-marquee-item">Meta WhatsApp</span>
                </div>
                <div class="osmo-marquee-set" aria-hidden="true">
                  <span class="osmo-marquee-item">Google Gemini</span>
                  <span class="osmo-marquee-item">Google Sheets</span>
                  <span class="osmo-marquee-item">Google Sign-In</span>
                  <span class="osmo-marquee-item">Gmail</span>
                  <span class="osmo-marquee-item">Green-API</span>
                  <span class="osmo-marquee-item">Meta WhatsApp</span>
                </div>
              </div>
            </div>
            <button type="button" class="marquee-toggle" data-marquee-toggle aria-pressed="${state.integrationsPaused}" aria-label="${state.integrationsPaused ? "Play" : "Pause"} integrations animation" title="${state.integrationsPaused ? "Play" : "Pause"} integrations animation">
              ${iconSvg(state.integrationsPaused ? "play" : "pause", 16)}
            </button>
          </div>
        </section>

        <!-- Customer proof quote -->
        <section class="flint-section flint-quote-section">
          <div class="container-editorial">
            <figure class="flint-quote-card" data-reveal>
              <div class="flint-quote-mark">“</div>
              <blockquote>
                PayPulse gives our loan officers the speed of an AI assistant and the discipline of a branch manager. Drafts arrive ready, but nothing reaches a borrower until we approve it.
              </blockquote>
              <figcaption>
                <span class="flint-quote-avatar">AS</span>
                <span>
                  <strong>Ayesha Siddiqui</strong>
                  <small>Loan Ops Lead · Indus Microfinance Co. · Prototype scenario</small>
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        <!-- Problem section -->
        <section class="flint-section flint-problem-section" id="problem">
          <div class="container-editorial">
            <div class="flint-section-head" data-reveal>
              <div>
                <span class="eyebrow-pill">The operations problem</span>
                <h2 class="flint-section-title">Why loan returns keep stalling.</h2>
              </div>
              <p class="flint-section-subtitle">
                Lending teams do not lack effort. They lack a clean loop between the loan book, the borrower conversation, and the proof that a message actually landed.
              </p>
            </div>

            <div class="flint-problem-grid" data-reveal data-reveal-stagger>
              <article class="flint-problem-card flint-problem-card-lead">
                <span class="flint-problem-number">01</span>
                <h3>The ledger and the conversation drift apart.</h3>
                <p>
                  Due dates live in a spreadsheet, reminders live in a phone, and delivery proof lives in a provider dashboard. Reconciling them eats the morning.
                </p>
                <div class="flint-problem-foot">
                  <span>${iconSvg("table", 17)}</span> Sheets → WhatsApp → receipt → ledger
                </div>
              </article>

              <article class="flint-problem-card">
                <span class="flint-problem-number">02</span>
                <h3>Generic messages strain relationships.</h3>
                <p>
                  Borrowers respond to respect and precision. A blast that ignores installment number, exact balance, or prior history creates noise instead of settlement.
                </p>
              </article>

              <article class="flint-problem-card">
                <span class="flint-problem-number">03</span>
                <h3>“Sent” is not the same as delivered.</h3>
                <p>
                  API acceptance, handset delivery, and borrower reply are different states. PayPulse never hides that distinction behind a green checkmark.
                </p>
              </article>
            </div>
          </div>
        </section>

        <!-- Solution + interactive live agent demo -->
        <section class="flint-section flint-solution-section" id="agent-demo">
          <div class="container-editorial">
            <div class="flint-section-head flint-section-head-light" data-reveal>
              <div>
                <span class="eyebrow-pill eyebrow-pill-dark">Your solution: PayPulse</span>
                <h2 class="flint-section-title">One agent. The whole return loop.</h2>
              </div>
              <p class="flint-section-subtitle">
                PayPulse watches the loan book, prepares respectful drafts, brings your team in at the exact decision point, and learns from every confirmed receipt.
              </p>
            </div>

            <div class="flint-loop-steps" data-reveal data-reveal-stagger>
              ${["Find Opportunity", "Create Draft", "Human Review", "Dispatch", "Verify Receipt", "Learn & Sync"]
                .map(
                  (label, idx) => `
                <div class="flint-loop-step">
                  <span class="font-mono">0${idx + 1}</span>
                  <strong>${label}</strong>
                  ${idx < 5 ? `<span class="flint-loop-arrow">${iconSvg("arrowRight", 14)}</span>` : ""}
                </div>`
                )
                .join("")}
            </div>

            <div class="flint-sim-showcase bezel-dark-outer" data-reveal>
              <div class="bezel-dark-inner">
                <div class="sim-header">
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="eyebrow-pill eyebrow-pill-dark">
                      <span class="pulse-dot pulse-dot-bright"></span>
                      <span>Live Agent Trace</span>
                    </span>
                    <span style="font-size:12.5px;color:var(--color-on-dark-subtle);">Try a scenario below</span>
                  </div>
                  <span class="font-mono" style="font-size:11.5px;color:var(--color-on-dark-subtle);">${esc(sim.modelTag)}</span>
                </div>

                <div class="sim-body">
                  <div class="sim-scenario-tabs" role="group" aria-label="Simulator scenarios">
                    ${Object.values(DATA.simScenarios)
                      .map(
                        (sc) => `
                      <button type="button"
                        class="sim-tab-btn ${state.simScenario === sc.id ? "active" : ""}"
                        aria-pressed="${state.simScenario === sc.id ? "true" : "false"}"
                        data-sim-tab="${sc.id}">
                        ${esc(sc.tabLabel)}
                      </button>`
                      )
                      .join("")}
                  </div>

                  <div class="sim-prompt-box">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                      <span style="font-size:11px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:0.08em;color:var(--color-primary-glow);">${esc(sim.companyBadge)}</span>
                      <span style="font-size:11px;font-family:var(--font-mono);color:var(--color-on-dark-subtle);">SSE Stream</span>
                    </div>
                    <div style="font-size:13.5px;color:var(--color-on-dark);font-weight:500;">"${esc(sim.userPrompt)}"</div>
                  </div>

                  <div>
                    ${sim.steps
                      .map(
                        (st, idx) => `
                      <div class="sim-trace-step">
                        <span style="width:22px;height:22px;border-radius:6px;background:rgba(52,211,153,0.16);color:var(--color-primary-glow);font-family:var(--font-mono);font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                          ${idx + 1}
                        </span>
                        <div style="min-width:0;flex:1;">
                          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                            <span class="font-mono" style="font-size:12px;color:var(--color-primary-glow);font-weight:600;">${esc(st.tool)}()</span>
                            <span class="font-mono" style="font-size:11px;color:var(--color-on-dark-subtle);">${esc(st.latency)}</span>
                          </div>
                          <div style="font-size:12.5px;color:var(--color-on-dark-muted);margin-top:3px;line-height:1.45;">${esc(st.detail)}</div>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>

                  <div class="sim-draft-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                      <span style="font-size:12px;font-weight:700;color:var(--color-primary-glow);">Prepared Draft → ${esc(sim.draftTarget)}</span>
                    </div>
                    <p style="margin:0;font-size:13px;line-height:1.55;color:var(--color-on-dark-secondary);font-style:italic;">
                      "${esc(sim.draftMessage)}"
                    </p>

                    <div class="sim-approve-row">
                      <span style="font-size:12px;color:var(--color-on-dark-subtle);" aria-live="polite">
                        ${state.simApproved
                          ? `Receipt ID <span class="font-mono" style="color:var(--color-primary-glow);">${esc(sim.sentReceipt.messageId)}</span> — ${esc(sim.sentReceipt.status)}`
                          : esc(sim.gateNote)}
                      </span>
                      <button type="button" id="simApproveBtn" class="btn-sim-approve ${state.simApproved ? "dispatched" : ""}" aria-pressed="${state.simApproved ? "true" : "false"}">
                        ${iconSvg(state.simApproved ? "check" : "send", 15)}
                        <span>${state.simApproved ? "Dispatched & Verified" : "Approve & Dispatch"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="flint-agent-note" data-reveal>
              ${iconSvg("shieldCheck", 18)}
              <span><strong>Gate invariant:</strong> The dispatch button is a prototype approval simulation. Production calls require <span class="font-mono">reviewer_confirmed = true</span> and start in <span class="font-mono">dry_run = true</span>.</span>
            </div>
          </div>
        </section>

        <!-- 6-stage operating architecture -->
        <section class="flint-section flint-work-section" id="workflow">
          <div class="container-editorial">
            <div class="flint-section-head" data-reveal>
              <div>
                <span class="eyebrow-pill">End-to-end architecture</span>
                <h2 class="flint-section-title">Built like an operator, not a chatbot.</h2>
              </div>
              <p class="flint-section-subtitle">
                Deterministic loan math, streaming tool traces, tenant isolation, and a strict approval boundary — the agent assists, your policy decides.
              </p>
            </div>

            <div class="pipeline-layout" data-reveal>
              <div class="pipeline-steps-rail" role="group" aria-label="Autonomous workflow stages">
                ${DATA.pipelineStages
                  .map(
                    (st, idx) => `
                  <button type="button" class="pipeline-step-btn ${state.pipelineStage === idx ? "active" : ""}" aria-pressed="${state.pipelineStage === idx ? "true" : "false"}" data-pipeline-idx="${idx}">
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

                    <div style="background:var(--color-obsidian-panel);color:var(--color-on-dark-secondary);border-radius:16px;padding:18px 20px;border:1px solid rgba(255,255,255,0.1);">
                      <div style="font-family:var(--font-mono);font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:var(--color-primary-glow);margin-bottom:10px;">
                        ${esc(stage.payloadTitle)}
                      </div>
                      <pre class="font-mono" style="margin:0;font-size:12.5px;line-height:1.65;white-space:pre-wrap;color:var(--color-on-dark);">${esc(stage.codeLines.join("\n"))}</pre>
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

        <!-- Asymmetrical bento: coverage proof -->
        <section class="flint-section flint-bento-section" style="background:var(--color-surface);border-block:1px solid var(--color-border);">
          <div class="container-editorial">
            <div class="flint-section-head" data-reveal>
              <div>
                <span class="eyebrow-pill">Core platform coverage</span>
                <h2 class="flint-section-title">One system for borrowers, loan returns, and multi-company control.</h2>
              </div>
              <p class="flint-section-subtitle">
                Inspect live widgets below to see how each company manages active loans, return schedules, and honest delivery logs.
              </p>
            </div>

            <div class="bento-asymmetric" data-reveal data-reveal-stagger>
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
                          <button type="button" class="status-pill ${state.bentoFilter === f.id ? "status-emerald" : "status-neutral"}" style="cursor:pointer;min-height:32px;padding:4px 12px;" aria-pressed="${state.bentoFilter === f.id ? "true" : "false"}" data-bento-filter="${f.id}">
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
                    <h3 style="font-size:21px;font-weight:800;color:var(--color-on-dark);margin-top:14px;margin-bottom:10px;">
                      Zero unapproved messages leave your company.
                    </h3>
                    <p style="font-size:14px;color:var(--color-on-dark-muted);line-height:1.65;margin:0 0 20px;">
                      Every AI-drafted return reminder enters a staging state until an authorized team member inspects the recipient, amount, and copy.
                    </p>
                  </div>

                  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:16px;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:12px;color:var(--color-on-dark-subtle);">
                      <span>Dispatch Policy</span>
                      <span class="font-mono" style="color:var(--color-primary-glow);">ENFORCED</span>
                    </div>
                    <div class="font-mono" style="font-size:12.5px;color:var(--color-on-dark);">
                      reviewer_confirmed === true
                    </div>
                    <div style="font-size:12px;color:var(--color-on-dark-subtle);margin-top:8px;">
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
                        <span style="font-size:13px;font-weight:600;">2. Sent → Delivered</span>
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

        <!-- Google ecosystem & WhatsApp rails -->
        <section class="flint-section flint-integrations-section" id="stack">
          <div class="container-editorial">
            <div class="flint-section-head" data-reveal>
              <div>
                <span class="eyebrow-pill">Google ecosystem & channels</span>
                <h2 class="flint-section-title">Runs inside the tools your team already trusts.</h2>
              </div>
              <p class="flint-section-subtitle">
                Gemini reasoning, Google Sheets loan books, Google Sign-In, Gmail fallback, and live WhatsApp delivery — configured per company.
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
                    <h3 style="font-size:21px;font-weight:800;color:var(--color-on-dark);margin:14px 0 10px;">
                      Green-API & Meta Cloud API working side by side.
                    </h3>
                    <p style="font-size:14px;color:var(--color-on-dark-muted);line-height:1.65;margin:0 0 18px;">
                      Choose direct QR-linked WhatsApp messaging without Meta template delays, or run official verified business templates — configurable per company.
                    </p>
                  </div>

                  <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
                    <div style="padding:12px 14px;border-radius:12px;background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.28);display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-size:13.5px;font-weight:700;color:var(--color-on-dark);">Green-API Direct Text</div>
                        <div style="font-size:12px;color:var(--color-primary-glow);">Full return messages + /webhooks/green-api</div>
                      </div>
                      <span class="status-pill status-emerald">Live</span>
                    </div>

                    <div style="padding:12px 14px;border-radius:12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-size:13.5px;font-weight:700;color:var(--color-on-dark);">Meta WhatsApp Cloud API</div>
                        <div style="font-size:12px;color:var(--color-on-dark-subtle);">Preflight check + template dispatch</div>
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

        <!-- Roles -->
        <section class="flint-section flint-roles-section" style="background:var(--color-surface);border-top:1px solid var(--color-border);">
          <div class="container-editorial">
            <div class="bezel-outer" data-reveal>
              <div class="bezel-inner" style="padding:36px;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:28px;">
                  <div>
                    <span class="eyebrow-pill">Built for every role</span>
                    <h2 style="font-size:28px;font-weight:800;margin-top:10px;">How your lending team uses PayPulse daily</h2>
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${Object.entries(DATA.rolesShowcase)
                      .map(
                        ([key, val]) => `
                      <button type="button" class="btn-secondary-link"
                        style="min-height:40px;padding:8px 16px;${state.roleTab === key ? "background:var(--color-ink);color:var(--color-on-dark);border-color:var(--color-ink);" : ""}"
                        aria-pressed="${state.roleTab === key ? "true" : "false"}"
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

        <!-- Plans -->
        <section class="flint-section flint-plans-section" id="plans">
          <div class="container-editorial">
            <div class="flint-section-head" data-reveal>
              <div>
                <span class="eyebrow-pill">Ways to run PayPulse</span>
                <h2 class="flint-section-title">Pick the right level of involvement.</h2>
              </div>
              <p class="flint-section-subtitle">
                Both plans keep the human approval gate. The difference is who watches the queue and tunes the operating cadence.
              </p>
            </div>

            <div class="flint-plan-grid" data-reveal data-reveal-stagger>
              <article class="flint-plan-card">
                <div class="flint-plan-top">
                  <span class="eyebrow-pill">For in-house teams</span>
                  <h3>Guided</h3>
                  <p>Your loan officers run the daily return queue with PayPulse doing the heavy lifting.</p>
                  <div class="flint-plan-price">Custom <span>/ company workspace</span></div>
                </div>
                <div class="flint-plan-features">
                  <span>${iconSvg("check", 16)} Isolated company dashboard</span>
                  <span>${iconSvg("check", 16)} Gemini / Groq draft generation</span>
                  <span>${iconSvg("check", 16)} Google Sheets + WhatsApp rails</span>
                  <span>${iconSvg("check", 16)} Mandatory operator approval</span>
                </div>
                <a href="#/onboarding" class="btn-pill btn-pill-dark flint-plan-cta">
                  <span>Start Guided</span>
                  <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                </a>
              </article>

              <article class="flint-plan-card flint-plan-card-featured">
                <div class="flint-plan-featured-tag">FULLY MANAGED</div>
                <div class="flint-plan-top">
                  <span class="eyebrow-pill">For lean credit teams</span>
                  <h3>Fully Managed</h3>
                  <p>PayPulse operations helps configure cadence, monitor delivery, and keep the loop improving.</p>
                  <div class="flint-plan-price">Custom <span>/ portfolio</span></div>
                </div>
                <div class="flint-plan-features">
                  <span>${iconSvg("check", 16)} Everything in Guided</span>
                  <span>${iconSvg("check", 16)} Cadence & tone policy tuning</span>
                  <span>${iconSvg("check", 16)} Delivery failure triage</span>
                  <span>${iconSvg("check", 16)} Your approver still holds the final gate</span>
                </div>
                <a href="#/onboarding" class="btn-pill btn-pill-primary flint-plan-cta">
                  <span>Talk to PayPulse</span>
                  <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                </a>
              </article>
            </div>
          </div>
        </section>

        <!-- FAQ -->
        <section class="flint-section flint-faq-section" id="faq">
          <div class="container-editorial flint-faq-grid">
            <div data-reveal>
              <span class="eyebrow-pill">Common questions</span>
              <h2 class="flint-section-title">Why teams choose an agent, not another bot.</h2>
              <p class="flint-section-subtitle">
                The question is not whether AI can write a reminder. It is whether it can operate safely inside a regulated lending workflow.
              </p>
              <a href="#/platform" class="btn-secondary-link" style="margin-top:18px;">
                <span>Read platform architecture</span>
                <span>${iconSvg("arrowRight", 15)}</span>
              </a>
            </div>

            <div class="flint-faq-list" data-reveal>
              ${faqItems
                .map(
                  (item, idx) => `
                <div class="flint-faq-item ${state.faqOpen === idx ? "open" : ""}">
                  <button type="button" data-faq-idx="${idx}" aria-expanded="${state.faqOpen === idx}">
                    <span>${esc(item.q)}</span>
                    <span class="flint-faq-toggle">${iconSvg(state.faqOpen === idx ? "close" : "plus", 16)}</span>
                  </button>
                  ${state.faqOpen === idx ? `<p>${esc(item.a)}</p>` : ""}
                </div>`
                )
                .join("")}
            </div>
          </div>
        </section>

        <!-- Closing CTA -->
        <section class="flint-final-cta">
          <div class="container-editorial flint-final-cta-inner" data-reveal>
            <div>
              <span class="eyebrow-pill eyebrow-pill-dark">Ready when your team is</span>
              <h2>Give PayPulse the returns.<br />Keep the final say.</h2>
              <p>Connect your loan book, choose your WhatsApp rail, and watch the first approval-ready draft appear in minutes.</p>
            </div>
            <div class="flint-final-cta-actions">
              <a href="#/onboarding" class="btn-pill btn-pill-primary">
                <span>Get Started</span>
                <span class="btn-icon-nest">${iconSvg("arrowUpRight", 16)}</span>
              </a>
              <a href="#/app/overview" class="btn-pill btn-pill-ghost">
                <span>Explore the Dashboard</span>
                <span class="btn-icon-nest">${iconSvg("arrowRight", 16)}</span>
              </a>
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
                    <h2 style="font-size:24px;color:var(--color-on-dark);margin-top:10px;">Real-time Reasoning vs. Deterministic Action</h2>
                  </div>
                  <span class="font-mono" style="font-size:12px;color:var(--color-on-dark-subtle);">POST /agent/chat/stream</span>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px;">
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:var(--color-primary-glow);">01 · GROUNDED SQL</div>
                    <h3 style="font-size:16px;color:var(--color-on-dark);margin:8px 0 6px;">Zero Numeric Hallucination</h3>
                    <p style="font-size:13.5px;color:var(--color-on-dark-muted);margin:0;">Every loan balance, installment date, and phone number originates strictly from your company's database rows.</p>
                  </div>
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:var(--color-primary-glow);">02 · STREAMING TRACE</div>
                    <h3 style="font-size:16px;color:var(--color-on-dark);margin:8px 0 6px;">Auditable Step-by-Step Logs</h3>
                    <p style="font-size:13.5px;color:var(--color-on-dark-muted);margin:0;">Loan officers inspect every tool invocation live before trusting or approving the AI agent's recommendation.</p>
                  </div>
                  <div style="padding:18px;border-radius:16px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);">
                    <div class="font-mono" style="font-size:11px;color:var(--color-primary-glow);">03 · IDEMPOTENT DISPATCH</div>
                    <h3 style="font-size:16px;color:var(--color-on-dark);margin:8px 0 6px;">Duplicate-Send Prevention</h3>
                    <p style="font-size:13.5px;color:var(--color-on-dark-muted);margin:0;">Guards against accidental double-messaging the same borrower for the same installment return cycle.</p>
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
    const deliveryStages = [
      { label: "Queued", detail: "Provider accepted the request. Delivery is not confirmed yet." },
      { label: "Sent", detail: "The provider reports that the message left its system." },
      { label: "Delivered", detail: "A delivery receipt confirms the message reached the device." },
      { label: "Read", detail: "A read receipt is available when the channel provides one." }
    ];
    const deliveryStage = deliveryStages[state.deliveryDemoStep];

    return `
      ${renderPublicNav("#/integrations")}

      <main>
        <section class="subpage-header integrations-page-header">
          <div class="container-editorial">
            <span class="eyebrow-pill">Integrations built around your workflow</span>
            <h1 class="hero-title" style="max-width:18ch;">Your loan data, AI, and messaging in one clear loop.</h1>
            <p class="hero-lead">
              See how Google Workspace, AI drafting, WhatsApp providers, and delivery receipts fit together. Choose your systems per company and keep an operator in control of every message.
            </p>
            <div class="integration-trust-row" aria-label="Integration principles">
              <span>${iconSvg("table", 16)} Company-scoped data</span>
              <span>${iconSvg("shieldCheck", 16)} Human-approved dispatch</span>
              <span>${iconSvg("refresh", 16)} Delivery state visibility</span>
            </div>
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
                    <span class="status-pill status-info">Interactive preview</span>
                  </div>
                  <p style="font-size:14.5px;color:var(--color-ink-secondary);margin:0 0 18px;">
                    In a connected deployment, the mapped fields can sync borrower and loan data into PayPulse and return settlement or delivery updates to the sheet. This table is an illustrative mapping preview.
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
                  <div class="integration-sync-preview">
                    <div>
                      <span class="integration-live-indicator" aria-hidden="true"></span>
                      <div>
                        <strong data-sync-preview-status aria-live="polite">Ready to preview</strong>
                        <span data-sync-preview-detail>Demo only · no external spreadsheet is connected</span>
                      </div>
                    </div>
                    <button type="button" class="btn-secondary-link" data-run-sync-preview>
                      <span>${iconSvg("refresh", 15)} Run sync preview</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Google AI, Auth & Gmail Card -->
              <div style="display:flex;flex-direction:column;gap:18px;">
                <div class="bezel-outer">
                  <div class="bezel-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <strong style="font-size:17px;">Google Gemini Reasoning Engine</strong>
                      <span class="status-pill status-info">Provider options</span>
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
                      <span class="status-pill status-info">Company-configured</span>
                    </div>
                    <p style="margin:0;font-size:14px;color:var(--color-ink-secondary);">
                      Company admins sign in securely with Google Workspace credentials and trigger formal Gmail settlement receipts whenever WhatsApp delivery fails or formal notices are required.
                    </p>
                  </div>
                </div>

                <div class="bezel-dark-outer">
                  <div class="bezel-dark-inner" style="padding:24px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong style="font-size:17px;color:var(--color-on-dark);">WhatsApp delivery providers</strong>
                    <span class="status-pill status-neutral">Delivery preview</span>
                    </div>
                    <p style="margin:0;font-size:14px;color:var(--color-on-dark-muted);">
                      Connect a QR-linked Green-API instance or an approved Meta Cloud API sender. Webhook receipts and manual sync keep queued, sent, delivered, and read states distinct.
                    </p>
                  <div class="delivery-demo" aria-label="Interactive delivery status preview">
                    <div class="delivery-demo-steps" role="group" aria-label="Choose a simulated delivery state">
                      ${deliveryStages.map((item, index) => `
                        <button type="button" class="delivery-demo-step ${index <= state.deliveryDemoStep ? "is-complete" : ""} ${index === state.deliveryDemoStep ? "is-current" : ""}" data-delivery-step="${index}" data-delivery-label="${item.label}" data-delivery-detail="${item.detail}" aria-pressed="${index === state.deliveryDemoStep}">
                          <span class="font-mono">0${index + 1}</span>${item.label}
                        </button>
                      `).join("")}
                    </div>
                    <p class="delivery-demo-response" data-delivery-response aria-live="polite"><strong>${deliveryStage.label}</strong> · ${deliveryStage.detail} <span>Simulated preview</span></p>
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

  /* -------------------- Page 4: Lending Teams & Solutions -------------------- */
  function renderSolutionsPage() {
    const industry = DATA.solutionsIndustries[state.solutionIndustry];
    const cadence = DATA.cadenceSteps[state.cadenceIndex];
    const customerExamples = {
      microfinance: { borrower: "Tariq sb", organization: "Indus Microfinance", reference: "LN-IMF-2041", record: "Loan LN-IMF-2041", amount: "PKR 68,500", scheduleItem: "Installment #3" },
      sme: { borrower: "Amina", organization: "Crescent SME Finance", reference: "LN-SME-3021", record: "Loan LN-SME-3021", amount: "PKR 240,000", scheduleItem: "Installment #2" },
      installment: { borrower: "Hamza", organization: "Metro Installments", reference: "LN-BNPL-1182", record: "Loan LN-BNPL-1182", amount: "PKR 24,500", scheduleItem: "Installment #4" },
      trade: { borrower: "Northline team", organization: "Crescent Trade Credit", reference: "AR-TRD-552", record: "Invoice AR-TRD-552", amount: "PKR 240,000", scheduleItem: "Invoice #2" }
    }[state.solutionIndustry];
    const cadenceMessage = cadence.sampleText
      .replaceAll("Tariq sb", customerExamples.borrower)
      .replaceAll("Indus Microfinance", customerExamples.organization)
      .replaceAll("Loan LN-IMF-2041", customerExamples.record)
      .replaceAll("LN-IMF-2041", customerExamples.reference)
      .replaceAll("PKR 68,500", customerExamples.amount)
      .replace("Installment #3", customerExamples.scheduleItem);

    return `
      ${renderPublicNav("#/solutions")}

      <main>
        <section class="subpage-header customers-page-header">
          <div class="container-editorial">
            <span class="eyebrow-pill">Customers · lending teams</span>
            <h1 class="hero-title" style="max-width:19ch;">A recovery workflow shaped around the way you lend.</h1>
            <p class="hero-lead">
              Explore practical examples for microfinance, SME finance, installment retail, and trade credit. Switch a customer profile to see how borrower data, follow-up timing, and team approvals can fit together.
            </p>
            <p class="solutions-demo-note">Interactive examples use sample data. Connectors and portfolio figures shown here are demonstrations, not live customer accounts.</p>
          </div>
        </section>

        <section class="section-breath">
          <div class="container-editorial">
            <div class="solutions-industry-picker" role="group" aria-label="Choose a customer lending profile" data-reveal>
              ${Object.entries(DATA.solutionsIndustries)
                .map(
                  ([key, val]) => `
                <button type="button" class="solutions-industry-tab ${state.solutionIndustry === key ? "is-active" : ""}"
                  aria-pressed="${state.solutionIndustry === key ? "true" : "false"}"
                  data-solution-tab="${key}">
                  ${esc(val.title)}
                </button>`
                )
                .join("")}
            </div>

            <div class="bezel-outer solutions-industry-panel" data-reveal>
              <div class="bezel-inner">
                <div class="solutions-panel-heading">
                  <div>
                    <span class="solutions-panel-kicker">Selected lending profile</span>
                    <h2>${esc(industry.title)}</h2>
                    <p>${esc(industry.tagline)}</p>
                  </div>
                  <span class="status-pill status-info">Sample workflow</span>
                </div>

                <div class="solutions-kpi-grid" aria-label="Illustrative operating profile">
                  ${industry.kpis
                    .map(
                      (k) => `
                    <div class="solutions-kpi">
                      <div>${esc(k.label)}</div>
                      <strong class="font-mono">${esc(k.val)}</strong>
                    </div>`
                    )
                    .join("")}
                </div>

                <p class="solutions-sample-caption">Example configuration · adapt cadence, channels, and approval rules to your policies.</p>

                <div class="solutions-workflow-list" aria-label="Example team workflow">
                  ${industry.workflow
                    .map(
                      (w, idx) => `
                    <div class="solutions-workflow-item">
                      <span class="solutions-workflow-index">0${idx + 1}</span>
                      <span>${esc(w)}</span>
                    </div>`
                    )
                    .join("")}
                </div>
              </div>
            </div>

            <!-- Interactive Reminder Cadence Timeline Simulator -->
            <div class="bezel-dark-outer solutions-cadence-panel" data-reveal>
              <div class="bezel-dark-inner">
                <div class="solutions-cadence-heading">
                  <div>
                    <span class="eyebrow-pill eyebrow-pill-dark">Interactive example</span>
                    <h2>See how a reminder changes with the due date.</h2>
                    <p>Choose a milestone to preview a respectful message and the team action it can prompt.</p>
                  </div>
                  <span class="solutions-cadence-safety">Human approval stays required</span>
                </div>

                <div class="solutions-cadence-tabs" role="group" aria-label="Choose a reminder milestone">
                  ${DATA.cadenceSteps
                    .map(
                      (c, idx) => `
                    <button type="button" class="solutions-cadence-tab ${state.cadenceIndex === idx ? "is-active" : ""}" aria-pressed="${state.cadenceIndex === idx}" data-cadence-idx="${idx}">
                      <span class="font-mono">${esc(c.offset)}</span>
                      <strong>${esc(c.title)}</strong>
                    </button>`
                    )
                    .join("")}
                </div>

                <div class="solutions-message-preview" aria-live="polite" aria-atomic="true">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
                    <strong style="font-size:16px;color:var(--color-on-dark);">${esc(cadence.offset)} — ${esc(cadence.title)}</strong>
                    <span class="status-pill ${cadence.badgeClass}">${esc(cadence.status)}</span>
                  </div>
                  <p style="margin:0;font-size:14.5px;line-height:1.65;color:var(--color-on-dark-secondary);font-style:italic;">
                    "${esc(cadenceMessage)}"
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

      <main class="auth-page">
        <div class="container-editorial auth-split-shell ${isOnboarding ? "auth-onboarding" : "auth-login"}">
          <div class="auth-intro">
            <span class="eyebrow-pill">${isOnboarding ? "Workspace setup" : "Company workspace"}</span>
            <h1 class="hero-title">
              ${isOnboarding ? "Register your company loan dashboard." : "Sign in to your company recovery workspace."}
            </h1>
            <p class="hero-lead">
              Keep borrower records, return schedules, reminders, and delivery history together in a workspace built for your lending team.
            </p>

            <div class="auth-benefit-list" aria-label="Workspace features">
              <div>${iconSvg("building", 17)} <span><strong>Separate company data</strong><small>Borrowers and settings stay within their workspace.</small></span></div>
              <div>${iconSvg("shieldCheck", 17)} <span><strong>Approval before dispatch</strong><small>Your team reviews the recipient, amount, and message.</small></span></div>
              <div>${iconSvg("chatCircle", 17)} <span><strong>Clear delivery history</strong><small>Track provider states and confirmed receipts.</small></span></div>
            </div>

            <div class="auth-sample-workspaces">
              <div class="auth-sample-heading">
                <strong>Explore a sample workspace</strong>
                <span>Demo data · no credentials needed</span>
              </div>
              <div class="auth-sample-list">
                ${Object.values(DATA.companies)
                  .map(
                    (c) => `
                  <button type="button" class="auth-sample-button" data-open-company="${c.slug}">
                    <span class="auth-sample-mark">${iconSvg("building", 16)}</span>
                    <span><strong>${esc(c.name)}</strong><small>${esc(c.sector)} · ${esc(c.currency)}</small></span>
                    ${iconSvg("arrowRight", 15)}
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <section class="bezel-outer auth-card" aria-label="${isOnboarding ? "Create a company workspace" : "Sign in to a company workspace"}">
            <div class="bezel-inner">
              <div class="auth-card-heading">
                <div>
                  <span class="auth-card-kicker">PAYPULSE WORKSPACE</span>
                  <h2>${isOnboarding ? "Create your workspace" : "Welcome back"}</h2>
                  <p>${isOnboarding ? "Set up a sample company profile to explore the workspace." : "Choose a company workspace to continue."}</p>
                </div>
                <span class="auth-card-mark">${brandMarkSvg(38)}</span>
              </div>

              <nav class="auth-mode-switch" aria-label="Account action">
                <a href="#/login" class="${!isOnboarding ? "is-active" : ""}" ${!isOnboarding ? 'aria-current="page"' : ""}>Sign in</a>
                <a href="#/onboarding" class="${isOnboarding ? "is-active" : ""}" ${isOnboarding ? 'aria-current="page"' : ""}>Create workspace</a>
              </nav>

              ${
                !isOnboarding
                  ? `
                <button type="button" class="auth-demo-continue" data-open-company="indus-microfinance">
                  <span class="auth-demo-mark" aria-hidden="true">${iconSvg("building", 16)}</span>
                  <span>Continue to sample workspace</span>
                  ${iconSvg("arrowRight", 15)}
                </button>
                <p class="auth-demo-disclaimer">Interactive prototype · this does not sign in with Google or send credentials.</p>
                <form id="loginMockForm">
                  <div class="form-field">
                    <label for="loginEmail">Work Email</label>
                    <input id="loginEmail" class="form-control" type="email" placeholder="you@company.com" autocomplete="email" required />
                  </div>
                  <div class="form-field">
                    <label for="loginCompany">Target Company Workspace</label>
                    <select id="loginCompany" class="form-control">
                      ${Object.values(DATA.companies)
                        .map((c) => `<option value="${c.slug}">${esc(c.name)} (${esc(c.currency)})</option>`)
                        .join("")}
                    </select>
                  </div>
                  <button type="submit" class="btn-pill btn-pill-primary auth-submit">
                    <span>Continue to company workspace</span>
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
                  <button type="submit" class="btn-pill btn-pill-primary auth-submit">
                    <span>Create sample company workspace</span>
                    <span class="btn-icon-nest">${iconSvg("arrowUpRight", 15)}</span>
                  </button>
                </form>`
              }
            </div>
          </section>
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
    const pendingReminders = cmp.reminders.filter((r) => r.status === "queued" && !state.dispatchedIds[r.id]);

    const navItems = [
      { key: "overview", hash: "#/app/overview", label: "Overview", icon: "layers", badge: "" },
      { key: "borrowers", hash: "#/app/borrowers", label: "Borrowers & Loans", icon: "wallet", badge: String(cmp.loans.length), tone: "neutral" },
      { key: "due-queue", hash: "#/app/due-queue", label: "Due & Return Queue", icon: "clock", badge: overdueCount ? String(overdueCount) : "", tone: "danger" },
      { key: "reminders", hash: "#/app/reminders", label: "Reminders & Delivery", icon: "send", badge: pendingApprovals ? String(pendingApprovals) : "", tone: "warning" },
      { key: "agent", hash: "#/app/agent", label: "Company AI Agent", icon: "sparkles", badge: "" },
      { key: "settings", hash: "#/app/settings", label: "Company Settings", icon: "gear", badge: "" }
    ];

    let bodyHtml = "";

    if (viewKey === "overview") {
      bodyHtml = `
        <div class="dash-page-intro">
          <div>
            <span class="dash-page-kicker">Portfolio overview · sample data</span>
            <h2>Recovery at a glance</h2>
            <p>Review expected returns, overdue exposure, and the next actions for ${esc(cmp.name)}.</p>
          </div>
          <a href="#/app/due-queue" class="btn-secondary-link">Open return queue ${iconSvg("arrowRight", 15)}</a>
        </div>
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
          <div class="kpi-block" style="${overdueExposure > 0 ? "border-color:var(--color-danger-border);background:var(--color-danger-soft);" : ""}">
            <div style="font-size:12px;color:${overdueExposure > 0 ? "var(--color-danger-ink)" : "var(--color-ink-muted)"};font-weight:600;">Overdue Return Exposure</div>
            <div class="font-mono" style="font-size:24px;font-weight:700;color:${overdueExposure > 0 ? "var(--color-danger)" : "var(--color-ink)"};margin-top:8px;">${formatMoney(overdueExposure, cmp.currency)}</div>
            <div style="font-size:12px;color:${overdueExposure > 0 ? "var(--color-danger-ink)" : "var(--color-ink-secondary)"};margin-top:6px;">${overdueCount ? `${overdueCount} ${overdueCount === 1 ? "loan" : "loans"} requiring follow-up` : "No overdue exposure — all returns on track"}</div>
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
                <span class="status-pill ${pendingApprovals > 0 ? "status-warning" : "status-neutral"}">${pendingApprovals} waiting</span>
              </div>
              ${
                pendingReminders.length
                  ? pendingReminders
                      .slice(0, 2)
                      .map(
                        (r) => `
                        <div style="padding:13px;border-radius:12px;background:var(--color-canvas);border:1px solid var(--color-border);margin-bottom:10px;">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <strong style="font-size:13.5px;">${esc(r.borrowerName)}</strong>
                            <span class="font-mono" style="font-size:12.5px;font-weight:700;">${formatMoney(r.amount, cmp.currency)}</span>
                          </div>
                          <div style="font-size:12px;color:var(--color-ink-muted);margin:4px 0 10px;">${esc(r.loanRef)} · ${esc(r.statusLabel)}</div>
                          <button type="button" class="btn-secondary-link" style="min-height:34px;padding:5px 12px;font-size:12px;" data-open-dispatch="${r.id}">
                            Review & Send
                          </button>
                        </div>`
                      )
                      .join("")
                  : `<p style="font-size:13.5px;color:var(--color-ink-muted);margin:0;">No reminders awaiting approval. Stage one from the Due & Return Queue.</p>`
              }
            </div>

            <div class="dash-panel" style="background:var(--color-obsidian-panel);color:var(--color-on-dark);border-color:rgba(255,255,255,0.12);">
              <span class="eyebrow-pill eyebrow-pill-dark">Connected Infrastructure</span>
              <div style="margin-top:12px;font-size:13.5px;color:var(--color-on-dark-muted);display:flex;flex-direction:column;gap:8px;">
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
              <button type="button" class="btn-secondary-link" style="${state.borrowerSubTab === "loans" ? "background:var(--color-primary-soft);border-color:rgba(5,150,105,0.35);color:var(--color-primary-ink);font-weight:700;" : ""}" data-borrower-subtab="loans">
                Loans & Return Ledger (${cmp.loans.length})
              </button>
              <button type="button" class="btn-secondary-link" style="${state.borrowerSubTab === "borrowers" ? "background:var(--color-primary-soft);border-color:rgba(5,150,105,0.35);color:var(--color-primary-ink);font-weight:700;" : ""}" data-borrower-subtab="borrowers">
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
        <div class="dash-two-col agent-workspace">
          <section class="dash-panel agent-chat-panel" aria-label="Company AI Agent conversation">
            <header class="agent-chat-header">
              <div class="agent-chat-title">
                <span class="agent-chat-mark">${iconSvg("sparkles", 19)}</span>
                <div>
                  <span class="agent-section-kicker">Company AI Agent</span>
                  <h2>Portfolio assistant</h2>
                  <p>Ask about returns, borrowers, and payment patterns.</p>
                </div>
              </div>
              <div class="agent-session-badges">
                <span class="status-pill status-emerald">
                  <span class="pulse-dot"></span>
                  Company scoped
                </span>
                <span class="agent-model-badge">${iconSvg("layers", 14)} ${esc(cmp.aiModel)}</span>
              </div>
            </header>

            <div class="agent-thread" role="log" aria-label="Recent agent conversation" aria-live="polite">
              <div class="agent-thread-meta">
                <span>Recent session</span>
                <span>${esc(cmp.name)} · Private workspace</span>
              </div>
              ${cmp.agentMessages
                .map((m) => {
                  const formattedText = esc(m.text)
                    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                    .replace(/`([^`]+)`/g, "<code>$1</code>");
                  return m.role === "user"
                    ? `<article class="agent-message agent-message-user">
                        <div class="agent-message-label">You</div>
                        <p class="agent-message-copy">${formattedText}</p>
                      </article>`
                    : `<article class="agent-message agent-message-assistant">
                        <div class="agent-response-heading">
                          <span class="agent-response-mark">${iconSvg("sparkles", 15)}</span>
                          <div>
                            <strong>PayPulse assistant</strong>
                            <span>Company-specific response</span>
                          </div>
                        </div>
                        <div class="agent-message-copy">${formattedText}</div>
                        <details class="agent-trace-details">
                          <summary>${iconSvg("shieldCheck", 14)} Review company scope &amp; checks</summary>
                          <p>${esc(m.trace)}</p>
                        </details>
                      </article>`;
                })
                .join("")}
            </div>

            <form id="agentPromptForm" class="agent-composer">
              <label for="agentPromptInput">Ask a question</label>
              <div class="agent-prompt-row">
                <input
                  id="agentPromptInput"
                  aria-label="Ask Company AI Agent"
                  class="form-control agent-prompt-input"
                  type="text"
                  placeholder="Ask about borrowers, returns, or payment patterns"
                  autocomplete="off"
                />
                <button type="submit" class="btn-pill btn-pill-primary agent-submit-btn">
                  ${iconSvg("arrowRight", 16)}
                  <span>Ask agent</span>
                </button>
              </div>
              <p>Company scope: ${esc(cmp.name)} · human approval required before any reminder is sent.</p>
            </form>
          </section>

          <aside class="dash-panel agent-context-panel" aria-label="Company AI Agent safeguards">
            <div class="agent-context-heading">
              <span class="agent-context-mark">${iconSvg("shieldCheck", 19)}</span>
              <div>
                <span class="agent-section-kicker">Governance</span>
                <h2>Company safeguards</h2>
              </div>
            </div>
            <p class="agent-context-intro">
              This assistant works inside one company workspace and cannot access another organization's borrowers or loans.
            </p>

            <div class="agent-tenant-scope">
              <span class="agent-tenant-icon">${iconSvg("building", 17)}</span>
              <div>
                <span>Active company</span>
                <strong>${esc(cmp.name)}</strong>
                <small>Tenant ID <code>${esc(cmp.id)}</code></small>
              </div>
            </div>

            <ul class="agent-safeguard-list">
              <li>
                <span class="agent-safeguard-icon agent-safeguard-secure">${iconSvg("shieldCheck", 17)}</span>
                <div>
                  <strong>Company isolation</strong>
                  <span>Queries stay within this tenant's records.</span>
                </div>
                <span class="agent-safeguard-status">Enforced</span>
              </li>
              <li>
                <span class="agent-safeguard-icon agent-safeguard-review">${iconSvg("users", 17)}</span>
                <div>
                  <strong>Human approval</strong>
                  <span>The agent cannot approve or send reminders.</span>
                </div>
                <span class="agent-safeguard-status">Required</span>
              </li>
              <li>
                <span class="agent-safeguard-icon agent-safeguard-model">${iconSvg("layers", 17)}</span>
                <div>
                  <strong>Configured model</strong>
                  <span>${esc(cmp.aiModel)}</span>
                </div>
                <span class="agent-safeguard-status">Active</span>
              </li>
            </ul>

            <div class="agent-policy-note">
              ${iconSvg("check", 16)}
              <span>Every action remains visible in the company audit trail.</span>
            </div>
          </aside>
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
            <div class="dash-brand-row">
              <a href="#/" class="brand-lockup">
                <span class="brand-mark">${iconSvg("sparkles", 17)}</span>
                <span>PayPulse</span>
              </a>
              <a href="#/" class="status-pill status-neutral" style="font-size:11px;">Public Site</a>
            </div>

            <div class="dash-company-card">
              <label for="companySwitcher" class="dash-company-label">Company workspace</label>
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
                <a href="${item.hash}" class="dash-nav-btn ${viewKey === item.key ? "active" : ""}" ${viewKey === item.key ? 'aria-current="page"' : ""} data-close-dash>
                  <span style="display:flex;align-items:center;gap:10px;">
                    ${iconSvg(item.icon, 17)}
                    <span>${esc(item.label)}</span>
                  </span>
                  ${item.badge ? `<span class="dash-nav-badge dash-nav-badge-${item.tone || "neutral"}">${esc(item.badge)}</span>` : ""}
                </a>`
                )
                .join("")}
            </nav>
          </div>

          <div class="dash-sidebar-account">
            <div class="dash-account-avatar" aria-hidden="true">${esc(cmp.adminName.split(" ").map((part) => part[0]).slice(0, 2).join(""))}</div>
            <div class="dash-account-copy">
              <strong>${esc(cmp.adminName)}</strong>
              <span>${esc(cmp.adminRole)} · Sample account</span>
            </div>
            <a href="#/onboarding" class="dash-add-company" aria-label="Create another company workspace" title="Create another company workspace">${iconSvg("plus", 16)}</a>
          </div>
        </aside>

        <div class="dash-main">
          <header class="dash-topbar">
            <div style="display:flex;align-items:center;gap:12px;">
              <button type="button" id="openDashDrawer" class="mobile-dash-drawer-btn" aria-label="Open company menu" aria-controls="dashSidebar" aria-expanded="${state.dashSidebarOpen ? "true" : "false"}">
                ${iconSvg("menu", 19)}
              </button>
              <div class="dash-topbar-copy">
                <span class="dash-topbar-label">COMPANY WORKSPACE · DEMO</span>
                <h1>${esc(cmp.name)}</h1>
                <div class="dash-topbar-sub">${esc(cmp.sector)} · ${esc(cmp.whatsappProvider)} · ${esc(cmp.aiModel)}</div>
              </div>
            </div>

            <div class="dash-topbar-status">
              <span class="status-pill status-info">Sample data</span>
              <span class="dash-provider-status ${cmp.whatsappConnected ? "is-configured" : "is-unconfigured"}">
                <span aria-hidden="true"></span>${cmp.whatsappConnected ? "Provider configured in demo" : "Provider not connected"}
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
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
                <span class="status-pill status-emerald" style="font-size:11px;">reviewer_confirmed = true</span>
                <span class="status-pill status-neutral" style="font-size:11px;">dry_run = true</span>
                <span class="status-pill status-neutral" style="font-size:11px;">allow_retry_failed = true</span>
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
    const els = Array.from(document.querySelectorAll("[data-reveal], [data-reveal-stagger]"));

    document.querySelectorAll("[data-reveal-stagger]").forEach((parent) => {
      Array.from(parent.children).forEach((child, index) => {
        child.style.setProperty("--stagger-index", String(Math.min(index, 8)));
      });
    });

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

  function setupDirectionalHover() {
    const selector = ".btn-pill, .btn-secondary-link, [data-bento-filter]";
    document.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.directionalBound === "1") return;
      el.dataset.directionalBound = "1";

      el.addEventListener("pointerenter", (event) => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const sides = [
          { origin: "left center", distance: x },
          { origin: "right center", distance: 1 - x },
          { origin: "center top", distance: y },
          { origin: "center bottom", distance: 1 - y }
        ];
        const nearest = sides.reduce((best, side) => (side.distance < best.distance ? side : best), sides[0]);
        el.style.setProperty("--hover-origin", nearest.origin);
      });
    });
  }

  function setupSpotlight() {
    const selector = ".bento-asymmetric > .bezel-outer, .bento-asymmetric > .bezel-dark-outer, .flint-plan-card";
    document.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.spotlightBound === "1") return;
      el.dataset.spotlightBound = "1";

      el.addEventListener("pointermove", (event) => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.round(((event.clientX - rect.left) / rect.width) * 100);
        const y = Math.round(((event.clientY - rect.top) / rect.height) * 100);
        el.style.setProperty("--spot-x", `${x}%`);
        el.style.setProperty("--spot-y", `${y}%`);
      });

      el.addEventListener("pointerleave", () => {
        el.style.setProperty("--spot-x", "50%");
        el.style.setProperty("--spot-y", "50%");
      });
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

    if (state.pendingScrollTarget) {
      const target = document.getElementById(state.pendingScrollTarget);
      if (target) {
        requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      state.pendingScrollTarget = "";
    }
  }

  function bindEvents() {
    const syncPreviewButton = document.querySelector("[data-run-sync-preview]");
    if (syncPreviewButton) {
      syncPreviewButton.addEventListener("click", () => {
        state.integrationSyncPreviewRuns += 1;
        const time = new Intl.DateTimeFormat(undefined, {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit"
        }).format(new Date());
        const status = document.querySelector("[data-sync-preview-status]");
        const detail = document.querySelector("[data-sync-preview-detail]");
        if (status) status.textContent = `Preview completed · ${time}`;
        if (detail) {
          detail.textContent = `${state.integrationSyncPreviewRuns} demo run${state.integrationSyncPreviewRuns === 1 ? "" : "s"} · 5 sample rows checked · 1 return update prepared`;
        }
        syncPreviewButton.innerHTML = `<span>${iconSvg("refresh", 15)} Run preview again</span>`;
      });
    }

    document.querySelectorAll("[data-delivery-step]").forEach((button) => {
      button.addEventListener("click", () => {
        state.deliveryDemoStep = Number(button.dataset.deliveryStep);
        document.querySelectorAll("[data-delivery-step]").forEach((step) => {
          const index = Number(step.dataset.deliveryStep);
          step.classList.toggle("is-complete", index <= state.deliveryDemoStep);
          step.classList.toggle("is-current", index === state.deliveryDemoStep);
          step.setAttribute("aria-pressed", String(index === state.deliveryDemoStep));
        });
        const response = document.querySelector("[data-delivery-response]");
        if (response) {
          response.innerHTML = `<strong>${esc(button.dataset.deliveryLabel)}</strong> · ${esc(button.dataset.deliveryDetail)} <span>Simulated preview</span>`;
        }
      });
    });

    const marqueeToggle = document.querySelector("[data-marquee-toggle]");
    if (marqueeToggle) {
      marqueeToggle.addEventListener("click", () => {
        const marquee = document.querySelector(".osmo-marquee");
        if (!marquee) return;
        state.integrationsPaused = !state.integrationsPaused;
        marquee.classList.toggle("is-paused", state.integrationsPaused);
        marqueeToggle.setAttribute("aria-pressed", String(state.integrationsPaused));
        const action = state.integrationsPaused ? "Play" : "Pause";
        marqueeToggle.setAttribute("aria-label", `${action} integrations animation`);
        marqueeToggle.setAttribute("title", `${action} integrations animation`);
        marqueeToggle.innerHTML = iconSvg(state.integrationsPaused ? "play" : "pause", 16);
      });
    }

    const hamburger = document.getElementById("hamburgerToggle");
    if (hamburger) {
      hamburger.addEventListener("click", () => {
        setPublicMenuOpen(!state.mobileMenuOpen);
      });
    }

    const closeMenu = document.getElementById("closeMenuToggle");
    if (closeMenu) {
      closeMenu.addEventListener("click", () => setPublicMenuOpen(false));
    }

    const menuOverlay = document.getElementById("mobileOverlayMenu");
    if (menuOverlay) {
      menuOverlay.addEventListener("click", (event) => {
        if (event.target === menuOverlay) setPublicMenuOpen(false);
      });
    }

    document.querySelectorAll("[data-close-mobile]").forEach((el) => {
      el.addEventListener("click", () => {
        setPublicMenuOpen(false);
      });
    });

    document.querySelectorAll("[data-scroll-target]").forEach((el) => {
      el.addEventListener("click", (event) => {
        event.preventDefault();
        const targetId = el.dataset.scrollTarget;
        setPublicMenuOpen(false);
        state.pendingScrollTarget = targetId;

        if (window.location.hash && window.location.hash !== "#/") {
          window.location.hash = "#/";
        } else {
          const target = document.getElementById(targetId);
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
          state.pendingScrollTarget = "";
        }
      });
    });

    document.querySelectorAll("[data-faq-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.faqIdx);
        state.faqOpen = state.faqOpen === idx ? -1 : idx;
        render();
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
      backdrop.addEventListener("click", closeDashDrawer);
    }

    document.querySelectorAll("[data-close-dash]").forEach((el) => {
      el.addEventListener("click", closeDashDrawer);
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

    document.querySelectorAll(".modal-overlay.open").forEach((overlay) => {
      overlay.addEventListener("click", (event) => {
        if (event.target !== overlay) return;
        state.modalType = null;
        state.modalReminderId = null;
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
          text: `${cmp.name} has ${overdue.length} overdue loan returns across ${cmp.loans.length} active facilities. Reminder drafts require human sign-off in Reminders before WhatsApp dispatch.`
        });
        render();
      });
    }

    setupDirectionalHover();
    setupSpotlight();
  }

  let pageTransitionTimer = null;
  function playPageTransition() {
    const curtain = document.getElementById("pageTransitionCurtain");
    if (!curtain) return;
    curtain.classList.remove("is-active");
    void curtain.offsetWidth;
    curtain.classList.add("is-active");
    if (pageTransitionTimer) window.clearTimeout(pageTransitionTimer);
    pageTransitionTimer = window.setTimeout(() => curtain.classList.remove("is-active"), 720);
  }

  window.addEventListener("hashchange", () => {
    setPublicMenuOpen(false, false);
    playPageTransition();
    window.scrollTo({ top: 0, behavior: "instant" });
    render();
  });

  document.addEventListener("keydown", (event) => {
    if (state.mobileMenuOpen && event.key === "Tab") {
      const overlay = document.getElementById("mobileOverlayMenu");
      const focusable = overlay
        ? Array.from(overlay.querySelectorAll('a[href], button:not([disabled])'))
        : [];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (event.key !== "Escape") return;
    if (state.mobileMenuOpen) {
      setPublicMenuOpen(false);
      return;
    }
    if (state.modalType) {
      state.modalType = null;
      state.modalReminderId = null;
      render();
      return;
    }
    if (state.dashSidebarOpen) {
      closeDashDrawer();
    }
  });

  window.addEventListener("DOMContentLoaded", render);
})();
