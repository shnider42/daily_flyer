# Budgetboard

A DFE budgeting dashboard and financial-learning theme with its own money-field-guide identity, retaining Dayboard's functional navigation and Mayhem Managed's example/private-account pattern.

## Visual identity and rename

The December 11 visual refresh names the app **Budgetboard**. Forest surfaces, warm paper cash statements and citron actions establish a distinct visual identity. Space Grotesk supplies the headings and prominent figures; DM Sans supplies the readable interface and supporting text. The user's supplied compass, financial-journey and skyline image extends the field-guide theme. The original WebP is served locally; CSS reduces saturation, softens detail and blends it into the forest or parchment canvas with layered gradients. Phone crops favor the route and skyline. Solid cash cards and near-solid panels keep financial information readable. The available-before-payday calculation leads the overview, with checking and reserved amounts visible beside compact payday and monthly-plan summaries. Allocation legends, bill dates, goal progress and the three experience levels retain explicit text labels. The account page uses the same identity.

Both variable typefaces are self-hosted from pinned Fontsource packages. The build copies Latin and extended-Latin WOFF2 files plus their OFL licenses, preloads the two core faces, and versions font URLs with the rest of the assets. Font loading makes no third-party requests; fallback text remains visible while the files load.

Motion explains changes: views arrive in a short sequence, progress bars reveal their recorded values, and completed learning actions receive brief feedback. Money figures always display their actual values immediately. Animations respect the device's reduced-motion setting, avoid repeating during ordinary form input, and stop when the active workspace is cleared.

The branding update preserves the existing storage keys, `mb_budgets` table, JSON schema, build variables, branch and source directory. New exports use the Budgetboard filename; older exports remain importable.

## Shared cards and panels

All independent cards use the reusable `.card` shell: a full 1 px border, the shared corner radius and a **20 px inset on every side**. The same shell applies to headline statistics, lessons, scenarios, comparison cards, standalone goals and the account form. Surface colors can distinguish their purpose; individual cards must not override the shared padding or border geometry.

Use the exported `panel(title, subtitle, body, action = '', classes = '')` helper in `public/ui.mjs` for sections with a heading and body. It adds the `.card.panel` shell, an optional `.panel-head` and a `.panel-body`. The header and body have no padding of their own; their shared separation is **16 px**. An empty title omits the header, which is useful for a table-only panel. Titles, subtitles and modifier classes are escaped as plain text. Body and action arguments are trusted HTML assembled by application templates, which must escape any user content they include.

Do not introduce per-panel padding or border overrides. Put horizontally scrolling tables in an inner `.table-wrap` inside `.panel-body`, so the border and 20 px inset remain visible while the table scrolls. Compact goal content already inside a savings panel does not get another `.card` shell or a second inset. Overview and calendar bills use the same `billRows()` template and `.bill-list` / `.bill-row` container structure; they inherit the surrounding panel's spacing rather than adding view-specific padding.

## Production address

The primary address is **https://dfe-budgetboard.onrender.com/**. It deploys the same branch and account configuration as the original site. The old **https://dfe-moneyboard.onrender.com/** address stays available with a fixed link to the new host, so existing bookmarks and browser-saved examples remain usable. The new host is declared canonical.

Personal budgets remain in the same Supabase project and table; sign in with the same account at the new address. Browser-local examples, learning progress and preferences belong to their original hostname. To move a saved example, export it in Settings & data on the old host, then import it into the example at the new host and review the replacement confirmation. Select the display theme and experience again. No data, session, query string, recovery code or token fragment is automatically forwarded between hosts.

## Experience levels

- **Simple:** three headline numbers, one next step, a three-stage setup, plain-language lessons, editable bills and categories.
- **Moderate:** full overview with allocation and checking projection, category progress, bills, goals and contextual explanations.
- **Expert:** detailed budget table, explicit calculation assumptions, debt amortization detail, the same data and learning progress.

The level controls presentation only. It is a device preference, not a second budget or a measure of financial ability. The initial fictional example is Alex, age 23, at a clearly labeled December 11, 2026 snapshot. Income is $2,800 per month, $2,600 is assigned, and $200 is unassigned. The checking estimate is $420 minus $80 bills, $75 essentials, $25 transfers and a $200 cushion, leaving $40 before payday.

## Behavior and boundaries

- Monetary values are integer USD cents. Negative available cash and category overruns stay visible.
- The cash estimate reserves unpaid bills due on or before payday, including overdue bills. It does not count the future deposit as money available now.
- Recording spending, bills and goal transfers requires choosing whether the checking snapshot already includes that entry. Daily spending and transfers consume an existing reserve only when the person selects that treatment.
- Categories assigned to calendar bills are recorded through the bill flow. A bill payment is idempotent.
- Goal transfers require an explicit savings-category selection. Projections assume constant contributions and no growth or withdrawals.
- Debt comparisons use fixed APR and rounded monthly interest, with no fees or new purchases. Actual card calculations can differ. The 600-month limit is explicit.
- Changing the snapshot into a later month requires confirmation. It carries forward category plans, resets monthly recorded totals, and preserves goals, learning and historical activity. Bill occurrences keep their exact dates and must be reviewed for the new month.
- Five lessons and four fictional scenarios have source links to CFPB material. XP rewards unique learning actions, first planning milestones and weekly reviews. Missed days and wealth levels never remove or determine points.
- This first release uses manual entries. It has no bank integration, transaction execution, investment recommendations or automatic recurring-bill creation.

## Accounts and storage

Budgetboard uses the existing DFE/Mayhem Managed Supabase account service, project `yogviezrkcpkdibcrarg`. Existing Mayhem Managed credentials can sign in. Personal documents live in the separate `public.mb_budgets` table; Budgetboard does not read Mayhem client workspaces.

The example and display preferences use separate browser-local keys. Personal budgets live in memory while open, with account sessions held in tab session storage. Only the temporary email-flow PKCE verifier crosses tabs. Logout and account changes erase private DOM content and drafts. A pending save, import, deletion or obsolete auth event cannot switch the current workspace.

Database ownership comes from `auth.uid()`. Row-level access requires the current owner, a server-verified email and a nonanonymous identity. Clients can write only the document. PostgreSQL manages revisions and timestamps. Save/delete calls compare revisions to prevent silently replacing another session's work.

The migration in `supabase/migrations` creates only Budgetboard's table and private helper functions. It does not modify `mm_workspaces`. JSON exports include budget and learning content, never sign-in credentials. Deleting the budget leaves the shared account in place.

### Email callback setup

**Current production status:** existing-account sign-in and the fictional example are available. New-account confirmation and password-recovery emails are pending operator setup. Their forms explain that state and disable submission; the application also blocks the email requests before calling Supabase. The build flag `MONEYBOARD_EMAIL_CALLBACKS_READY` defaults to `false`.

The existing project's Auth redirect allowlist must contain this exact production URL before email confirmation and recovery can return directly here:

```
https://dfe-budgetboard.onrender.com/
```

Preserve the existing Mayhem Managed Site URL and redirect entries. Add Budgetboard as an additional redirect, without a wildcard. The app requests the current origin and path as its callback. Do not send callback links to localhost in production. Email delivery and confirmation/recovery must also be checked with an actual user inbox; local tests do not prove email delivery.

After the redirect allowlist is configured, set `MONEYBOARD_EMAIL_CALLBACKS_READY=true` on the Budgetboard Render service and redeploy. Verify confirmation and recovery through an actual inbox before declaring those flows operational. Leave the flag false while setup is incomplete; ordinary password sign-in does not depend on it.

## Build and deployment

From the repository root:

```sh
node apps/moneyboard/build.mjs
```

The build installs the pinned app lockfile, serves the Supabase SDK and fonts locally, runs the model/auth/database/motion tests, versions local assets and writes `apps/moneyboard/dist`. It requires these production variables:

```
MONEYBOARD_SUPABASE_URL
MONEYBOARD_SUPABASE_PUBLISHABLE_KEY
MONEYBOARD_EMAIL_CALLBACKS_READY=false
```

Only a modern publishable key is accepted. Never provide a secret or service-role key. Local builds can omit both variables to exercise the example without account access.

Render static sites `dfe-budgetboard` (primary) and `dfe-moneyboard` (legacy): branch `feat/moneyboard`, build command `node apps/moneyboard/build.mjs`, publish path `apps/moneyboard/dist`. No new paid compute or database is required for this theme.

## Verification

The build runs tests for cents arithmetic, budget validation, negative cash, bill idempotency, explicit snapshot/reserve treatment, goal/debt edge cases, unique XP, private owner isolation, unverified/anonymous rejection, managed-column restrictions and optimistic concurrency. Lifecycle tests cover private DOM erasure, obsolete auth events, delayed saves/deletes/imports, recovery-marker cleanup, and the email-setup gate while existing-account sign-in remains available.

Browser checks cover the three levels, learning/scenario actions, spending/bill/goal entry, monthly rollover, and responsive layouts at 1440, 414 and 390 CSS pixels. The detailed budget table scrolls inside its container on small screens. Learning sources and their assumptions are shown inside the app.
