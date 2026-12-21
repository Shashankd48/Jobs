[🏠 Master README](../README.md) | [📚 Notes Index](README.md) | [Next: 02 TypeScript & Node.js →](02-typescript-and-nodejs.md)

# 01 — Frontend Engineering Deep Dive (Easy → Hard)

> **Day 1 (Morning) • ~3 hrs • Progressive Ladder:** `🟢 Easy (Warm-Up & Basics)` → `🟡 Medium (Everyday Engineering)` → `🔴 Hard (Senior / Edge Cases)`  
> **CV Tie-In:** `HTML5`, `CSS3`, `JavaScript (ES6+)`, `React.js (v19)`, `Next.js (v16)`, `React Native`, `Redux Toolkit`, `Zustand`, `TanStack Query`, `Tailwind CSS` — *Matchcare (Spreekkamer), MockHero, Edviro, Easework*

> [!TIP]
> **How to Read This Note:** Start at `🟢 Easy` even if you already know it—interviewers frequently fail senior candidates on simple warm-up definitions before asking `🔴 Hard` internals!

---

## Table of Contents
1. [HTML5, Forms, Script Loading & Accessibility](#1-html5-forms-script-loading--accessibility)
2. [CSS3 Basics, Layout Engine & Tailwind CSS](#2-css3-basics-layout-engine--tailwind-css)
3. [Browser Internals: Storage, HTTP Caching, CORS & Rendering](#3-browser-internals-storage-http-caching-cors--rendering)
4. [JavaScript (Basics → ES6+ → Runtime Internals)](#4-javascript-basics--es6--runtime-internals)
5. [React 19 (Props/State → Hooks → Fiber & Performance)](#5-react-19-propsstate--hooks--fiber--performance)
6. [Next.js 16 (Routing → Rendering Modes → RSC & CWV)](#6-nextjs-16-routing--rendering-modes--rsc--cwv)
7. [State Management, Forms & API Integration](#7-state-management-forms--api-integration)
8. [React Native Basics → New Architecture (`MockHero`)](#8-react-native-basics--new-architecture-mockhero)
9. [Frontend ↔ Backend API Contract & CV Defense](#9-frontend--backend-api-contract--cv-defense)
10. [Interactive Flashcards & Puzzles (Easy → Medium → Hard)](#10-interactive-flashcards--puzzles-easy--medium--hard)

---

## 1. HTML5, Forms, Script Loading & Accessibility

### 🟢 Easy — Core HTML5 Foundations
- **What is HTML?** Markup language defining page **structure** (CSS = styling, JS = behavior).
- **Block vs Inline Elements:**
  - *Block* (`<div>`, `<p>`, `<h1>`, `<section>`): starts on a new line, takes full available width.
  - *Inline* (`<span>`, `<a>`, `<strong>`, `<img>`): flows inside text, ignores vertical `width`/`height` (use `inline-block` if you need both!).
- **Semantic HTML5 Tags:** Use `<header>`, `<nav>`, `<main>`, `<article>`, `<section>`, `<aside>`, `<footer>`, `<button>` instead of `<div>` everywhere—helps **SEO**, **screen readers**, and **code readability**.
- **Essential `<head>` Tags:**
  - `<meta charset="UTF-8" />` (character encoding)
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` (mobile responsiveness!)
  - `<title>` + `<meta name="description" ... />` (SEO)
- **Forms Basics:** Always connect `<label htmlFor="email">` to `<input id="email" type="email" name="email" required />`, and set `type="submit"` vs `type="button"` explicitly (default inside `<form>` is `submit`, which accidentally reloads the page!).

### 🟡 Medium — Accessibility (a11y) & DOM Lifecycle Events
- **ARIA Rule #1:** Prefer native HTML first (`<button>` gives keyboard `Enter`/`Space` + focus ring automatically; `<div onClick>` does NOT!). Add `aria-label` to icon-only buttons, `alt=""` to decorative images, descriptive `alt` to content images, and `aria-live="polite"` to live toast/error alerts.
- **`DOMContentLoaded` vs `load`:**
  - `DOMContentLoaded`: Fires as soon as HTML is parsed & deferred scripts run (does **not** wait for images/stylesheets).
  - `load`: Fires after **everything** (images, CSS, fonts, iframes) finishes loading.
  - `visibilitychange` + `navigator.sendBeacon()`: Safely send analytics/draft flush when user closes a tab.
- **`data-*` Attributes:** Store custom metadata cleanly (`<li data-user-id="42">`), read in JS via `el.dataset.userId`.

### 🔴 Hard — `<script>` vs `async` vs `defer` (Parser Blocking Internals)

```mermaid
flowchart LR
    subgraph Normal["Normal <script>"]
        N1["HTML Parse"] --> N2["PAUSE + Fetch JS"] --> N3["PAUSE + Execute JS"] --> N4["Resume HTML"]
    end
    subgraph Async["<script async>"]
        A1["HTML Parse + Parallel Fetch"] --> A2["PAUSE + Execute ASAP"] --> A3["Resume HTML"]
    end
    subgraph Defer["<script defer> (Best for apps)"]
        D1["HTML Parse + Parallel Fetch"] --> D2["HTML Done"] --> D3["Execute In Order\n(before DOMContentLoaded)"]
    end
```

| Attribute | Downloads Parallel? | Blocks HTML Parsing? | Order Guaranteed? | Best For |
| :--- | :---: | :---: | :---: | :--- |
| **None** | No | **Yes** | Yes | Tiny critical inline bootstrap |
| **`async`** | Yes | Yes (while executing) | **No** | Independent analytics/widgets |
| **`defer`** | Yes | **No** | **Yes** (document order) | App bundles (`type="module"` defaults to `defer`!) |

- **Resource Hints:** `<link rel="preload">` (fetch critical font/LCP image immediately), `<link rel="preconnect">` (early DNS+TCP+TLS to API/CDN domain), `<link rel="prefetch">` (next likely page while idle).

---

## 2. CSS3 Basics, Layout Engine & Tailwind CSS

### 🟢 Easy — Box Model, Selectors & Common Units
- **The 4 Layers of the CSS Box Model (inside → out):** `Content → Padding → Border → Margin`.
- **`box-sizing`:** Default `content-box` adds padding/border *outside* `width` (so `width: 200px; padding: 20px` becomes `240px`!). Always set **`box-sizing: border-box;`** globally so declared `width` = total rendered box width.
- **Common Units:**
  - `px`: Fixed absolute pixels.
  - `%`: Relative to parent element.
  - `rem`: Relative to root `<html>` font size (usually `16px` — **best for typography & accessibility zoom!**).
  - `em`: Relative to *parent* element font size (compounds in nested lists!).
  - `vw` / `vh` / `dvh`: Viewport percentage (`dvh` fixes mobile URL-bar jump!).
- **Quick Centering Patterns:**
  - Flexbox: `display: flex; justify-content: center; align-items: center;`
  - Grid: `display: grid; place-items: center;`
- **Media Queries (Mobile-First):** Write base styles for mobile, then override upward with `@media (min-width: 768px)` (`md:` in Tailwind!).

### 🟡 Medium — Specificity, Flexbox vs Grid, Positioning & Tailwind CSS
- **Specificity Formula `(inline, #id, .class/:pseudo/[attr], element)`:**
  - Inline style `(1,0,0,0)` > ID `(0,1,0,0)` > Class/Attribute/Pseudo-class `(0,0,1,0)` > Element/Pseudo-element `(0,0,0,1)`.
  - Avoid `!important` — use `@layer` (Tailwind v4 uses CSS cascade layers!).
- **Flexbox vs CSS Grid:**

| Feature | Flexbox (`display: flex`) | CSS Grid (`display: grid`) |
| :--- | :--- | :--- |
| Dimensions | **1D** (row *or* column) | **2D** (rows *and* columns together) |
| Sizing | Content-driven (`flex: 1`, `gap`) | Track-driven (`repeat(auto-fit, minmax(260px, 1fr))`) |
| Best For | Navbars, button groups, aligned rows | Dashboards, KPI cards, page shells, galleries |

- **CSS `position` Values:**
  - `static`: Normal document flow (ignores `top`/`left`/`z-index`).
  - `relative`: Keeps its original space; offsets visually; anchors `absolute` children!
  - `absolute`: Removed from flow; positioned against nearest **non-static** ancestor.
  - `fixed`: Anchored to viewport (modals, sticky navbars).
  - `sticky`: Acts `relative` until scroll threshold, then sticks like `fixed` (**breaks if any ancestor has `overflow: hidden`!**).
- **Tailwind CSS (`Matchcare`, `Edviro`, `MockHero`):**
  - Utility-first atomic CSS compiled at **build time** (scans files, keeps only used classes → tiny ~10 KB CSS bundle, zero runtime JS cost!).
  - **Dynamic class bug:** ❌ ``className={`bg-${color}-500`}`` gets purged in prod! ✅ Always map full strings: `{ error: 'bg-red-500', ok: 'bg-green-500' }`.

### 🔴 Hard — Stacking Context (`z-index` Bug) & Visibility Nuances
- **Why `z-index: 9999` can still render BEHIND `z-index: 10`:** `z-index` only compares siblings inside the **same Stacking Context**. New stacking contexts are silently created by: `opacity < 1`, `transform != none`, `filter != none`, `position: fixed/sticky`, `position: relative/absolute` + `z-index != auto`, `isolation: isolate`.
- **`display: none` vs `visibility: hidden` vs `opacity: 0`:**
  - `display: none`: Removed from Render Tree (zero space, triggers reflow, skipped by screen readers).
  - `visibility: hidden`: Reserves space, invisible, not clickable, skipped by screen readers.
  - `opacity: 0`: Reserves space, GPU-composited, **still clickable** unless `pointer-events: none`!

---

## 3. Browser Internals: Storage, HTTP Caching, CORS & Rendering

### 🟢 Easy — What Happens When You Load a Page & Browser Storage Basics
1. Browser requests HTML → parses **DOM** (elements) + fetches CSS → parses **CSSOM** (styles).
2. Combines both into **Render Tree** (skips `display: none`).
3. **Layout (Reflow)** computes exact pixel positions → **Paint** draws colors/text → **Composite** stacks layers onto screen.

| Storage | Max Size | Sent Automatically to Server? | Readable by JS? | Typical Use |
| :--- | :---: | :---: | :---: | :--- |
| **Cookie (`HttpOnly; Secure; SameSite`)** | ~4 KB | **Yes** | **No** (`HttpOnly`) | Auth refresh tokens / session IDs |
| **`localStorage`** | ~5–10 MB | No | **Yes (XSS risk!)** | Theme, UI prefs, non-sensitive cache |
| **`sessionStorage`** | ~5 MB | No | **Yes (XSS risk!)** | Per-tab form draft |
| **IndexedDB** | 100s MB | No | Yes | Large offline-first datasets |

> [!WARNING]
> **Never store sensitive JWTs in `localStorage`!** One XSS snippet (`localStorage.getItem('token')`) steals the token immediately.

### 🟡 Medium — Cookie Security Flags, HTTP Caching & Same-Origin Policy
- **Cookie Flags:**
  - `HttpOnly`: Hides cookie from `document.cookie` JS (blocks XSS theft).
  - `Secure`: Sent over HTTPS only.
  - `SameSite=Strict`: Never sent cross-site (strongest CSRF protection, breaks OAuth redirect!).
  - `SameSite=Lax`: Sent on top-level safe `GET` navigations (good default with OAuth!).
  - `SameSite=None; Secure`: Needed only for cross-domain APIs (`app.foo.com` → `api.bar.io`) — pair with CSRF defense!
- **HTTP Caching Headers:**
  - `Cache-Control: public, max-age=31536000, immutable` → content-hashed JS/CSS bundles (`app.9a2f.js`).
  - `Cache-Control: no-store` → sensitive data (auth tokens, medical dossiers, wallet balances).
  - `Cache-Control: no-cache` → *stores* response, **must revalidate** with server before reusing!
  - **`ETag` / `If-None-Match`:** Server sends `ETag: "v42"`. Next time browser sends `If-None-Match: "v42"`; if unchanged, server responds **`304 Not Modified`** with empty body!
- **What is an Origin?** Exact match of **`(scheme, hostname, port)`**. Changing *any* one (even `http` vs `https` or `localhost:3000` vs `localhost:4551` or subdomain `api.app.com` vs `app.com`) is **Cross-Origin**!

### 🔴 Hard — CORS Preflight, Layout Thrashing & Browser Event Loop
- **CORS Preflight (`OPTIONS`):** Triggered automatically by browsers on `PUT/PATCH/DELETE`, custom headers (`Authorization`, `Idempotency-Key`), or `Content-Type: application/json`.
  ```http
  Access-Control-Allow-Origin: https://app.matchcare.nl   # NEVER "*" with credentials!
  Access-Control-Allow-Credentials: true
  Access-Control-Allow-Methods: GET,POST,PUT,PATCH,DELETE,OPTIONS
  Access-Control-Allow-Headers: Content-Type,Authorization,Idempotency-Key
  Access-Control-Max-Age: 86400                           # Cache preflight for 24h!
  Vary: Origin                                            # Required behind CDNs when echoing Origin
  ```
- **Reflow vs Repaint vs GPU Composite & Layout Thrashing:**
  - Reflow (`width`, `top`, `font-size`) = CPU-expensive; Repaint (`color`, `background`) = medium; Composite (`transform`, `opacity`) = GPU 60fps!
  - **Layout Thrashing:** Alternating style writes + geometry reads (`offsetHeight`, `getBoundingClientRect`) in a loop forces synchronous layout flush *every iteration*. Batch reads first, then writes!
- **Browser Event Loop:** (No `process.nextTick()` / `setImmediate()` in browsers!)

```mermaid
flowchart LR
    Macro["1. Pick 1 Macrotask\n(click, setTimeout, fetch cb)"] --> Micro["2. Drain ALL Microtasks\n(Promise.then, queueMicrotask,\nMutationObserver)"]
    Micro --> RAF["3. Render (~16.6ms @60Hz)\nrequestAnimationFrame → Style → Layout → Paint"]
    RAF --> Macro
```

---

## 4. JavaScript (Basics → ES6+ → Runtime Internals)

### 🟢 Easy — Variables, Data Types, Equality & Array Methods
- **7 Primitive Types** (stored/copied by value, immutable): `string`, `number`, `boolean`, `undefined`, `null`, `symbol`, `bigint`.
- **Reference Types** (copied by reference): `Object`, `Array`, `Function`, `Date`, `Map`, `Set`.
- **`typeof null === 'object'`** (famous JS quirk!). Use `Array.isArray(x)` to check arrays.
- **`var` vs `let` vs `const`:**
  - `var`: function-scoped, re-declarable, hoisted as `undefined` (avoid!).
  - `let`: block-scoped, reassignable, hoisted into TDZ.
  - `const`: block-scoped, **binding** cannot be reassigned (*properties inside a `const` object/array CAN still mutate!*).
- **`==` vs `===`:** `==` performs implicit type coercion (`0 == '0'` → `true`, `null == undefined` → `true`). Always use **`===`** (strict: value + type). Note: `NaN === NaN` is `false` (`Object.is(NaN, NaN)` is `true`).
- **Truthy vs Falsy:** Only **7 falsy values** (plus `-0`, `0n`): `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`. Everything else (`[]`, `{}`, `"0"`, `"false"`) is **truthy**!
- **Essential ES6+ Syntax:**
  - Destructuring: `const { name, role = 'user' } = user;`
  - Spread / Rest: `const copy = { ...user, role: 'admin' };` / `function sum(...nums) {}`
  - Optional Chaining (`?.`) & Nullish Coalescing (`??`): `user?.profile?.city ?? 'Lucknow'` (`??` falls back only on `null`/`undefined`, unlike `||` which treats `0` and `""` as falsy!).
- **High-Frequency Array Methods:**
  - `map`: transforms every item → **new array, same length**.
  - `filter`: keeps matching items → **new array, ≤ length**.
  - `reduce`: folds array into a single value (sum, frequency map, groupBy).
  - `find` / `some` / `every`: short-circuits as soon as result is known!
  - `forEach`: returns `undefined` (cannot `break` or `await` sequentially — use `for...of` for async loops!).

### 🟡 Medium — Promises, `async/await`, Copying & Collections
- **Promise States:** `pending` → `fulfilled` or `rejected` (settled **once**, immutable).
- **Promise Combinators:**
  - `Promise.all([...])`: fails fast on first rejection.
  - `Promise.allSettled([...])`: waits for all, returns `{ status, value | reason }`.
  - `Promise.race([...])`: first to settle (fulfilled *or* rejected — great for timeouts!).
  - `Promise.any([...])`: first to *fulfill* (rejects with `AggregateError` if all fail).
- **Shallow vs Deep Copy:**
  - `{ ...obj }` / `[...arr]` / `Object.assign` = **shallow** (nested objects share reference!).
  - `JSON.parse(JSON.stringify(x))` ❌ drops `undefined`, functions, `Date` → string, `Map`/`Set`, crashes on circular refs.
  - **`structuredClone(x)`** ✅ native deep clone supporting `Date`, `Map`, `Set`, `RegExp`, circular refs (still drops functions/DOM nodes).
- **`Map` vs `{}` & `Set`:** `Map` allows any key type, preserves order, has `.size`, zero `__proto__` pollution. `Set` stores unique values in O(1) lookup (`[...new Set(arr)]` deduplicates arrays!).
- **Event Delegation:** Instead of 1,000 listeners on 1,000 `<li>` rows, attach **1 listener on `<ul>`** and check `e.target.closest('li[data-id]')`. Remember: `e.target` = clicked element; `e.currentTarget` = element owning the listener.

### 🔴 Hard — Execution Context, Closures, `this`, Prototypes & `WeakMap`
- **Execution Context & TDZ:** Every call pushes a context with **Lexical Environment** (`let`/`const` + outer ref → **Scope Chain**), **Variable Environment** (`var`/function decls), and **`this`**. `let`/`const` hoist into **TDZ** (`ReferenceError` before declaration line).
- **Closures:** A function retaining lexical access to outer-scope variables after the outer function finishes.
  - *Memory Leak Trap:* Long-lived listeners/timers closing over huge outer variables prevent GC from freeing them!
- **4 Rules of `this` Binding (Precedence Order):**
  1. `new` binding (`new Fn()`)
  2. Explicit (`call`, `apply`, `bind`)
  3. Implicit (`obj.fn()` — lost when detached: `const f = obj.fn; f()`!)
  4. Default (`undefined` in strict/ESM)
  - **Arrow functions (`=>`)** have **NO own `this`, NO `arguments`, cannot be `new`-ed** — capture `this` lexically!
- **Prototypal Inheritance:** `Object.getPrototypeOf(obj)` climbs until `Object.prototype → null`; ES6 `class` is clean sugar over prototypes.
- **`WeakMap` / `WeakSet`:** Object-only keys held **weakly** (auto-GC'd when object disappears — leak-free per-object caching!).

```ts
// Write From Memory — Production Debounce & Throttle
export function debounce<T extends (...args: any[]) => void>(fn: T, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wrapped = function (this: unknown, ...args: Parameters<T>) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn.apply(this, args); }, delayMs);
  };
  wrapped.cancel = () => { if (timer) clearTimeout(timer); timer = null; };
  return wrapped;
}

export function throttle<T extends (...args: any[]) => void>(fn: T, intervalMs: number) {
  let lastRun = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function (this: unknown, ...args: Parameters<T>) {
    const remaining = intervalMs - (Date.now() - lastRun);
    if (remaining <= 0) {
      if (timer) { clearTimeout(timer); timer = null; }
      lastRun = Date.now();
      fn.apply(this, args);
    } else if (!timer) {
      timer = setTimeout(() => { lastRun = Date.now(); timer = null; fn.apply(this, args); }, remaining);
    }
  };
}
```

---

## 5. React 19 (Props/State → Hooks → Fiber & Performance)

### 🟢 Easy — Components, JSX, Props vs State & Lists
- **Component:** Function returning JSX (compiled to `jsx()` JS calls — must return one root element or Fragment `<>...</>`).
- **Props vs State:**
  - **Props:** Read-only inputs passed **parent → child** (one-way data flow). Never mutate props!
  - **State:** Mutable data owned *inside* a component (`useState`). Updating state triggers a re-render.
- **Controlled vs Uncontrolled Inputs:**
  - *Controlled:* React `value={val}` + `onChange={(e) => setVal(e.target.value)}` (single source of truth in state).
  - *Uncontrolled:* DOM owns value; read via `useRef` on submit (faster for huge forms like React Hook Form!).
- **Conditional Rendering & Lists:** `{isAdmin && <Panel />}` (*watch `count && <X />` printing `0` — use `count > 0 && <X />`!*), `items.map(item => <Row key={item.id} item={item} />)`.
- **Lifting State Up:** Move shared state to the closest common ancestor of two sibling components that need it.

### 🟡 Medium — Core Hooks, Cleanups, Race Conditions & Error Boundaries
| Hook | Purpose | Common Pitfall |
| :--- | :--- | :--- |
| **`useState`** | Local state | Use functional updater `setCount(p => p + 1)` when depending on previous state; pass lazy fn `useState(() => heavyParse())` |
| **`useEffect`** | Side effects *after* paint | Missing cleanup leaks timers/listeners; omitting deps creates stale closures; **fetch race conditions** (fix with `AbortController`!). **StrictMode runs effect twice in dev to expose missing cleanups!** |
| **`useRef`** | Mutable `.current`, no re-render | Don't use for data that must visually trigger re-renders |
| **`useReducer`** | Complex state machine | Cleaner than 6 coupled `useState` calls; `dispatch` identity never changes |
| **`useContext`** | Avoid prop drilling | Updating any field re-renders **every consumer** — split fast vs slow contexts! |
| **`useMemo` / `useCallback`** | Cache value / fn identity | Don't spam everywhere (memory + dep-diff cost)! Use for heavy math or `React.memo` / `useEffect` stability |

```tsx
// Race-Condition-Safe Fetch with AbortController (Classic Medium/Hard Interview Question)
useEffect(() => {
  const controller = new AbortController();
  setLoading(true);
  fetch(`/api/v1/jobs?q=${encodeURIComponent(query)}`, { signal: controller.signal })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(setJobs)
    .catch((err) => { if (err.name !== 'AbortError') setError(err.message); })
    .finally(() => { if (!controller.signal.aborted) setLoading(false); });
  return () => controller.abort();
}, [query]);
```
- **Error Boundaries & Lazy Loading:** Catch render crashes via Error Boundary (does **not** catch event handlers or async promises!). Split heavy chunks using `React.lazy(() => import('./Chart'))` + `<Suspense fallback={<Skeleton />} />`.

### 🔴 Hard — Fiber Reconciliation, React 19 Features & Re-render Optimization

```mermaid
flowchart LR
    Trigger["State / Props / Context Change"] --> Render["1. Render Phase\n(Pure, interruptible Fiber diff)"]
    Render --> Commit["2. Commit Phase\n(Sync DOM mutations)"]
    Commit --> LayoutEff["3. useLayoutEffect\n(sync before paint)"]
    LayoutEff --> Paint["4. Browser Paint"]
    Paint --> Eff["5. useEffect\n(async after paint)"]
```

- **Render ≠ DOM Commit:** Calling a component function during Render doesn't mean the real DOM changed.
- **`key` Reset Trick & Index Bug:** Matching `type + key` preserves state; changing `key` destroys & remounts (`<EditForm key={userId} />`). Using array `index` as `key` shifts checkboxes/input state to the wrong row on delete/reorder!
- **`useLayoutEffect`:** Runs synchronously *before* browser paint (tooltip positioning to prevent visual flicker; heavy code blocks painting!).
- **React 19 Additions:**
  - `useTransition` / `startTransition`: Marks expensive list updates low-priority so typing stays responsive.
  - `useOptimistic`: Shows instant optimistic state during async Actions; auto-reverts on error.
  - `useActionState`: `[state, formAction, isPending]` for form submissions.
  - `use(promiseOrContext)`: Reads Promise (with Suspense) or Context — **allowed inside `if` blocks!**
  - **React Compiler:** Auto-memoizes components/hooks at build time.
- **Re-render Optimization Order (Best → Last Resort):** (1) Colocate state down → (2) Pass static trees as `children` → (3) Split Context → (4) `React.memo` + `useCallback`/`useMemo` (only when measured!).

---

## 6. Next.js 16 (Routing → Rendering Modes → RSC & CWV)

### 🟢 Easy — Why Next.js Over Plain React (Vite)?
Plain React SPA only ships an empty `<div id="root"></div>` + JS bundle (weaker SEO, manual routing/code-splitting). Next.js adds **file-based App Router**, **automatic code-splitting**, **image/font optimization (`next/image`, `next/font`)**, **SEO metadata**, and **server rendering / static export**.
- **Core Files:** `layout.tsx` (shared shell — **persists state across navigations!**), `page.tsx`, `loading.tsx` (auto Suspense), `error.tsx` (auto Error Boundary — needs `'use client'`), `not-found.tsx`.
- **Navigation:** Always use `<Link href="/jobs">` (client-side transition + prefetching) instead of `<a href="/jobs">` (full page reload!).
- **Route Groups `(group)/`:** e.g., `(public-routes)/(auth)/` and `(protected-routes)/` in **Matchcare** — organize layouts cleanly without changing the URL!

### 🟡 Medium — Rendering Modes Matrix (CSR vs SSG vs ISR vs SSR)

| Mode | HTML Built When? | TTFB | SEO | Server Load | Best For |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **CSR** (`output: "export"`) | Browser JS | Slower first load | Weak | **Near-zero** (Caddy/CDN) | Authenticated SaaS portals (`Matchcare / Spreekkamer`) |
| **SSG** | Build time | **Fastest** | Excellent | **Near-zero** (CDN) | Landing pages, docs, blogs (`Edviro` landing) |
| **ISR** | Build + periodic bg regen | Fast | Excellent | Low | Catalogs, public exam listings (`MockHero`) |
| **SSR** | Server *per request* | Medium | Excellent | Higher | Real-time personalized public pages |

### 🔴 Hard — React Server Components (RSC), Hydration Mismatch & Core Web Vitals
- **Server Components (default in App Router):** Run **only on the server** (0 KB JS sent to browser, safe DB/secret access, **cannot** use `useState`/`useEffect`/`onClick`).
- **Client Components (`'use client'`):** Hydrated in browser. **Trap:** Adding `'use client'` at the top of a parent pulls every direct import into the client bundle—push it down to small interactive leaves! (You can still pass a Server Component *inside* a Client Component via the **`children` prop**.)
- **Hydration Mismatch:** Happens when server-rendered HTML differs from first client render (`Date.now()`, `Math.random()`, `localStorage`, `window` accessed during initial render, or invalid HTML nesting like `<p><div></div></p>`).
- **Core Web Vitals (Must Know Numbers!):**
  - **LCP** (loading largest element): **≤ 2.5 s** → `next/image` priority, CDN, SSR/SSG.
  - **INP** (click/input responsiveness, *replaced FID*): **≤ 200 ms** → break long JS tasks, `useTransition`, virtualize long lists.
  - **CLS** (layout jumping): **≤ 0.1** → explicit `width`/`height` or `aspect-ratio` on images/media.

---

## 7. State Management, Forms & API Integration

### 🟢 Easy — Choosing the Right State Type
1. **Local UI State** (`isOpen`, `activeTab`) → `useState` / `useReducer`.
2. **Global Client State** (`theme`, `sidebar`, `featureFlags`, `account`) → **Zustand** or **Redux Toolkit**.
3. **Server / API Cache State** (`jobs`, `candidates`, `exams`) → **TanStack Query** or **RTK Query** (*don't manually duplicate API responses in Redux!*).
4. **URL State** (`?q=nestjs&page=2&tab=prep`) → **Query Params** (survives refresh & shareable!).

### 🟡 Medium — Redux Toolkit vs Zustand, TanStack Query & Forms
- **Redux Toolkit (`Matchcare`, `Easework`, `MockHero Admin`):** Structured `store → slice → Immer reducer → dispatch(action)` + DevTools time-travel — ideal for large teams & many slices.
- **Zustand (`Edviro`, `MockHero Student`):** Tiny hook-based store, no Provider wrapper. **Trap:** Always select narrow slices (`useStore(s => s.user)`), NOT `const { user } = useStore()`!
- **TanStack Query (`staleTime` vs `gcTime`):**
  - `staleTime`: how long data is *fresh* (won't refetch on focus/remount; default `0`).
  - `gcTime`: how long *inactive/unused* cache stays in RAM before GC (default `5 min`).
- **Forms:** **Formik + Yup (`Matchcare`)** = controlled inputs (re-renders more on huge forms). **React Hook Form + Zod** = uncontrolled refs (fast!) + `z.infer<>` single source of truth!

### 🔴 Hard — Single-Flight Axios JWT Refresh-Token Queue
When an access token expires and **5 requests fire together**, naive interceptors send **5 parallel `/auth/refresh` calls** — triggering backend **Refresh Token Reuse Detection** and kicking the user out!

```ts
let isRefreshing = false;
let waitQueue: Array<(token: string | null) => void> = [];
const flushQueue = (token: string | null) => { waitQueue.forEach((cb) => cb(token)); waitQueue = []; };

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status !== 401 || original._retry) return Promise.reject(err);
    original._retry = true;

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        waitQueue.push((token) => {
          if (!token) return reject(err);
          original.headers.Authorization = `Bearer ${token}`;
          resolve(api(original));
        });
      });
    }

    isRefreshing = true;
    try {
      const { data } = await refreshClient.post('/auth/refresh'); // sends HttpOnly cookie
      setAccessToken(data.accessToken); // memory only!
      flushQueue(data.accessToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(original);
    } catch (refreshErr) {
      flushQueue(null);
      redirectToLogin();
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  },
);
```

---

## 8. React Native Basics → New Architecture (`MockHero`)

- **🟢 Easy:** React Native compiles React JS logic to drive **real native iOS/Android views** (NOT WebView HTML). Uses `<View>`, `<Text>`, `<Pressable>` instead of `<div>`, `<p>`, `<button>`, and Flexbox defaults to **`flexDirection: 'column'`** (opposite of web's `'row'`!).
- **🟡 Medium:** Use **`FlatList` / `FlashList`** (viewport virtualization) instead of `ScrollView` for long lists. **Never store JWTs in `AsyncStorage`** (unencrypted!) — use **iOS Keychain / Android Keystore**.
- **🔴 Hard:** Old async JSON **Bridge** bottlenecked gestures/scrolls → **New Architecture** replaces it with **Hermes** (AOT bytecode) + **JSI** (sync C++ calls) + **Fabric** renderer + lazy **TurboModules**. Always handle minimum app-version gating & backward-compatible API fields because old mobile builds stay live for weeks!

---

## 9. Frontend ↔ Backend API Contract & CV Defense

### Quick Contract Checklist
- [ ] Refresh tokens in `HttpOnly; Secure; SameSite` cookies (web) / Keychain (mobile), access JWT in memory
- [ ] Exact CORS `Origin` allowlist + `Vary: Origin` + `Access-Control-Max-Age`
- [ ] `Idempotency-Key` on payment/order/submit endpoints + UI double-click lock
- [ ] Cursor pagination `{ data, meta: { nextCursor, hasMore } }` for feeds
- [ ] Stable machine error `code` (`VALIDATION_ERROR`, `TOKEN_EXPIRED`) + `Retry-After` on `429`

> **CV Project Defense Box (60s Pitch):**  
> *"My core depth is backend engineering in Node.js and NestJS, and I also collaborate/ship production frontends. On **Matchcare (Spreekkamer)**, we built a role-partitioned **Next.js 16 static export (`output: 'export'`)** served via Docker & Caddy with **Redux Toolkit** slices for dynamic tenant feature flags & menus, Formik/Yup forms, and Azure Application Insights. On **MockHero** and **Edviro**, we paired **React 19, TanStack Query, Zustand, Next.js landing pages, and React Native** with modular NestJS APIs. Understanding CORS, cookie flags, caching headers, and single-flight JWT refresh queues makes my backend APIs cleaner and safer."*

---

## 10. Interactive Flashcards & Puzzles (Easy → Medium → Hard)

### 🟢 Easy — Warm-Up Flashcards

<details>
<summary>🟢 Q1: What is the difference between `let`, `const`, and `var`? Can you mutate a `const` object?</summary>

**Answer:** `var` is function-scoped and hoisted as `undefined`. `let` and `const` are block-scoped and sit in the TDZ before declaration. `const` prevents **reassigning the variable binding**, NOT mutating properties inside an object/array (`const u = { a: 1 }; u.a = 2;` works! Use `Object.freeze()` for shallow immutability).
</details>

<details>
<summary>🟢 Q2: What is the difference between `==` and `===`, and between `||` and `??`?</summary>

**Answer:** `==` coerces types (`0 == ''` is `true`); `===` checks value **and** type. `||` falls back on *any* falsy value (`0`, `""`, `false`, `null`, `undefined`, `NaN`); **`??` (Nullish Coalescing)** falls back **only** on `null` or `undefined` (`0 ?? 10` returns `0`!).
</details>

<details>
<summary>🟢 Q3: Contrast `map`, `filter`, `reduce`, and `forEach`.</summary>

**Answer:** `map` transforms each item into a new array of the same length. `filter` returns a new subset array. `reduce` folds an array into a single accumulated value (sum, map, grouped object). `forEach` executes side effects and returns **`undefined`** (and does not `await` sequentially).
</details>

<details>
<summary>🟢 Q4: What is the difference between Props and State in React?</summary>

**Answer:** **Props** are read-only inputs passed down from parent to child. **State** is local mutable data managed inside a component; updating it triggers a re-render.
</details>

<details>
<summary>🟢 Q5: What does `box-sizing: border-box` do, and when do you use Flexbox vs CSS Grid?</summary>

**Answer:** `border-box` keeps declared `width`/`height` inclusive of `padding` and `border`. Use **Flexbox** for **1D** layouts (row *or* column, like navbars/button bars) and **CSS Grid** for **2D** layouts (rows *and* columns simultaneously, like dashboards/tables).
</details>

<details>
<summary>🟢 Q6: Why use semantic HTML (`<button>`, `<nav>`, `<main>`) instead of `<div>`?</summary>

**Answer:** Better **accessibility** (screen readers & built-in keyboard `Enter`/`Space` handling on `<button>`), **SEO** hierarchy, and cleaner maintainable markup.
</details>

---

### 🟡 Medium — Everyday Engineering Flashcards

<details>
<summary>🟡 Q7: Difference between `<script>`, `<script async>`, and `<script defer>`?</summary>

**Answer:** Normal `<script>` pauses HTML parsing to download and execute. `async` downloads in parallel and pauses HTML immediately once downloaded (execution order **not** guaranteed — good for analytics). `defer` downloads in parallel and executes **in order** after HTML finishes parsing, before `DOMContentLoaded` (best for app bundles!).
</details>

<details>
<summary>🟡 Q8: Explain `localStorage` vs `sessionStorage` vs `HttpOnly` Cookie — where should auth tokens go?</summary>

**Answer:** `localStorage` (~5–10 MB) persists across tabs/restarts; `sessionStorage` lives per tab; both are JS-readable (**XSS steals tokens!**). Store refresh tokens in **`HttpOnly; Secure; SameSite=Lax/Strict` cookies** (~4 KB, sent automatically, hidden from JS) and short-lived access tokens in JS memory (or iOS Keychain / Android Keystore on React Native).
</details>

<details>
<summary>🟡 Q9: Explain `useEffect` race conditions and why array `index` is a bad React `key`.</summary>

**Answer:** When search query changes quickly (`"re"` then `"react"`), the slower `"re"` response can arrive last and overwrite `"react"` results — fix with **`AbortController` cleanup** (or TanStack Query). Using array `index` as `key` shifts identity on delete/reorder, causing React to attach old row state (inputs/checkboxes) to the wrong item — always use stable DB IDs (`item.id`).
</details>

<details>
<summary>🟡 Q10: Contrast `staleTime` vs `gcTime` in TanStack Query, and `Client` vs `Server` vs `URL` state.</summary>

**Answer:** `staleTime` = how long cached data stays *fresh* (no background refetch). `gcTime` = how long *inactive* cache survives in memory before deletion. **Client state** = UI toggles (Zustand/RTK); **Server state** = API cache (TanStack/RTK Query); **URL state** = search/tab/cursor filters (`searchParams`).
</details>

<details>
<summary>🟡 Q11: Compare CSR, SSG, ISR, and SSR — and why Matchcare used `output: "export"`.</summary>

**Answer:** CSR renders in browser; SSG builds at compile time; ISR revalidates static pages in background; SSR builds per request. Matchcare's Spreekkamer workspace is authenticated (zero SEO need), so **`output: "export"`** static bundles via **Docker + Caddy** remove Node SSR server overhead while keeping all logic cleanly in NestJS APIs.
</details>

<details>
<summary>🟡 Q12: Explain `Cache-Control: no-cache` vs `no-store`, and how `ETag` / `304` saves bandwidth.</summary>

**Answer:** `no-store` forbids caching anywhere (tokens, PII, wallets). `no-cache` allows storage **only if revalidated** with origin server before reuse. With `ETag`, client sends `If-None-Match`; unchanged data returns **`304 Not Modified`** with an empty body!
</details>

<details>
<summary>🟡 Q13: Why does dynamic Tailwind ``bg-${color}-500`` disappear in production builds?</summary>

**Answer:** Tailwind statically scans source files for complete class literals during build time and purges unused styles. Interpolated template strings never appear literally, so always map status values to complete class strings via a dictionary.
</details>

---

### 🔴 Hard — Senior Traps & Output Puzzles

<details>
<summary>🔴 Puzzle 1: Predict Browser Event Loop Output</summary>

```js
console.log('A');
setTimeout(() => console.log('B'), 0);
Promise.resolve().then(() => {
  console.log('C');
  Promise.resolve().then(() => console.log('D'));
});
requestAnimationFrame(() => console.log('E'));
console.log('F');
```
**Answer:** **`A → F → C → D`** always first (sync → drain ALL microtasks before macrotask or paint!). Then `B` and `E` (`A F C D B E` or `A F C D E B` depending on frame vsync timing).
</details>

<details>
<summary>🔴 Puzzle 2: `this` Binding & Arrow Functions</summary>

```js
const user = {
  name: 'Shashank',
  regular() { return this?.name; },
  arrow: () => this?.name,
};
const detached = user.regular;
console.log(user.regular(), detached(), user.arrow());
```
**Answer:** `'Shashank'`, `undefined`, `undefined` (in strict/ESM mode). `user.regular()` gets implicit `this = user`; `detached()` loses the object left of the dot; `arrow` lexically captures outer module scope (`undefined`).
</details>

<details>
<summary>🔴 Puzzle 3: Closure + `var` vs `let` + Hoisting/TDZ</summary>

```js
console.log(a);
var a = 1;
// console.log(b); // ReferenceError (TDZ!)
let b = 2;
for (var i = 0; i < 3; i++) setTimeout(() => console.log('v', i), 0);
for (let j = 0; j < 3; j++) setTimeout(() => console.log('l', j), 0);
```
**Answer:** `undefined`, then `v 3, v 3, v 3`, then `l 0, l 1, l 2` (`var` shares one function-scoped binding; `let` creates a new block-scoped binding per iteration).
</details>

<details>
<summary>🔴 Puzzle 4: React Batched State & Stale Closure</summary>

```tsx
const [count, setCount] = useState(0);
function onClick() {
  setCount(count + 1);
  setCount(count + 1);
  setCount((prev) => prev + 1);
  setTimeout(() => console.log(count), 1000);
}
```
**Answer:** UI renders **`2`** (first two queue `0+1=1`; functional updater gets pending `1` → `2`). Console logs **`0`** after 1s (stale render closure!).
</details>

<details>
<summary>🔴 Q14: Why does `z-index: 9999` lose to `z-index: 10`, and what is Layout Thrashing?</summary>

**Answer:** `z-index` only competes inside the **same Stacking Context** (created by `opacity < 1`, `transform`, `filter`, `fixed`/`sticky`, `isolation: isolate`). **Layout Thrashing** occurs when loops interleave style writes and geometry reads (`offsetHeight`), forcing repeated synchronous reflows.
</details>

<details>
<summary>🔴 Q15: How do you prevent 5 concurrent `401` requests from triggering 5 `/auth/refresh` calls?</summary>

**Answer:** Use a **single-flight refresh queue** in the Axios response interceptor: only the first `401` sets `isRefreshing = true` and calls `/auth/refresh`; the other 4 queue Promise callbacks and replay once the single refresh resolves with the new access token (preventing backend Refresh Token Reuse Detection from logging the user out!).
</details>

<details>
<summary>🔴 Q16: Explain Next.js `'use client'` boundary trap & Hydration Mismatch causes.</summary>

**Answer:** Putting `'use client'` high in the tree pulls every direct import into the client bundle (keep it on small leaf components; pass Server Components via `children`). **Hydration Mismatch** occurs when server HTML ≠ first client render (`Date.now()`, `Math.random()`, `window`/`localStorage` during render, invalid HTML nesting).
</details>

<details>
<summary>🔴 Q17: Why does CORS reject `Access-Control-Allow-Origin: *` when cookies (`credentials: true`) are used?</summary>

**Answer:** Wildcard `*` with credentials would allow *any* website to read authenticated user responses via the victim's cookies. You must validate `Origin` against a strict allowlist, echo the exact origin, send `Access-Control-Allow-Credentials: true`, and include `Vary: Origin`.
</details>

<details>
<summary>🔴 Q18: Contrast Core Web Vitals (`LCP`, `INP`, `CLS`) and React Native Old Bridge vs New Architecture.</summary>

**Answer:** Web Vitals: **LCP ≤ 2.5s** (loading), **INP ≤ 200ms** (responsiveness), **CLS ≤ 0.1** (layout shift). React Native replaced the async JSON **Bridge** with **Hermes + JSI** (sync C++ calls) + **Fabric** renderer + lazy **TurboModules**.
</details>

---

## ✅ Day 1 AM Mastery Checklist (Easy → Hard)
- [ ] `🟢 Easy:` Semantic HTML, Block vs Inline, Box Model (`border-box`), Units, `let`/`const`/`var`, `===` vs `==`, `??` vs `||`, `map`/`filter`/`reduce`, Props vs State, Controlled inputs, Next.js `<Link>` & route groups
- [ ] `🟡 Medium:` ARIA/a11y, `DOMContentLoaded` vs `load`, Flexbox vs Grid, `position` (`sticky` trap!), Tailwind dynamic class purge, Cookie flags, `Cache-Control`/`ETag`, Promise combinators, `structuredClone`, Event Delegation, `useEffect` `AbortController`, TanStack `staleTime`/`gcTime`, CSR/SSG/ISR/SSR
- [ ] `🔴 Hard:` `async` vs `defer`, Stacking Contexts, Layout Thrashing, Browser Event Loop, Closures/TDZ/`this` precedence, `debounce`/`throttle` from memory, React 19 Fiber + `key` bugs + `useOptimistic`/`use()`, RSC boundary & Hydration Mismatch, Single-Flight Axios Refresh Queue, CWV thresholds, React Native JSI/Fabric

[← Notes Index](README.md) | [Next: 02 TypeScript & Node.js →](02-typescript-and-nodejs.md)
