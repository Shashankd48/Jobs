[🏠 Master README](../README.md) | [📚 Notes Index](README.md) | [Next: 02 TypeScript & Node.js →](02-typescript-and-nodejs.md)

# 01 — Frontend Basics (For Senior Backend Engineers)

> **Day 1 (Morning) • ~90 mins • Priority: Secondary (Be dangerous enough to handle full-stack & API-contract rounds!)**  
> **CV Tie-In:** `React.js`, `Next.js`, `React Native`, `Redux Toolkit`, `Tailwind CSS`, `HTML5`, `CSS3`, `JavaScript (ES6+)` — *Matchcare (Spreekkamer), MockHero, Edviro*

Even in Senior Backend interviews, interviewers regularly test how your APIs interact with the browser: CORS, cookies vs localStorage, hydration/SSR, React re-renders, optimistic UI, and caching headers.

---

## 1. Critical Rendering Path & Browser Internals

```mermaid
flowchart LR
    HTML["HTML Bytes"] --> DOM["DOM Tree"]
    CSS["CSS Bytes"] --> CSSOM["CSSOM Tree"]
    DOM --> Render["Render Tree"]
    CSSOM --> Render
    Render --> Layout["Layout (Reflow)"]
    Layout --> Paint["Paint & Composite"]
```

- **Reflow (Layout):** Recalculates geometry (e.g., changing `width`, `height`, `top`, `font-size`). **Expensive!**
- **Repaint:** Redraws pixels without moving elements (e.g., `color`, `background-color`).
- **Composite (GPU):** Only moves/blends layers (`transform`, `opacity`). **Fastest (60fps).**
- **Browser Storage Comparison:**

| Storage | Size Limit | Sent with HTTP Request? | JS Accessible? | Lifespan | Best Use |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Cookie (`HttpOnly; Secure; SameSite`)** | ~4 KB | **Yes** (auto) | No (`HttpOnly`) | Max-Age / Session | Auth Refresh Tokens, Session IDs |
| **`localStorage`** | ~5–10 MB | No | **Yes** (XSS risk!) | Persistent | Non-sensitive UI theme/prefs |
| **`sessionStorage`** | ~5 MB | No | **Yes** (XSS risk!) | Per tab | Multi-step form drafts |
| **IndexedDB** | Hundreds of MB | No | Yes | Persistent | Offline-first caching |

> [!WARNING]
> **Interview Trap:** Never say "I store JWTs in `localStorage` for security." Any XSS vulnerability steals it with one line (`localStorage.getItem('token')`). Use **`HttpOnly; Secure; SameSite=Lax/Strict` cookies** for refresh tokens and keep short-lived access tokens in memory (or HttpOnly cookies with CSRF protection).

---

## 2. JavaScript (ES6+) Core Mechanics (Asked in Almost Every Node Round!)

### Key Concepts You Must Nail Cold
1. **Closures:** A function retaining lexical access to outer-scope variables even after the outer function returns (powers `debounce`, `throttle`, memoization, private state).
2. **`this` Binding:**
   - Regular function: determined by **call site** (`obj.fn()` → `obj`, `fn()` → `undefined` in strict mode, `new Fn()` → new instance).
   - Arrow function: **lexically captured** from enclosing scope (cannot be rebound via `.call`/`.apply`/`.bind`).
3. **Prototype Chain & Inheritance:** Every object has `[[Prototype]]`. ES6 `class` is syntactic sugar over prototypes.
4. **Hoisting & TDZ (Temporal Dead Zone):** `var` hoists initialized as `undefined`; `let`/`const` hoist into TDZ (`ReferenceError` if accessed before declaration).
5. **Shallow vs Deep Copy:** Spread `{ ...obj }` and `Object.assign` are **shallow** (nested objects share references). Use `structuredClone(obj)` for deep cloning (handles Dates, Maps, Sets, circular refs; drops functions).
6. **Equality & Coercion:** Always use `===` (strict equality). Know `NaN === NaN` is `false` (`Object.is(NaN, NaN)` is `true`).

```ts
// Classic interview snippet: Debounce (closure + timer cleanup)
export function debounce<T extends (...args: any[]) => void>(fn: T, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}
```

---

## 3. React 19 Fundamentals & Performance

- **Virtual DOM & Reconciliation:** React diffs previous vs next Fiber tree using element `type` and **`key`**. Never use array index as `key` on reorderable/filterable lists (causes stale state bugs).
- **One-Way Data Flow:** Props flow down; callbacks/events bubble up.
- **Core Hooks Cheat Sheet:**
  - `useState`: Triggers re-render on state change (state updates are batched & asynchronous!).
  - `useEffect(fn, deps)`: Runs *after* paint for side effects (subscriptions, timers, fetches). **Always return cleanup** to prevent memory leaks.
  - `useRef`: Mutable `.current` container that persists across renders **without** triggering re-renders (DOM refs, timer IDs, previous values).
  - `useMemo`: Caches an **expensive computed value**.
  - `useCallback`: Caches a **function reference** (useful when passing callbacks to `React.memo` children or `useEffect` deps).
  - `useReducer`: Complex state machines with predictable action transitions.
  - **React 19 Highlights:** Actions (`useActionState`), `useOptimistic` (instant UI updates before API returns), `use()`, and first-class React Compiler support reducing manual `useMemo`/`useCallback`.

> [!TIP]
> **Senior Answer on `useEffect`:** When fetching data in `useEffect`, handle **race conditions** using `AbortController` so an older slow response never overwrites a newer search query! In production (`MockHero` / `Edviro`), prefer **TanStack Query** over raw `useEffect` for caching, deduplication, retries, and stale-while-revalidate.

---

## 4. Next.js 16 Rendering Strategies & Backend Implications

| Mode | Where HTML Is Built | When to Use | Backend / SEO Impact |
| :--- | :--- | :--- | :--- |
| **CSR (Client-Side)** | Browser JS bundle | Authenticated dashboards (`Spreekkamer` portal, Admin panels) | Weak SEO, fast subsequent nav, static hosting (`output: "export"` + Caddy/CDN) |
| **SSR (Server-Side)** | Node server on **every request** | Live personalized SEO pages | Great SEO, higher server load/TTFB; watch backend rate limits |
| **SSG (Static Site Gen)** | At build time | Blogs, marketing pages, docs | Fastest TTFB via CDN (CloudFront), zero runtime backend hit |
| **ISR (Incremental Static Regen)** | Build time + background revalidate | Semi-dynamic catalogs/exam listings | Best blend of CDN speed & freshness |
| **RSC (React Server Components)** | Server only (zero JS sent to client) | Data-heavy layouts, secure direct API calls | Smaller bundle; cannot use `useState`/`useEffect`/browser APIs |

---

## 5. State Management & React Native (Quick Distinctions)

- **Redux Toolkit (RTK):** Centralized global store (`slice` → reducers + actions + Immer immutable updates + RTK Query). Ideal for complex enterprise client state (used in **Matchcare / Spreekkamer** and **MockHero Admin**).
- **Zustand:** Minimal boilerplate hook-based store without Provider wrapping. Great for lean SPAs.
- **TanStack Query (Server State):** Keep **server/API cache state** in TanStack Query (or RTK Query), *not* duplicated manually into Redux!
- **Tailwind CSS:** Utility-first atomic CSS compiled at build time (purges unused classes → tiny CSS bundle).
- **React Native:** Renders **native platform views** (not WebView HTML) driven by JS/Hermes runtime communicating via JSI (modern New Architecture) / Fabric renderer.

---

## 6. How Frontend Talks to Your Backend (API Contract Checklist)
- **Idempotency & Debouncing:** Debounce search inputs; disable submit button + send `Idempotency-Key` on payment/order clicks.
- **Pagination:** Return `{ data, meta: { total, nextCursor, hasMore } }`. Prefer **cursor pagination** for infinite feeds.
- **CORS:** Browser enforces Same-Origin Policy (`scheme + host + port`). Preflight `OPTIONS` triggers when using custom headers (`Authorization`), non-simple methods (`PUT/PATCH/DELETE`), or `application/json`.
- **Optimistic UI:** Update UI immediately, roll back on `4xx/5xx` error.

---

## 7. CV Project Defense Box
> **How to frame Frontend experience as a Senior Backend Lead:**  
> *"While my primary depth is backend architecture in Node.js and NestJS, I actively work with React 19, Next.js 16, and Redux Toolkit—for example on **Matchcare** (role-partitioned Next.js 16 static export behind Caddy, with Redux slices for dynamic tenant feature flags & menu items) and **MockHero** (React SPA + Next.js website + React Native mobile app). Understanding browser constraints, caching, and state management helps me design cleaner, low-round-trip REST and WebSocket contracts."*

---

## 8. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: What is the difference between SSR, SSG, ISR, and CSR? Which did Matchcare use and why?</summary>

**Answer:** CSR renders in the browser via JS; SSR renders on the server per request; SSG pre-renders HTML at build time; ISR revalidates static pages periodically. Matchcare's Spreekkamer frontend used **Next.js static export (`output: "export"`)** served via **Docker + Caddy**, because authenticated multi-tenant portals don't need public SEO SSR and static bundles keep deployments simple, scalable, and CDN-friendly—all data fetching runs client-side via Axios against the NestJS API.
</details>

<details>
<summary>❓ Q2: Why does calling `setCount(count + 1)` three times inside one event handler only increment by 1?</summary>

**Answer:** React snapshots `count` for that render closure and batches state updates. All three calls read the same stale `count`. Use the functional updater `setCount(prev => prev + 1)` so each queued update receives the latest pending state.
</details>

<details>
<summary>❓ Q3: Explain CORS preflight (`OPTIONS`) — why does Postman succeed when the browser fails with a CORS error?</summary>

**Answer:** CORS is enforced **by the browser**, not the server or Postman. For requests with custom headers (like `Authorization: Bearer ...`), `Content-Type: application/json`, or `PUT/DELETE/PATCH`, browsers first send an `OPTIONS` preflight asking for `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers`. If `credentials: true` is used (cookies), `Access-Control-Allow-Origin` **cannot** be `*`—it must echo the exact trusted origin.
</details>

<details>
<summary>❓ Q4: What causes the output of `for (var i = 0; i < 3; i++) setTimeout(() => console.log(i), 0)` to print `3 3 3`?</summary>

**Answer:** `var` is function-scoped, so all three callbacks close over the same single `i` binding, which equals `3` by the time timers execute. Changing `var` to `let` creates a fresh block-scoped binding per iteration, printing `0 1 2`.
</details>

<details>
<summary>❓ Q5: What's the difference between `client state` and `server state` in React apps?</summary>

**Answer:** Client state is local UI state owned exclusively by the browser (sidebar open, active modal, theme, draft form). Server state is asynchronous cached data owned by the backend database (users, jobs, dossiers) that can become stale, needs deduplication, background refetching, pagination, and cache invalidation—best managed by TanStack Query / RTK Query instead of manual `useEffect` + Redux boilerplate.
</details>

<details>
<summary>❓ Q6: What does `transform: translateX(50px)` do better than `left: 50px` for animations?</summary>

**Answer:** Changing `left` triggers **Layout (Reflow) → Paint → Composite** on the CPU. `transform` and `opacity` run solely on the **GPU Compositor** layer, avoiding reflows and staying smooth at 60fps.
</details>

---

## ✅ Day 1 AM Checklist
- [ ] Can explain Critical Rendering Path & Reflow vs Repaint vs Composite
- [ ] Can contrast Cookies (`HttpOnly`), `localStorage`, `sessionStorage`
- [ ] Can write `debounce`, `throttle`, and explain closures / `this` / TDZ
- [ ] Can explain React 19 hooks, reconciliation keys, and race conditions in `useEffect`
- [ ] Can contrast CSR / SSR / SSG / ISR / RSC and CORS preflight rules

[← Notes Index](README.md) | [Next: 02 TypeScript & Node.js →](02-typescript-and-nodejs.md)
