# Annotations

Genius-style annotations on transcript utterances, written by users. Annotated lines get a gray highlight; clicking one opens its annotations in a side panel (desktop) or a bottom drawer (mobile). Anyone can annotate any line, posting anonymously.

## Scope

**v1 (this spec):**

- Anyone can read annotations. Posting uses **anonymous sign-in**: no account, no email, just a CAPTCHA the first time you post.
- Each anonymous user gets a generated handle (e.g. `anon-3f9a1c`) and can set a display name.
- One annotation targets one **whole utterance**. An utterance can have many annotations (from different users).
- Users can edit and delete their own annotations — from the same browser only (see [Limits of anonymous identity](#limits-of-anonymous-identity)).
- Moderation is **after the fact**: annotations go live immediately; users can report them; an annotation is **auto-hidden after 3 reports**; we review and hide/restore from the dashboard.
- Database-enforced rate limit on posting.

**Not in v1:** voting, phrase-level highlights, annotations spanning multiple utterances (see [Future](#future)).

## Auth

### Anonymous sign-in

Supabase's anonymous sign-in (`supabase.auth.signInAnonymously()`) creates a **real `auth.users` row** with no email or password. The user gets the normal `authenticated` role and a working `auth.uid()`, so all the RLS policies, grants, and triggers below work unchanged. Their JWT carries `is_anonymous: true`, readable in SQL as `(select auth.jwt() ->> 'is_anonymous')::boolean` if a policy ever needs to treat anonymous users differently.

Setup:

1. Supabase → Auth → Providers: enable **anonymous sign-ins**.
2. Supabase → Auth → Attack Protection: enable **CAPTCHA** with Cloudflare Turnstile (or hCaptcha). Add the site key to the app and the secret to Supabase.
3. Check the per-IP rate limit for anonymous sign-ins (Auth → Rate Limits) and tighten it if needed.

Flow — **sign in lazily, not on page load**. Signing everyone in on load creates a user row for every visitor and bot.

1. Reader clicks **Add annotation** (or Report / wrong speaker) with no session.
2. Show the Turnstile widget in the panel/drawer.
3. On success: `supabase.auth.signInAnonymously({ options: { captchaToken } })`.
4. Show the compose form. The session persists in a cookie, so later posts from that browser skip the CAPTCHA.

### Limits of anonymous identity

- **Identity is tied to one browser.** Clearing cookies, private windows, or switching devices makes a new user, who can't edit or delete the old annotations. Say so in the UI ("Posting anonymously from this browser").
- **Bans and per-user rate limits are weak.** A banned or rate-limited user can clear cookies and get a new account. CAPTCHA on sign-in, Supabase's per-IP sign-in limit, and auto-hide on reports are what actually hold spam back.
- **Upgrade path:** Supabase can convert an anonymous user into a permanent one (link an OAuth identity or add an email) while keeping the same `id`, so their annotations carry over. Not in v1 — see [Future](#future).
- **Escalation if spam gets through:** switch new annotations to pre-moderation (insert with `status = 'hidden'` and approve from the dashboard), or give anonymous users a stricter rate limit using the `is_anonymous` claim.

### Supabase client changes

`lib/db.js` currently creates a plain `@supabase/supabase-js` client with no session handling. Anonymous sessions still live in cookies, so:

- Add `@supabase/ssr`.
- A **browser client** (`createBrowserClient`) for client components — anonymous sign-in, post, edit, delete, report.
- A **server client** (`createServerClient` with Next's `cookies()`) for server components, so the episode page knows who the viewer is (to show "edit/delete" on their own annotations).
- Session refresh in Next's request interceptor. In Next 16 `middleware.ts` was renamed `proxy.ts` — check `node_modules/next/dist/docs/` and the current `@supabase/ssr` Next.js guide for the exact setup.
- No OAuth callback route is needed.

## Database

All ids are UUIDs to match the rest of the schema. All `auth.uid()` calls in policies are wrapped in `(select ...)` so Postgres evaluates them once per query instead of once per row.

### `profiles` — public display names

`auth.users` isn't readable through the API, so display names live in a public table filled by a trigger at signup. Anonymous users have no name to copy, so the trigger generates a handle from the user id.

```sql
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null check (length(username) between 3 and 30),
  banned      boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are public"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Users can change their own display name, and nothing else (so they can't
-- unban themselves). Rows are created by the trigger below, not by users.
revoke insert, update on public.profiles from anon, authenticated;
grant update (username) on public.profiles to authenticated;

create policy "rename self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, 'anon-' || left(replace(new.id::text, '-', ''), 6));
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

### `annotations`

```sql
create table public.annotations (
  id            uuid primary key default gen_random_uuid(),
  episode_id    uuid not null references public.episodes (id) on delete cascade,
  utterance_id  uuid not null references public.utterances (id) on delete cascade,
  author_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind          text not null default 'note' check (kind in ('note', 'correction')),
  body          text not null check (length(body) between 1 and 2000),
  -- Snapshot of utterances.text at write time. Lets us re-attach annotations
  -- by text match if utterances are ever regenerated (e.g. re-transcription).
  quoted_text   text not null,
  status        text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);

-- episode_id: main read path (all annotations for an episode).
-- utterance_id: cascades.
-- (author_id, created_at): rate-limit check + "my annotations"; also covers
-- the author_id FK.
create index annotations_episode_id_idx         on public.annotations (episode_id);
create index annotations_utterance_id_idx       on public.annotations (utterance_id);
create index annotations_author_created_at_idx  on public.annotations (author_id, created_at);
```

`author_id` references `profiles` (not `auth.users` directly) so the client can embed the author's display name in one query: `select("*, author:profiles(username)")`.

#### Server-filled columns + rate limit

Clients send only `utterance_id`, `body`, and `kind`. A trigger fills `episode_id` and `quoted_text` from the utterance (so they can't be faked) and enforces the rate limit.

```sql
create function public.annotations_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  recent_count int;
begin
  select u.episode_id, u.text
    into new.episode_id, new.quoted_text
  from public.utterances u
  where u.id = new.utterance_id;

  if new.episode_id is null then
    raise exception 'utterance not found';
  end if;

  select count(*) into recent_count
  from public.annotations a
  where a.author_id = new.author_id
    and a.created_at > now() - interval '1 hour';

  if recent_count >= 20 then
    raise exception 'rate limit: max 20 annotations per hour';
  end if;

  return new;
end;
$$;

create trigger annotations_before_insert
  before insert on public.annotations
  for each row execute function public.annotations_before_insert();

create function public.annotations_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger annotations_before_update
  before update on public.annotations
  for each row execute function public.annotations_before_update();
```

This assumes `utterances` is readable by `anon`/`authenticated` (it is, since the episode page reads it with the publishable key).

#### Column privileges

RLS controls *which rows* a user can touch, not *which columns*. Supabase grants full table access to `anon`/`authenticated` by default, so restrict it — otherwise a user could insert with `status = 'visible'` after being hidden, change `author_id`, or set `episode_id` themselves.

```sql
revoke insert, update on public.annotations from anon, authenticated;
grant insert (utterance_id, body, kind) on public.annotations to authenticated;
grant update (body) on public.annotations to authenticated;
```

#### RLS

```sql
alter table public.annotations enable row level security;

-- Everyone sees visible annotations; authors also see their own hidden ones
-- (so a hidden annotation doesn't silently vanish for its author).
create policy "read visible or own"
  on public.annotations for select
  to anon, authenticated
  using (status = 'visible' or author_id = (select auth.uid()));

create policy "insert as self, unless banned"
  on public.annotations for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and not exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.banned
    )
  );

create policy "edit own"
  on public.annotations for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "delete own"
  on public.annotations for delete
  to authenticated
  using (author_id = (select auth.uid()));
```

Moderation actions (setting `status = 'hidden'`, banning) are done from the Supabase dashboard / service role, which bypasses RLS and column grants.

### `annotation_reports` — moderation queue

```sql
create table public.annotation_reports (
  id             uuid primary key default gen_random_uuid(),
  annotation_id  uuid not null references public.annotations (id) on delete cascade,
  reporter_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason         text check (length(reason) <= 500),
  created_at     timestamptz not null default now(),
  unique (annotation_id, reporter_id) -- one report per user per annotation
);

-- The unique constraint's index covers annotation_id; reporter_id needs its own.
create index annotation_reports_reporter_id_idx on public.annotation_reports (reporter_id);

alter table public.annotation_reports enable row level security;

revoke insert, update on public.annotation_reports from anon, authenticated;
grant insert (annotation_id, reason) on public.annotation_reports to authenticated;

create policy "report as self"
  on public.annotation_reports for insert
  to authenticated
  with check (reporter_id = (select auth.uid()));

-- No select policy: only the service role (dashboard) can read reports.
```

#### Auto-hide after 3 reports

Bans are easy to dodge with anonymous accounts, so bad annotations need to come down without waiting for a manual review. Reporters can't update other people's annotations, so this runs as `security definer`.

```sql
create function public.hide_reported_annotation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.annotation_reports r
    where r.annotation_id = new.annotation_id
  ) >= 3 then
    update public.annotations
    set status = 'hidden'
    where id = new.annotation_id and status = 'visible';
  end if;
  return new;
end;
$$;

revoke execute on function public.hide_reported_annotation() from public, anon, authenticated;

create trigger annotation_reports_after_insert
  after insert on public.annotation_reports
  for each row execute function public.hide_reported_annotation();
```

Three reports from three anonymous accounts is cheap to fake, so a determined person can get good annotations hidden too. CAPTCHA makes that slower; check the hidden list when reviewing and restore wrongly hidden ones.

### Moderation workflow

Review queue (SQL editor):

```sql
select a.id, a.body, a.quoted_text, p.username, count(r.id) as reports
from public.annotations a
join public.profiles p on p.id = a.author_id
join public.annotation_reports r on r.annotation_id = a.id
where a.status = 'visible'
group by a.id, p.username
order by reports desc;
```

Auto-hidden annotations (to restore any that didn't deserve it):

```sql
select a.id, a.body, a.quoted_text, p.username, count(r.id) as reports
from public.annotations a
join public.profiles p on p.id = a.author_id
left join public.annotation_reports r on r.annotation_id = a.id
where a.status = 'hidden'
group by a.id, p.username
order by a.created_at desc;
```

- Hide: `update public.annotations set status = 'hidden' where id = '<id>';`
- Restore: `update public.annotations set status = 'visible' where id = '<id>';`
- Ban: `update public.profiles set banned = true where id = '<user id>';` Stops that browser's account from posting, but the person can get a new account by clearing cookies — treat it as a speed bump.

### Cleaning up old anonymous users

Anonymous users who never post still create `auth.users` rows. Delete stale ones occasionally (or schedule it with `pg_cron`):

```sql
delete from auth.users u
where u.is_anonymous
  and u.created_at < now() - interval '30 days'
  and not exists (select 1 from public.annotations a where a.author_id = u.id)
  and not exists (select 1 from public.annotation_reports r where r.reporter_id = u.id)
  and not exists (select 1 from public.correction_flags f where f.user_id = u.id);
```

Drop the `correction_flags` line if that table doesn't exist yet.

## Types

Add to `lib/types.ts`:

```ts
export interface Profile {
  id: string;
  username: string;
}

export interface Annotation {
  id: string;
  episode_id: string;
  utterance_id: string;
  author_id: string;
  kind: "note" | "correction";
  body: string;
  quoted_text: string;
  status: "visible" | "hidden";
  created_at: string;
  edited_at: string | null;
  author: Pick<Profile, "username">;
}
```

## Data fetching

In `app/episodes/[episodeId]/page.tsx` (server client, so RLS knows the viewer):

```ts
const { data: annotations } = await supabase
  .from("annotations")
  .select("*, author:profiles(username)")
  .eq("episode_id", episodeId)
  .order("created_at");

const { data: { user } } = await supabase.auth.getUser();
```

Pass `annotations` and `user?.id` down to `TranscriptViewer`. Group once on the client:

```ts
const annotationsByUtterance = useMemo(() => {
  const map = new Map<string, Annotation[]>();
  for (const a of annotations) {
    const list = map.get(a.utterance_id) ?? [];
    list.push(a);
    map.set(a.utterance_id, list);
  }
  return map;
}, [annotations]);
```

Writes go through the browser client:

```ts
// First write from this browser: get a session after the CAPTCHA passes.
const { data: { session } } = await supabase.auth.getSession();
if (!session) {
  await supabase.auth.signInAnonymously({ options: { captchaToken } });
}

await supabase.from("annotations").insert({ utterance_id, body });
await supabase.from("annotations").update({ body }).eq("id", id);
await supabase.from("annotations").delete().eq("id", id);
await supabase.from("annotation_reports").insert({ annotation_id, reason });
```

After a write, either `router.refresh()` to re-run the server query, or update local state optimistically. Surface the rate-limit error message from the trigger if an insert fails.

## UI

### Highlighting and selecting lines

- An utterance with visible annotations gets a gray background (e.g. `bg-neutral-200`, with a hover state) and shows a small count if it has more than one.
- **Every** line is selectable now, not just annotated ones, since users can annotate any line. Clicking/tapping a line opens the panel/drawer for that utterance:
  - with annotations → list them, plus an "Add annotation" button.
  - without → go straight to the compose form.
- Selectable lines get `role="button"`, `tabIndex={0}`, and Enter/Space to open.
- The selected line gets a stronger highlight so it's clear which line the panel belongs to.
- Hidden annotations shown to their own author get a "hidden by moderators" label.

### Panel / drawer contents

One `AnnotationPanel` component, rendered in either container:

- The quoted line + speaker at the top.
- List of annotations: author display name, relative date, "(edited)" if `edited_at`, body.
- Per annotation: **Edit / Delete** if `author_id === currentUserId`, otherwise **Report**.
- **Add annotation** → textarea (2000-char limit, with a counter) + Post / Cancel, with a note: "Posting anonymously as `anon-3f9a1c` from this browser" and a link to change the display name.
- No session yet → clicking Add annotation or Report shows the Turnstile widget first, then signs in anonymously and continues to the form / report. Everything happens inside the panel; no page navigation.

**Render `body` as plain text** (`whitespace-pre-wrap`), never via `dangerouslySetInnerHTML`. If markdown/links are added later, use a sanitizing renderer.

### URL state

The selected line is `?u=<utterance id>` (selecting a line, not an annotation, since a line can have many annotations and may have none yet).

- Shareable links to a line's annotations.
- Browser Back closes the panel.
- On load with `?u=`, scroll that utterance into view.

Read it with `useSearchParams`. How to *write* it is one of the deliberate mistakes in [Frontend build order](#frontend-build-order-naive-first-then-fix): start with `router.push`, then switch to `window.history.pushState` (Fix 3).

`page.tsx` only reads `params.episodeId`, never `searchParams` — by design. All of an episode's annotations are sent with the first load, so selection is client-only UI state that happens to live in the URL (for sharing and Back). The server's output is identical for any `?u=`.

In Next, a client component calling `useSearchParams` may need a `<Suspense>` boundary above it — check `node_modules/next/dist/docs/` for the current rule; this Next.js version has breaking changes.

### Desktop vs. mobile containers

| | Desktop (`lg` and up) | Mobile (below `lg`) |
|---|---|---|
| Container | Sticky panel in the episode page's right column | Bottom drawer |
| Component | `<aside>` | shadcn `Drawer` (vaul) — `npx shadcn@latest add drawer` |
| Transcript | Stays visible and readable | Partly covered; drag down to dismiss |

**Desktop layout:** the episode page has `lg:grid-cols-[1fr_200px]` with `EpisodeToc` in the right `<aside>`. While a line is selected, swap the TOC for the annotation panel and widen the column to ~320px; restore the TOC when it closes. Don't try to align the panel vertically with the clicked line — the transcript scrolls inside its own `ScrollArea`. A sticky panel at `top-16` (matching the TOC) is enough.

**Don't use a drawer on desktop:** it covers the transcript, and the point of the side panel is reading the line and its notes side by side.

**Mobile compose:** the drawer must stay usable with the on-screen keyboard open — test that the textarea and Post button aren't pushed off-screen (vaul has options for this; check its docs).

### Where the panel lives in the layout

Rows don't render the panel or the drawer — that would mount one per line (~1000). A row only reports "I was selected" by writing `?u=`. The panel is mounted **once**, in the grid's right column where the TOC already is, inside a client component that reads `?u=`:

```
page.tsx (server)
└─ grid
   ├─ TranscriptViewer ── UtteranceRow ×1000 ──(click)──▶ writes ?u=<id>
   └─ <aside>
        └─ AnnotationSlot (client) ◀── useSearchParams() reads ?u=
             ├─ no ?u=            → <EpisodeToc />
             ├─ ?u= + desktop     → <AnnotationPanel />
             └─ ?u= + mobile      → <Drawer><AnnotationPanel /></Drawer>
```

The URL is the only thing connecting rows and panel, so no shared state or context provider is needed, and `page.tsx` stays a server component. `page.tsx` passes `annotations` to both `TranscriptViewer` and `AnnotationSlot`; after a write, `router.refresh()` updates both.

**Widening the column** without making the page a client component: CSS `:has()` via Tailwind's `has-*` variant. The open panel carries a `data-annotation-open` attribute, and the grid matches on it:

```tsx
<div className="lg:grid lg:grid-cols-[1fr_200px] lg:has-[[data-annotation-open]]:grid-cols-[1fr_320px] lg:gap-8">
```

## Frontend build order: naive first, then fix

The transcript UI is built in two stages on purpose. **Stage 1** is the straightforward version with three known mistakes, so they can be observed. **Stage 2** fixes them one at a time, checking the effect of each.

### Stage 1: naive implementation

#### `UtteranceRow` (current)

```tsx
// app/components/UtteranceRow.tsx
import { memo } from "react";

export default (function UtteranceRow({
  utterance,
  isAnnotated,
  isSelected,
}: {
  utterance: { id: string; text: string };
  isAnnotated: boolean;
  isSelected: (id: string) => void;
}) {
  console.log("utteranceRow render");
  return (
    <div>
      <div className="text-sm px-4 py-1">
        <div
          className={`${isAnnotated ? "bg-gray-200" : "hover:bg-gray-200"}`}
          onClick={() => isSelected(utterance.id)}
        >
          {utterance.text}
        </div>
      </div>
    </div>
  );
});
```

`memo` is imported but **not applied** — the parentheses around the function do nothing.

#### `TranscriptViewer` (current)

```tsx
const router = useRouter();
const isSelected = (id: string) => {
  router.push(`?u=${id}`, { scroll: false });
};

// inside transcript.map(...), after the speaker/avatar/timestamp header:
<UtteranceRow
  utterance={utterance}
  isAnnotated={false}
  isSelected={isSelected}
/>
```

The avatar, speaker name, and timestamp link are still rendered in `TranscriptViewer`'s `.map`, outside `UtteranceRow`.

#### `AnnotationSlot` (naive: both containers, hidden with CSS)

```tsx
// app/components/AnnotationSlot.tsx
"use client";
export default function AnnotationSlot({ annotations, utterances, currentUserId }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedId = searchParams.get("u");
  const close = () => router.push("?", { scroll: false });

  const panel = selectedId ? (
    <AnnotationPanel utteranceId={selectedId} onClose={close} /* ... */ />
  ) : null;

  return (
    <>
      <div className="hidden lg:block">
        {panel ? (
          <div data-annotation-open className="sticky top-16">{panel}</div>
        ) : (
          <EpisodeToc />
        )}
      </div>
      <div className="lg:hidden">
        <Drawer open={!!selectedId} onOpenChange={(open) => !open && close()}>
          <DrawerContent>{panel}</DrawerContent>
        </Drawer>
      </div>
    </>
  );
}
```

In `page.tsx`, the aside becomes a plain `<aside>` (no `hidden lg:block`) holding `<AnnotationSlot ... />`, since the slot hides its own children in this version.

### What to observe in Stage 1

Set up React DevTools → Profiler → settings: turn on **"Record why each component rendered while profiling"** and **"Highlight updates when components render"**. Dev mode runs Strict Mode, which renders everything twice, so `console.log` counts come out doubled — the Profiler is more reliable.

| Mistake | How to see it | Why it happens |
|---|---|---|
| **Clicking a line is slow** | Network tab: each click sends a request with `_rsc` in the URL; the address bar updates only when it finishes. | `router.push` is a full Next navigation. `page.tsx` is dynamic, so the server re-runs every Supabase query (including ~1000 utterances) and re-renders the page — even though it ignores `?u=`. Navigations run as transitions, so the URL commits only when the new payload arrives. |
| **Every row re-renders on every click** | Profiler: all ~1000 `UtteranceRow`s render; reason "parent rendered". | `TranscriptViewer` re-renders when the URL changes, and with no `memo`, every child re-renders with it. |
| **On desktop, the drawer opens too** | Desktop-width window, select a line: side panel shows *and* the drawer slides up with its overlay and scroll lock. Elements panel: the drawer's DOM is at the end of `<body>`, not inside the `lg:hidden` div. | `DrawerContent` portals to `<body>`, so the `lg:hidden` wrapper never contains it. CSS can hide things, but it can't stop a component from mounting. |

### Stage 2: fixes

Apply in order and re-check the Profiler / Network tab after each one.

#### Fix 1: wrap `UtteranceRow` in `memo`

```tsx
export default memo(function UtteranceRow(...) { ... });
```

**Observe:** every row *still* re-renders, but the Profiler's reason changes to **"props changed: isSelected"**.

`memo` skips a re-render only if every prop is equal (`===`) to last time. `isSelected` is a new function on every `TranscriptViewer` render, so the comparison always fails. `memo` alone does nothing here.

#### Fix 2: make the callback stable with `useCallback`

```tsx
const isSelected = useCallback(
  (id: string) => router.push(`?u=${id}`, { scroll: false }),
  [router],
);
```

**Observe:** rows stop re-rendering on click.

`useCallback` doesn't make the function run — it runs only when a row is clicked. It makes React hand back the *same* function on each render, so `memo`'s comparison passes. `router` is stable, so this function is effectively created once. `useCallback` only pays off because the rows are memoized; without `memo`, every row re-renders regardless.

Rows still get the same `utterance` object across navigations because they come from `TranscriptViewer`'s `transcript` state, not straight from the (re-sent) server props.

#### Fix 3: write `?u=` with `pushState` instead of `router.push`

Next's native History API integration (see `node_modules/next/dist/docs/01-app/01-getting-started/04-linking-and-navigating.md`, "Native History API"): `window.history.pushState` / `replaceState` sync with `useSearchParams` and **don't** request anything from the server.

```tsx
// Module level — doesn't depend on anything in the component, so it's the
// same function forever and needs no useCallback.
function selectUtterance(id: string) {
  window.history.pushState(null, "", `?u=${id}`);
}

function clearSelection() {
  window.history.pushState(null, "", window.location.pathname);
}
```

Pass `selectUtterance` to the rows and use `clearSelection` as `close` in `AnnotationSlot`. Remove the `useCallback` from Fix 2 — it's no longer needed.

**Observe:** no `_rsc` request on click; the URL and panel update instantly; Back still closes the panel.

Rule of thumb: use `router.push` when the server's output depends on the URL change (a different page, or a page that reads `searchParams`). Use `pushState` when only client state does.

#### Fix 4: move the whole row into `UtteranceRow`; rename props

- Move the speaker/avatar/timestamp header into `UtteranceRow`, so `memo` covers the entire row — otherwise that part still re-renders on every click.
- Rename the callback prop `isSelected` → `onSelect`, and add an `isSelected: boolean` prop for the selected-line highlight.
- Pass the row its own annotations from `annotationsByUtterance` (same array reference across renders) instead of `isAnnotated={false}`.

```tsx
<UtteranceRow
  utterance={u}
  annotations={annotationsByUtterance.get(u.id)}
  isSelected={u.id === selectedId}
  onSelect={selectUtterance}
/>
```

**Observe:** a click re-renders exactly two rows — the previously selected one and the newly selected one (their `isSelected` flipped).

Toggle-to-close belongs inside the row, which already knows `isSelected`:

```tsx
onClick={() => (isSelected ? onClose() : onSelect(utterance.id))}
```

Don't make `onSelect` read `selectedId` from `TranscriptViewer` — it would need `selectedId` as a dependency, become a new function on every selection, and re-render all rows again.

After a write, `router.refresh()` produces a new `annotations` array and rebuilds the map, so every row gets new props once. Fine for occasional writes.

#### Fix 5: mount only one container with `useMediaQuery`

Tailwind's `hidden` / `lg:hidden` compile to CSS media queries, which can hide things but can't decide what to mount. JS needs its own read of the breakpoint: `window.matchMedia` evaluates a media query from JS, and its `change` event fires only when the result flips (crossing the breakpoint), not on every resize.

```ts
// lib/use-media-query.ts
import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches, // browser
    () => false, // server render: assume mobile
  );
}
```

```tsx
// AnnotationSlot
const isDesktop = useMediaQuery("(min-width: 1024px)");
const selectedId = searchParams.get("u");

if (!selectedId) return isDesktop ? <EpisodeToc /> : null;

const panel = <AnnotationPanel utteranceId={selectedId} onClose={clearSelection} /* ... */ />;

return isDesktop ? (
  <div data-annotation-open className="sticky top-16">{panel}</div>
) : (
  <Drawer open onOpenChange={(open) => !open && clearSelection()}>
    <DrawerContent>{panel}</DrawerContent>
  </Drawer>
);
```

Put `hidden lg:block` back on the `<aside>` in `page.tsx`. The drawer still shows on mobile even though the aside is hidden, because `DrawerContent` portals to `<body>` — the same portal behavior that caused the Stage 1 bug, now working in our favor.

**Observe:** on desktop only the side panel opens; on mobile only the drawer. Resize across 1024px with a line selected and it swaps containers.

- **Keep the query in sync with Tailwind's `lg` (1024px / 64rem)**, or there's a band of widths where the grid is in desktop mode but the drawer opens (or vice versa).
- The server value (`false`) only matters on first paint. A shared `?u=` link may briefly assume mobile — acceptable.

See `optimizations.md` for more on render vs. commit and why stable references are what make `React.memo` work.

## Implementation checklist

**Auth**
1. [ ] Enable anonymous sign-ins; enable CAPTCHA (Turnstile) in Supabase; check the anonymous sign-in rate limit.
2. [ ] Add `@supabase/ssr`; browser + server clients; session refresh in `proxy.ts`.
3. [ ] Turnstile widget component; lazy `signInAnonymously` with the captcha token.

**Database**
4. [ ] Migration: `profiles` + signup trigger + rename policy.
5. [ ] Migration: `annotations` + indexes + triggers + column grants + RLS.
6. [ ] Migration: `annotation_reports` + grants + RLS + auto-hide trigger.
7. [ ] Test RLS as a logged-out visitor, as the author, as another anonymous user, and as a banned user (insert, edit, delete, read hidden, rename, report → auto-hide).

**Frontend — Stage 1 (naive)**
8. [ ] `Profile` / `Annotation` types.
9. [ ] Fetch annotations + current user in the episode page.
10. [x] `UtteranceRow` extracted (text only, no `memo` applied); `router.push` on click.
11. [ ] `AnnotationSlot` rendering both containers, hidden with CSS; `AnnotationPanel` (list only is enough to start).
12. [ ] Observe the three mistakes (slow click, all rows re-render, drawer on desktop).

**Frontend — Stage 2 (fixes)**
13. [ ] Fix 1: `memo` → observe "props changed: isSelected".
14. [ ] Fix 2: `useCallback` → observe rows skipping.
15. [ ] Fix 3: `pushState` → observe no `_rsc` request.
16. [ ] Fix 4: whole row in `UtteranceRow`; `onSelect` / `isSelected` props; per-row annotations → observe two rows re-rendering.
17. [ ] Fix 5: `useMediaQuery`; `hidden lg:block` back on the aside → observe one container per breakpoint.

**Frontend — finish**
18. [ ] `AnnotationPanel`: compose, edit, delete, report, CAPTCHA-then-sign-in state, change display name.
19. [ ] Widen the column with `has-[[data-annotation-open]]`.
20. [ ] `?u=` on load: scroll the utterance into view.
21. [ ] Keyboard access; mobile keyboard + drawer check (including the CAPTCHA widget).

**Ops**
22. [ ] Anonymous-user cleanup query (manual or `pg_cron`).

## Corrections

Corrections fit the same system: `kind = 'correction'` on an annotation, rendered with a distinct tag. They never change the transcript — high-signal corrections are a to-do list for a manual cleanup pass.

Most transcript errors (see `../corrections.md`) are wrong speaker labels. To test demand before building more correction UI, add a one-tap "wrong speaker?" button per line. It uses the same lazy anonymous sign-in (CAPTCHA on first use), and the unique constraint allows one flag per account per line. Since accounts are cheap, treat flag counts as a rough signal, not a vote:

```sql
create table public.correction_flags (
  id            uuid primary key default gen_random_uuid(),
  utterance_id  uuid not null references public.utterances (id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind          text not null default 'wrong_speaker' check (kind in ('wrong_speaker')),
  created_at    timestamptz not null default now(),
  unique (utterance_id, user_id, kind) -- one flag per user per line
);

create index correction_flags_user_id_idx on public.correction_flags (user_id);

alter table public.correction_flags enable row level security;

revoke insert, update on public.correction_flags from anon, authenticated;
grant insert (utterance_id, kind) on public.correction_flags to authenticated;

create policy "flag as self"
  on public.correction_flags for insert
  to authenticated
  with check (user_id = (select auth.uid()));
```

Review:

```sql
select u.episode_id, u.id, u.speaker, u.text, count(*) as flags
from public.correction_flags f
join public.utterances u on u.id = f.utterance_id
group by u.id
order by flags desc;
```

## Future

- **Optional permanent accounts:** let anonymous users link an OAuth identity (Google, Discord, or Reddit via a custom OAuth2 provider) or an email. Supabase keeps the same user `id`, so their annotations, edits, and name carry over to new devices. This also makes bans meaningful for those accounts.
- **Voting:** `annotation_votes (annotation_id, user_id, value in (1, -1))`, unique on `(annotation_id, user_id)`, with a cached `score` on `annotations`; sort by score and auto-collapse heavily downvoted notes.
- **Multi-utterance spans:** `annotation_utterances (annotation_id, utterance_id)` join table, backfilled from `annotations.utterance_id`.
- **Phrase-level highlights:** `char_start` / `char_end`. Needs overlap handling; `quoted_text` helps re-anchor if text changes.
- **Markdown in bodies**, with a sanitizing renderer.
