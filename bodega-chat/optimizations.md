# Optimizations

Notes on the render-performance changes in `EpisodeList` and `InfoSection` (commit `a4a89bb`), and the React model behind them.

## Render vs. commit

React splits an update into two phases:

1. **Render (re-rendering).** React calls the component function again. Hooks run, JSX gets built into a new tree of plain JS objects, and React compares it with the previous tree. This is pure JavaScript; the browser's DOM isn't touched.
2. **Commit (updating the DOM).** React applies only the differences it found to the real DOM. If nothing changed, nothing is written. Ref callbacks and layout effects also run here, because this is when DOM nodes get attached and detached.

A component re-renders whenever its own state changes or its parent re-renders. **A re-render does not mean a DOM update.** So there are two separate costs:

- **Render cost:** how much JS the function body runs.
- **Commit cost:** how much DOM React has to change, plus side effects tied to DOM nodes.

## EpisodeList: cutting render cost

`app/components/EpisodeList.tsx`

Every keystroke calls `setQuery`, and every combobox change calls `setCategoryFilter` / `setSpeakerFilter`. Each one re-renders `EpisodeList`.

**Before**, every render:

- ran `fuse.search(query)`, even when only a filter had changed.
- built a new `displayItems` array with `results.map(...)`. Because it was a new reference, the `filteredItems` `useMemo` saw a changed dependency and re-ran the filter every time, so that memo did nothing while a query was active.

**After**, the search and `displayItems` are wrapped in one `useMemo` keyed on `[fuse, query, episodes]`. `displayItems` keeps the same reference unless those change, so:

- changing only a filter skips the Fuse search.
- re-renders from unrelated state skip both the search and the filter.

**What it doesn't change:**

- **DOM work.** Cards have `key={episode.id}`, so React already matched existing cards and left their DOM nodes alone.
- **Card render work.** `filteredItems.map(...)` still runs every render and builds fresh JSX for each card, which React then diffs. Skipping that would mean extracting an `EpisodeCard` component wrapped in `React.memo`, which probably isn't worth it at this list size.

The Fuse dependency change from `[]` to `[episodes]` is a correctness fix, not a perf one: without it, Fuse keeps searching a stale list if the `episodes` prop changes.

Tip: the `console.log(categoryFilter)` in the component body prints once per render. Typing in the search box logs on every keystroke, even though most cards' DOM is untouched — a quick way to see that re-render ≠ DOM update.

## InfoSection: tying a side effect to the DOM node

`app/components/InfoSection.tsx`

The overflow check uses a `ResizeObserver` attached through a ref callback. In React 19 a ref callback can return a cleanup function, and React treats the callback's **identity** as meaningful:

- **Same function as last render:** nothing happens.
- **Different function:** React runs the old cleanup (`observer.disconnect()`), then calls the new function with the element, creating a new observer.

Without `useCallback`, each render produces a new `measureRef`, so every re-render (from `setExpanded`, the parent, or `setOverflows` inside the observer itself) would tear down and rebuild the observer for the same DOM node. No DOM changes, just wasted side-effect churn. It doesn't loop forever, because `setOverflows` with an unchanged value bails out of the re-render.

With `useCallback(..., [])`, the function is stable, so React only calls it when the div actually **mounts or unmounts**. That's the event that matters here, since Radix removes closed content.

The previous version used `useEffect(..., [open])`, which inferred when the node existed from state. The ref callback reacts to the node actually being attached, so it can't drift out of sync with the DOM.

## Rule of thumb

- **`useMemo` / `useCallback` for values:** save render-phase work, or keep references stable so other memos and `React.memo` children can skip work.
- **Keys and React's diff:** keep DOM work small on their own; rarely worth optimizing by hand.
- **`useCallback` on a ref callback (or a function in an effect's deps):** controls how often side effects re-run — more about correctness and churn than speed.

## React Compiler

The React Compiler isn't enabled (`next.config.ts` has no `reactCompiler` option). Turning it on would add most of this memoization automatically, making the manual `useMemo` / `useCallback` calls largely unnecessary.
