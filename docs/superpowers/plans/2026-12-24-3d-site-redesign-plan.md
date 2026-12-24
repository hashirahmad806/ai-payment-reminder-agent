# PayPulse 3D redesign plan

**Goal:** a website that explains PayPulse by showing it, with real 3D and scroll animation, new colours and a new heading font, without slowing the page or the daily work.

**The idea:** one scene tells the whole product story. A loan book of cards floats in 3D. As the visitor scrolls, one late payment lifts out, becomes a message, stops at a gate, and passes only after a person approves it. Movement always shows what the product does.

## What we found (2026-12-24)

- Lenis, GSAP and Motion are installed, but no page uses them. All movement today is CSS fades.
- The first screen shows a flat circle diagram, not the product.
- The home page is 10,059px tall at 1440px wide, about 11 screens. Two sections repeat the same six steps.
- The main links are hidden behind a "Menu" button on desktop.
- Visitors see code such as `reviewer_confirmed === true`.
- A handwriting font is loaded for one sentence.

## Design decisions

| Part | Now | New |
|---|---|---|
| Dark areas | Slate navy | Deep pine green, from the same family as the logo |
| Main colour | Emerald | Emerald stays: logo, main buttons, "approved" |
| Second colour | None | Marigold, only for "waiting for a person" |
| Headings | Plus Jakarta Sans | Bricolage Grotesque |
| Text and numbers | IBM Plex Sans, JetBrains Mono | No change |
| Handwriting font | Kalam | Removed |

## Tools

| Need | Tool | Licence |
|---|---|---|
| 3D scene | three.js, used directly: 148 kB compressed against 257 kB with React Three Fiber | MIT |
| Scroll-linked movement | Our own small timeline, plus CSS scroll animation | none needed |
| Smooth scrolling | Lenis | MIT |

Aceternity UI (lens, 3D cards, scroll tilt) is a reference for ideas only. Its licence does not allow republishing its source files, and this repository is public, so we write our own components. Watermelon UI could not be opened or checked, so nothing is taken from it. GSAP and Motion are removed: neither was needed.

## Rules for every animation

1. The words, links and buttons work without it. The 3D scene is decoration with a text equivalent.
2. Reduced-motion users get a still picture and normal scrolling.
3. The 3D code is a separate file, loaded after the page is readable.
4. It draws only while it is on screen, at no more than 1.75x pixel density.
5. If a device cannot show 3D, a still version of the same picture appears.
6. No layout properties are animated. Nothing loops beside text without a pause.

## Stages

Each stage is its own branch and pull request, tested before the next begins.

### Stage 1: Home page and theme
Built and tested on the branch `feature/site-3d-redesign`. Not merged yet.

- [x] New colours and heading font, with contrast tests
- [x] 3D loan book in the first screen
- [x] Scroll story: find, draft, approve, deliver
- [x] Smooth scrolling on public pages
- [x] Lens that magnifies a sample reminder, plus cards that tilt in 3D
- [x] Links visible in the desktop menu
- [x] Merge repeated sections; page at least 25% shorter, not counting the scroll story
- [x] Plain words instead of code
- [x] Works without 3D and with reduced motion

### Stage 2: Other public pages and sign-in
- [x] Platform, Solutions and Integrations in the new style
- [x] Sign-in and sign-up
- [x] Picture and title for links shared on WhatsApp

### Stage 3: Workspace, full stack
- [ ] Live updates: replies, receipts and counts appear without a refresh
- [ ] Overdue-by-age chart, days late, sorting and filters
- [ ] Edit a borrower or a loan
- [ ] Borrower page with one timeline
- [ ] Short movements that show a change of state; no 3D where people work

### Stage 4: Reliability
- [ ] Browser tests of the main journey on desktop and phone sizes
- [ ] Speed, accessibility and picture checks on each pull request
- [ ] Remove unused old pages and styles

## Done when (stage 1)

- All tests, types and build pass.
- The first load without the 3D file grows by less than 60 kB compressed.
- No sideways page scrolling from 375px to 1440px.
- Text contrast is at least 4.5:1.
- The page is complete with 3D off, and with reduced motion on.
