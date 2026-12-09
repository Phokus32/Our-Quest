# Our Quest V5 • The Verdant Vale

Private, local-data playtest. Production remains on its original branch and schema. The GitHub source includes the cloud integration. The private build deliberately omits config.js and the Supabase client and uses a separate browser storage key. Never import a production backup into the playtest.

## Audit and rollback

The starting app is V3.6.10 at 2696981b6dfdc605ef63d3a1dbdc24be1846023e. The rollback/pre-v5-2696981 branch preserves that exact code. The two application tables were copied and compared in a restricted schema in the same database. This is a point-in-time safety copy, not disaster recovery. Before production promotion take another verified backup. Roll back code independently of data. If recovery is needed, reconcile all later revisions before restoring any records. Never run the original schema initializer against the existing game.

## What's playable

- Seven illustrated map destinations with zoom, scrolling and direct navigation. Shared forest and gold theme and compact lists. Some inherited editors retain their original layouts.
- One hundred individual PNGs with search, favorites, recent selections and legacy sheets. Desktop Icon Publisher stages PNG, folder and ZIP imports into a local checkout. Synchronizing a new catalog to other devices requires a separate commit and release.
- Goal overview with next waypoint, distance, weight log and access to original milestone approvals and history.
- Conversation search, quoted replies, photo attachments, per-player session drafts and device-local unread markers. No cross-device receipts. The inherited cloud path still saves the full shared document for messages.
- Eight skill paths, titles, 160 milestone definitions and daily, weekly and partner challenges from the earlier preview.
- The playtest awards one gold per eight accumulated XP. XP thresholds, reward costs and existing balances in production are unchanged. This is a trial, not a retroactive conversion. Review bonus and claim income alongside task income before promoting it.
- Versioned app shell, cached world illustration, lazy individual icons, revision polling, and a check for pending edits after asynchronous downloads. Full-document non-task saves and embedded photo costs remain.

## Verification and boundaries

Build into a new, empty directory with python build-playtest.py OUTPUT. Serve over HTTPS or localhost. Switch between the sample characters in one browser. Browser checks covered startup, map zoom and fit, all destinations, switching characters, messages and quoted replies, a task paying 25 XP and 3 gold, and progress counters. No real phone or two-device tests were performed.

Run python regression.py to generate a rollback-only Postgres fixture. It substitutes a synthetic member lookup, uses its own schema and exercises the candidate task function and notification trigger. Payout, duplicate claim, stale revision, goal and partner preservation, and notification deduplication passed. This does not exercise production identity, access policies or concurrent devices.

## Remaining release gates

Push is inactive. The candidate service worker, preferences, inbox, SQL and dispatcher are included for integration testing. V4_INSTALL.md is historical setup guidance. Do not run the bundled SQL or enable a schedule on the live game as part of a playtest. Configure trusted push credentials in a separate approved test environment, verify quiet hours, unsubscribe, device delivery and badge clearing on installed iPhone and Android apps, and confirm usage costs. Verify authenticated saves, concurrency, role boundaries, batch editing, claimed rewards, icon publishing and history before production. The current shared-state economy still relies on client-side claim checks. A full security review and production promotion remain open.
