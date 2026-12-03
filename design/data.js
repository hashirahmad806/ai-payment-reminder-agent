/* PayPulse Interactive Prototype Seed Data
 * Realistic multi-company loan portfolios, Google ecosystem & WhatsApp workflows.
 */

window.PAYPULSE_DATA = {
  simScenarios: {
    overdue_scan: {
      id: "overdue_scan",
      tabLabel: "Overdue Loan Scan",
      companyBadge: "Indus Microfinance Co.",
      modelTag: "Gemini 2.5 Pro + SQL Tools",
      userPrompt:
        "Find all overdue loan installments over PKR 40,000 for Indus Microfinance and prepare return reminders.",
      steps: [
        {
          tool: "scope_company_tenant",
          latency: "42 ms",
          detail: "Locked workspace to tenant_id=cmp_indus (PKR) — 0 cross-company rows exposed."
        },
        {
          tool: "classify_loan_returns",
          latency: "118 ms",
          detail: "Matched 2 overdue loans: LN-IMF-2041 (Tariq Mehmood, PKR 68,500, 6 days late) & LN-IMF-2088 (Sadia Qureshi, PKR 44,200, 3 days late)."
        },
        {
          tool: "draft_return_reminder",
          latency: "310 ms",
          detail: "Generated respectful return schedule notice referencing exact principal + return balance and Green-API verified sender."
        }
      ],
      draftTarget: "Tariq Mehmood (+92 314 842 1903) — Loan LN-IMF-2041",
      draftMessage:
        "Assalam-o-Alaikum Tariq sb, this is a courteous return reminder from Indus Microfinance Co. Your Loan LN-IMF-2041 installment of PKR 68,500 (including markup return) was due on Nov 28, 2026. Please reply with your transfer slip or let our officer know if you need a revised schedule.",
      gateNote: "Held in approval queue until human officer clicks Approve & Dispatch.",
      sentReceipt: {
        provider: "Green-API Direct Instance (+923000194400)",
        messageId: "3EB09A4C72F10E88A12C",
        status: "Delivered to handset (webhook confirmed 1.9s)"
      }
    },
    bilingual_draft: {
      id: "bilingual_draft",
      tabLabel: "Due Today Reminder",
      companyBadge: "Zafar Trade Credit",
      modelTag: "Groq openai/gpt-oss-120b",
      userPrompt:
        "Draft polite WhatsApp notices for wholesale buyers whose working-capital returns are due today.",
      steps: [
        {
          tool: "fetch_due_today_loans",
          latency: "55 ms",
          detail: "Found 1 loan return due today: LN-ZTC-914 (Al-Hamra Distributors, PKR 142,800 due Dec 4, 2026)."
        },
        {
          tool: "check_whatsapp_status",
          latency: "94 ms",
          detail: "Meta WhatsApp Cloud API preflight OK — approved template 'loan_return_notice_v2' active."
        },
        {
          tool: "stage_for_approval",
          latency: "145 ms",
          detail: "Saved draft #38 in company queue. Verified zero duplicate dispatches sent today."
        }
      ],
      draftTarget: "Kamran Aziz — Al-Hamra Distributors (+92 321 784 9102)",
      draftMessage:
        "Dear Kamran Aziz, friendly reminder from Zafar Trade Credit: your working-capital return of PKR 142,800 under Loan Ref LN-ZTC-914 is scheduled for today, Dec 4, 2026. Settlement updates sync directly to your account ledger.",
      gateNote: "Reviewer confirmation required (reviewer_confirmed=true).",
      sentReceipt: {
        provider: "Meta WhatsApp Cloud API",
        messageId: "wamid.HBgMOTIzMjE3ODQ5MTAyFQIAERgSM0I",
        status: "Sent -> Webhook Verified"
      }
    },
    google_sync: {
      id: "google_sync",
      tabLabel: "Google Sheets Sync",
      companyBadge: "Safa Installment Mart",
      modelTag: "Google Sheets + Gemini Flash",
      userPrompt:
        "Sync latest repayments from our Google Sheet 'Q4_Installment_Book' and flag any unsettled returns due within 3 days.",
      steps: [
        {
          tool: "google_sheets_pull",
          latency: "264 ms",
          detail: "Synced 14 rows from 'Q4_Installment_Book': marked Nadia Farooq ($485.00) SETTLED; queued 2 upcoming returns."
        },
        {
          tool: "fallback_channel_check",
          latency: "71 ms",
          detail: "Borrower M. Usman (+1 312 847 1928) opted for WhatsApp + Gmail formal PDF notice."
        },
        {
          tool: "prepare_approval_batch",
          latency: "198 ms",
          detail: "Staged 2 upcoming reminder drafts with return schedules & remaining balance breakdown."
        }
      ],
      draftTarget: "M. Usman (+1 312 847 1928) — Loan LN-SIM-512",
      draftMessage:
        "Hello M. Usman, your Installment 4 of 6 ($640.00 return payment for Loan LN-SIM-512) with Safa Installment Mart is due on Dec 7, 2026. Remaining principal after this installment: $1,280.00. Need help? Reply directly here.",
      gateNote: "Awaiting operator review before WhatsApp + Gmail dispatch.",
      sentReceipt: {
        provider: "Green-API + Gmail Backup Notice",
        messageId: "3EB044E918BC20A19F03",
        status: "WhatsApp Sent + Gmail Notice Logged"
      }
    }
  },

  pipelineStages: [
    {
      num: "01",
      title: "Portfolio & Google Sheets Ingestion",
      shortTag: "Ingest",
      summary: "Connect each lending company's borrowers, loan principals, markup/return figures, and installment dates via manual forms, Excel (.xlsx), or two-way Google Sheets sync.",
      payloadTitle: "Tenant Loan Schema Snapshot",
      codeLines: [
        "company_slug: 'indus-microfinance'",
        "borrower:     'Tariq Mehmood (+92 314 842 1903)'",
        "loan_ref:     'LN-IMF-2041'",
        "principal:    PKR 180,000  | return_total: PKR 205,500",
        "installment:  '#3 of 3'    | due_date: '2026-11-28'",
        "sync_source:  'Google Sheet: Indus_Q4_Loans'"
      ],
      rule: "Every record belongs exclusively to its company_id — zero cross-tenant leakage."
    },
    {
      num: "02",
      title: "Automated Due & Return Scoring",
      shortTag: "Classify",
      summary: "Continuously classifies every company's active loans into Overdue, Due Today, or Upcoming Returns across a configurable 1-30 day lookahead window.",
      payloadTitle: "Return Window Evaluation",
      codeLines: [
        "OVERDUE (>0d):   2 loans | PKR 112,700 at risk",
        "DUE TODAY (0d):  1 loan  | PKR 38,400 expected",
        "UPCOMING (1-7d): 3 loans | PKR 149,200 scheduled",
        "SETTLED:         19 loans archived automatically"
      ],
      rule: "Deterministic date math on database rows ensures the AI never miscalculates overdue days."
    },
    {
      num: "03",
      title: "Context-Aware AI Drafting",
      shortTag: "Draft",
      summary: "Using Google Gemini, Groq, or OpenAI, the agent reads the exact loan return balance, company tone guidelines, and past reminder history to compose respectful messages.",
      payloadTitle: "Grounded Prompt Constraints",
      codeLines: [
        "model_provider: 'google-gemini-2.5-pro'",
        "tone_profile:   'Courteous Microfinance Officer'",
        "verified_fields: [borrower_name, loan_ref, return_due]",
        "guardrail:      'Zero fabricated numbers or promises'"
      ],
      rule: "Outputs stay strictly grounded in verified loan and customer fields from PostgreSQL."
    },
    {
      num: "04",
      title: "Hard Human-in-the-Loop Approval Gate",
      shortTag: "Approve",
      summary: "PayPulse never messages a borrower autonomously without sign-off. Operators inspect the exact text, recipient, and loan balance in the modal before unlocking send.",
      payloadTitle: "Enforced Safety Invariant",
      codeLines: [
        "gate_policy:    'MANDATORY_OPERATOR_REVIEW'",
        "state_before:   'pending_approval'",
        "state_unlocked: 'approved (reviewer_confirmed = true)'",
        "audit_actor:    'Ayesha Siddiqui (Loan Ops Lead)'"
      ],
      rule: "Dispatch endpoints reject any reminder lacking an explicit operator confirmation token."
    },
    {
      num: "05",
      title: "Multi-Provider WhatsApp & Gmail Dispatch",
      shortTag: "Dispatch",
      summary: "Each company routes approved reminders through its own connected Green-API WhatsApp instance, Meta Cloud API business templates, or Gmail formal notice fallback.",
      payloadTitle: "Per-Company Channel Routing",
      codeLines: [
        "primary_channel: 'Green-API Instance 710700012345'",
        "fallback:        'Gmail Return Notice (PDF/HTML)'",
        "idempotency_key: 'rem_34_ln_imf_2041_cycle_dec'",
        "dispatch_mode:   'Dry-Run Preview | Live Send'"
      ],
      rule: "Each company configures and monitors its own WhatsApp sender credentials cleanly."
    },
    {
      num: "06",
      title: "Live Receipt Sync & Payment Reconciliation",
      shortTag: "Verify",
      summary: "Webhook callbacks plus on-demand Sync Delivery separate unconfirmed queues from real Sent, Delivered, and Read states — marking settled loans back to your ledger.",
      payloadTitle: "Honest Delivery State Machine",
      codeLines: [
        "webhook_route:  '/webhooks/green-api'",
        "idMessage:      '3EB09A4C72F10E88A12C'",
        "state_flow:     'queued -> sent -> delivered -> read'",
        "ledger_effect:  'Loan status updated + Google Sheet synced'"
      ],
      rule: "Ambiguous provider states surface honestly as Queued (Unconfirmed) — never faked as Sent."
    }
  ],

  rolesShowcase: {
    officer: {
      label: "Loan Officer",
      headline: "Clear your daily return queue in four minutes, not two hours.",
      bullets: [
        "Filter borrowers by Overdue, Due Today, or Upcoming 7-day return windows.",
        "Review pre-drafted WhatsApp notices personalized with each borrower's installment number and balance.",
        "Record partial payments or full settlements in one click and trigger an instant confirmation receipt."
      ],
      metricLabel: "Average daily queue review",
      metricValue: "4m 15s"
    },
    admin: {
      label: "Company Admin",
      headline: "Full control over team access, messaging credentials, and audit compliance.",
      bullets: [
        "Connect your company's own Green-API instance, Meta Cloud API number, and Google Sheets ledger in Settings.",
        "Enforce role permissions so junior officers draft reminders while senior managers hold dispatch approval.",
        "Audit every single outgoing WhatsApp message ID, delivery webhook timestamp, and operator sign-off."
      ],
      metricLabel: "Unauthorized sends permitted",
      metricValue: "0"
    },
    risk: {
      label: "Credit & Recovery Lead",
      headline: "Ask natural questions across your company's entire loan portfolio.",
      bullets: [
        "Query the Company AI Agent in plain English for aging buckets, top overdue borrowers, and expected weekly returns.",
        "Watch real-time reasoning steps verify SQL loan balances before proposing any escalation sequence.",
        "Export recovery trends or let two-way Google Sheets sync keep executive dashboards current."
      ],
      metricLabel: "Recovery uplift after structured cadences",
      metricValue: "+31.6%"
    }
  },

  solutionsIndustries: {
    microfinance: {
      title: "Microfinance & Community Lenders",
      tagline: "High-trust weekly and monthly installment reminders across large borrower cohorts.",
      kpis: [
        { label: "Active Borrowers Tracked", val: "1,420" },
        { label: "Preferred Channel", val: "Green-API WhatsApp" },
        { label: "Primary Cadence", val: "T-3d, Due Day, T+2d" }
      ],
      workflow: [
        "Field officers log disbursements in Google Sheets or Excel; PayPulse syncs new borrowers overnight.",
        "Courteous Urdu/English mixed drafts mention exact installment # (e.g. Installment 4 of 12) and return amount.",
        "Branch lead batch-approves Due Today notices in one morning check before 9:30 AM."
      ]
    },
    sme: {
      title: "SME Working Capital & Finance Houses",
      tagline: "Structured principal + markup schedules with ironclad audit logs.",
      kpis: [
        { label: "Avg. Facility Size", val: "PKR 240,000" },
        { label: "Preferred Channel", val: "Meta Cloud + Gmail" },
        { label: "Approval Rule", val: "Dual-Signoff Required" }
      ],
      workflow: [
        "Tracks bespoke return tranches per SME client alongside principal balance and markup split.",
        "Sends structured WhatsApp template alerts paired with formal Gmail account statements.",
        "AI Copilot summarizes overdue concentration risk per sector in real time."
      ]
    },
    installment: {
      title: "Installment Retail & BNPL Merchants",
      tagline: "Automated payment reminders for electronics, solar, and consumer finance.",
      kpis: [
        { label: "Monthly Return Notices", val: "3,850" },
        { label: "Delivery Verification", val: "Live Webhook + Sync" },
        { label: "Default Reduction", val: "-27.4%" }
      ],
      workflow: [
        "Links contract IDs directly to buyer phone numbers with zero manual copy-paste.",
        "Triggers friendly pre-due reminders 3 days ahead so customers fund accounts on time.",
        "Separates failed WhatsApp numbers immediately so agents follow up by phone or Gmail."
      ]
    },
    trade: {
      title: "B2B Trade Credit & Distributors",
      tagline: "Net-15 and Net-30 dealer credit lines kept current without straining relationships.",
      kpis: [
        { label: "Credit Cycles", val: "Net-15 / Net-30" },
        { label: "Sync Integration", val: "Google Sheets Bi-Dir" },
        { label: "Human Review", val: "100% Gated" }
      ],
      workflow: [
        "Dealers receive itemized invoice and credit-return totals rather than generic balance alerts.",
        "Sales directors review and customize tone before sending overdue follow-ups to key accounts.",
        "Every settled receipt updates the company ledger and marks the reminder cycle complete."
      ]
    }
  },

  cadenceSteps: [
    {
      offset: "T-5 Days",
      title: "Gentle Return Heads-Up",
      status: "Upcoming Window",
      badgeClass: "status-info",
      sampleText:
        "Hello Tariq sb, quick heads-up from Indus Microfinance: Installment #3 of PKR 68,500 on Loan LN-IMF-2041 is upcoming in 5 days (Nov 28). No action needed today."
    },
    {
      offset: "Due Today",
      title: "Scheduled Settlement Notice",
      status: "Due Today",
      badgeClass: "status-warning",
      sampleText:
        "Assalam-o-Alaikum Tariq sb, your Loan LN-IMF-2041 return of PKR 68,500 is due today. Kindly share your deposit confirmation when sent so we update your ledger."
    },
    {
      offset: "T+3 Overdue",
      title: "Firm Courteous Follow-Up",
      status: "Overdue (Low Friction)",
      badgeClass: "status-danger",
      sampleText:
        "Dear Tariq sb, our records show PKR 68,500 on Loan LN-IMF-2041 is 3 days past due. Please confirm payment today or reply here if you need our officer to arrange an updated plan."
    },
    {
      offset: "T+10 Escalation",
      title: "Formal Branch Notice + Gmail",
      status: "Escalated + Multi-Channel",
      badgeClass: "status-danger",
      sampleText:
        "Formal Notice — Indus Microfinance Co.: Loan LN-IMF-2041 (PKR 68,500) is 10 days overdue. A formal statement has also been dispatched to your email on file. Please contact Branch Operations today."
    }
  ],

  companies: {
    "indus-microfinance": {
      id: "cmp_indus",
      slug: "indus-microfinance",
      name: "Indus Microfinance Co.",
      sector: "Microfinance & Community Lending",
      currency: "PKR",
      adminName: "Ayesha Siddiqui",
      adminRole: "Loan Ops Lead",
      whatsappProvider: "Green-API Direct",
      whatsappSender: "+92 300 019 4400 (Instance #710700012345)",
      whatsappConnected: true,
      aiModel: "Gemini 2.5 Pro",
      googleSheet: "Indus_Q4_Borrowers_2026 (Synced 12m ago)",
      googleOAuth: true,
      gmailFallback: true,
      borrowers: [
        {
          id: "BR-101",
          name: "Tariq Mehmood",
          phone: "+92 314 842 1903",
          email: "tariq.mehmood@lahoremail.pk",
          risk: "High Attention",
          loansCount: 1
        },
        {
          id: "BR-102",
          name: "Sadia Qureshi",
          phone: "+92 301 519 4482",
          email: "sadia.q@multancrafts.pk",
          risk: "Elevated",
          loansCount: 1
        },
        {
          id: "BR-103",
          name: "Bilal Ahmed Raza",
          phone: "+92 333 904 1176",
          email: "bilal.raza@agritech.pk",
          risk: "Standard",
          loansCount: 1
        },
        {
          id: "BR-104",
          name: "Hina Javed",
          phone: "+92 322 618 3390",
          email: "hina.javed@textileshop.pk",
          risk: "Low Risk",
          loansCount: 1
        },
        {
          id: "BR-105",
          name: "Farhan Siddiq",
          phone: "+92 345 772 8814",
          email: "farhan.s@karachiparts.pk",
          risk: "Low Risk",
          loansCount: 1
        }
      ],
      loans: [
        {
          loanRef: "LN-IMF-2041",
          borrowerId: "BR-101",
          borrowerName: "Tariq Mehmood",
          phone: "+92 314 842 1903",
          principal: 180000,
          returnAmount: 25500,
          totalPayable: 205500,
          paidSoFar: 137000,
          nextDueAmount: 68500,
          installment: "3 / 3",
          disbursedDate: "2026-09-01",
          dueDate: "2026-11-28",
          dueBucket: "overdue",
          daysDelta: -6
        },
        {
          loanRef: "LN-IMF-2088",
          borrowerId: "BR-102",
          borrowerName: "Sadia Qureshi",
          phone: "+92 301 519 4482",
          principal: 120000,
          returnAmount: 12600,
          totalPayable: 132600,
          paidSoFar: 88400,
          nextDueAmount: 44200,
          installment: "3 / 3",
          disbursedDate: "2026-09-05",
          dueDate: "2026-12-01",
          dueBucket: "overdue",
          daysDelta: -3
        },
        {
          loanRef: "LN-IMF-2104",
          borrowerId: "BR-103",
          borrowerName: "Bilal Ahmed Raza",
          phone: "+92 333 904 1176",
          principal: 95000,
          returnAmount: 10200,
          totalPayable: 105200,
          paidSoFar: 66800,
          nextDueAmount: 38400,
          installment: "2 / 3",
          disbursedDate: "2026-10-04",
          dueDate: "2026-12-04",
          dueBucket: "due_today",
          daysDelta: 0
        },
        {
          loanRef: "LN-IMF-2119",
          borrowerId: "BR-104",
          borrowerName: "Hina Javed",
          phone: "+92 322 618 3390",
          principal: 140000,
          returnAmount: 14000,
          totalPayable: 154000,
          paidSoFar: 77000,
          nextDueAmount: 38500,
          installment: "3 / 4",
          disbursedDate: "2026-09-18",
          dueDate: "2026-12-08",
          dueBucket: "upcoming",
          daysDelta: 4
        },
        {
          loanRef: "LN-IMF-1974",
          borrowerId: "BR-105",
          borrowerName: "Farhan Siddiq",
          phone: "+92 345 772 8814",
          principal: 85000,
          returnAmount: 8500,
          totalPayable: 93500,
          paidSoFar: 93500,
          nextDueAmount: 0,
          installment: "Settled",
          disbursedDate: "2026-07-15",
          dueDate: "2026-11-20",
          dueBucket: "settled",
          daysDelta: 0
        }
      ],
      reminders: [
        {
          id: "REM-408",
          borrowerName: "Tariq Mehmood",
          loanRef: "LN-IMF-2041",
          amount: 68500,
          type: "Overdue Escalation",
          status: "queued",
          statusLabel: "Pending Human Approval",
          deliveryState: "Awaiting Approval",
          messageId: "—",
          timestamp: "Dec 04, 03:35",
          message:
            "Assalam-o-Alaikum Tariq sb, friendly return reminder from Indus Microfinance Co.: PKR 68,500 for Loan LN-IMF-2041 (Installment 3/3) was due Nov 28. Kindly share payment proof or contact branch support."
        },
        {
          id: "REM-407",
          borrowerName: "Bilal Ahmed Raza",
          loanRef: "LN-IMF-2104",
          amount: 38400,
          type: "Due Today",
          status: "approved",
          statusLabel: "Approved — Ready to Send",
          deliveryState: "Approved by Ayesha",
          messageId: "—",
          timestamp: "Dec 04, 02:50",
          message:
            "Assalam-o-Alaikum Bilal sb, your return installment of PKR 38,400 under Loan LN-IMF-2104 is due today (Dec 4, 2026). Reply with receipt once transferred."
        },
        {
          id: "REM-404",
          borrowerName: "Sadia Qureshi",
          loanRef: "LN-IMF-2088",
          amount: 44200,
          type: "Overdue Reminder",
          status: "sent",
          statusLabel: "Sent -> Delivered",
          deliveryState: "Delivered (Webhook Confirmed)",
          messageId: "3EB02B6D3C871602A5871C",
          timestamp: "Dec 03, 16:12",
          message:
            "Dear Sadia sahiba, gentle reminder from Indus Microfinance Co. regarding PKR 44,200 return on Loan LN-IMF-2088 due Dec 1. Please let us know when settled."
        }
      ],
      agentMessages: [
        {
          role: "user",
          text: "Show overdue loan returns for Indus Microfinance and prioritize today's dispatch."
        },
        {
          role: "agent",
          trace: "Scoped to Indus Microfinance Co. -> Checked 5 active loans -> Evaluated return dates against Dec 4, 2026",
          text: "Indus Microfinance Co. currently has **2 overdue returns totaling PKR 112,700** (`LN-IMF-2041` Tariq Mehmood, 6 days overdue; `LN-IMF-2088` Sadia Qureshi, 3 days overdue) plus **1 return due today** (`LN-IMF-2104` Bilal Ahmed Raza, PKR 38,400). Draft `REM-408` for Tariq Mehmood is waiting in your Approval Queue; `REM-407` is approved and ready to dispatch via Green-API."
        }
      ]
    },

    "zafar-trade": {
      id: "cmp_zafar",
      slug: "zafar-trade",
      name: "Zafar Trade Credit",
      sector: "SME Working Capital & Wholesale Credit",
      currency: "PKR",
      adminName: "Salman Zafar",
      adminRole: "Finance Director",
      whatsappProvider: "Meta Cloud API",
      whatsappSender: "Verified Business WABA (+92 300 841 9900)",
      whatsappConnected: true,
      aiModel: "Groq (openai/gpt-oss-120b)",
      googleSheet: "Zafar_Dealer_Facilities (Auto-sync Daily)",
      googleOAuth: true,
      gmailFallback: true,
      borrowers: [
        {
          id: "BR-201",
          name: "Kamran Aziz (Al-Hamra Dist.)",
          phone: "+92 321 784 9102",
          email: "accounts@alhamradist.pk",
          risk: "Watchlist",
          loansCount: 1
        },
        {
          id: "BR-202",
          name: "Rehan Mansoor (Crescent Pipes)",
          phone: "+92 300 492 7711",
          email: "rehan@crescentpipes.pk",
          risk: "Standard",
          loansCount: 1
        },
        {
          id: "BR-203",
          name: "Noor Hardware Traders",
          phone: "+92 315 882 3409",
          email: "billing@noorhardware.pk",
          risk: "Low Risk",
          loansCount: 1
        }
      ],
      loans: [
        {
          loanRef: "LN-ZTC-914",
          borrowerId: "BR-201",
          borrowerName: "Kamran Aziz (Al-Hamra Dist.)",
          phone: "+92 321 784 9102",
          principal: 420000,
          returnAmount: 29400,
          totalPayable: 449400,
          paidSoFar: 306600,
          nextDueAmount: 142800,
          installment: "Tranche 3 / 3",
          disbursedDate: "2026-10-04",
          dueDate: "2026-12-04",
          dueBucket: "due_today",
          daysDelta: 0
        },
        {
          loanRef: "LN-ZTC-889",
          borrowerId: "BR-202",
          borrowerName: "Rehan Mansoor (Crescent Pipes)",
          phone: "+92 300 492 7711",
          principal: 290000,
          returnAmount: 18500,
          totalPayable: 308500,
          paidSoFar: 215000,
          nextDueAmount: 93500,
          installment: "Tranche 2 / 2",
          disbursedDate: "2026-09-20",
          dueDate: "2026-11-29",
          dueBucket: "overdue",
          daysDelta: -5
        },
        {
          loanRef: "LN-ZTC-932",
          borrowerId: "BR-203",
          borrowerName: "Noor Hardware Traders",
          phone: "+92 315 882 3409",
          principal: 210000,
          returnAmount: 12600,
          totalPayable: 222600,
          paidSoFar: 111300,
          nextDueAmount: 111300,
          installment: "Tranche 2 / 2",
          disbursedDate: "2026-11-10",
          dueDate: "2026-12-11",
          dueBucket: "upcoming",
          daysDelta: 7
        }
      ],
      reminders: [
        {
          id: "REM-902",
          borrowerName: "Rehan Mansoor (Crescent Pipes)",
          loanRef: "LN-ZTC-889",
          amount: 93500,
          type: "Overdue Follow-Up",
          status: "queued",
          statusLabel: "Pending Human Approval",
          deliveryState: "Awaiting Approval",
          messageId: "—",
          timestamp: "Dec 04, 01:40",
          message:
            "Dear Rehan Mansoor, formal credit return notice from Zafar Trade Credit: Tranche 2 of PKR 93,500 on Facility LN-ZTC-889 was due Nov 29. Kindly confirm remittance schedule."
        },
        {
          id: "REM-901",
          borrowerName: "Kamran Aziz (Al-Hamra Dist.)",
          loanRef: "LN-ZTC-914",
          amount: 142800,
          type: "Due Today (Template)",
          status: "sent",
          statusLabel: "Sent via Meta Cloud",
          deliveryState: "Delivered + Read",
          messageId: "wamid.HBgMOTIzMjE3ODQ5MTAyFQIA",
          timestamp: "Dec 04, 09:05",
          message:
            "Template loan_return_notice_v2 -> Kamran Aziz, facility LN-ZTC-914 tranche of PKR 142,800 is due today, Dec 4, 2026."
        }
      ],
      agentMessages: [
        {
          role: "user",
          text: "Summarize Zafar Trade Credit cash expected over the next 7 days."
        },
        {
          role: "agent",
          trace: "Scoped to Zafar Trade Credit -> Evaluated 3 commercial credit facilities",
          text: "Zafar Trade Credit expects **PKR 347,600** across overdue + 7-day schedules: **PKR 93,500** overdue (`Crescent Pipes`), **PKR 142,800** due today (`Al-Hamra Dist.`, already Read on WhatsApp), and **PKR 111,300** upcoming on Dec 11 (`Noor Hardware Traders`)."
        }
      ]
    },

    "safa-installments": {
      id: "cmp_safa",
      slug: "safa-installments",
      name: "Safa Installment Mart",
      sector: "BNPL & Solar Installment Credit",
      currency: "USD",
      adminName: "Nadia Qazi",
      adminRole: "Operations Manager",
      whatsappProvider: "Green-API + Gmail",
      whatsappSender: "+1 (312) 555-0194 (Green-API)",
      whatsappConnected: true,
      aiModel: "Gemini 2.5 Flash",
      googleSheet: "Q4_Installment_Book (Webhook Triggered)",
      googleOAuth: true,
      gmailFallback: true,
      borrowers: [
        {
          id: "BR-301",
          name: "M. Usman",
          phone: "+1 312 847 1928",
          email: "usman.chicago@gmail.com",
          risk: "Standard",
          loansCount: 1
        },
        {
          id: "BR-302",
          name: "Nadia Farooq",
          phone: "+1 646 912 4801",
          email: "nadia.farooq@studio.co",
          risk: "Settled",
          loansCount: 1
        }
      ],
      loans: [
        {
          loanRef: "LN-SIM-512",
          borrowerId: "BR-301",
          borrowerName: "M. Usman",
          phone: "+1 312 847 1928",
          principal: 3600,
          returnAmount: 240,
          totalPayable: 3840,
          paidSoFar: 1920,
          nextDueAmount: 640,
          installment: "4 / 6",
          disbursedDate: "2026-08-07",
          dueDate: "2026-12-07",
          dueBucket: "upcoming",
          daysDelta: 3
        },
        {
          loanRef: "LN-SIM-498",
          borrowerId: "BR-302",
          borrowerName: "Nadia Farooq",
          phone: "+1 646 912 4801",
          principal: 1800,
          returnAmount: 140,
          totalPayable: 1940,
          paidSoFar: 1940,
          nextDueAmount: 0,
          installment: "Settled",
          disbursedDate: "2026-07-01",
          dueDate: "2026-11-30",
          dueBucket: "settled",
          daysDelta: 0
        }
      ],
      reminders: [
        {
          id: "REM-611",
          borrowerName: "M. Usman",
          loanRef: "LN-SIM-512",
          amount: 640,
          type: "Upcoming (T-3 Days)",
          status: "queued",
          statusLabel: "Pending Human Approval",
          deliveryState: "Awaiting Approval",
          messageId: "—",
          timestamp: "Dec 04, 02:15",
          message:
            "Hello M. Usman, your Installment 4 of 6 ($640.00 return for Loan LN-SIM-512) with Safa Installment Mart is due on Dec 7, 2026."
        }
      ],
      agentMessages: [
        {
          role: "user",
          text: "Which USD installment contracts are due this week for Safa Installment Mart?"
        },
        {
          role: "agent",
          trace: "Scoped to Safa Installment Mart (USD) -> Pulled Q4_Installment_Book via Google Sheets",
          text: "Safa Installment Mart has **1 active installment due within 7 days**: `M. Usman` (`LN-SIM-512`, **$640.00** due Dec 7, 2026). `Nadia Farooq` was automatically marked **Settled** from your latest Google Sheet sync."
        }
      ]
    }
  }
};
