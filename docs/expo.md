# Expo booth

How the banner QR, guest accounts and the admin dashboard fit together at an
event. The technical side is in `architecture.md` (Expo guests, Funnel events and
the admin overview).

## Before the event

- Print `assets/banner-print.pdf`. If you use an illustrated Nano Banana version
  instead, paste the real `assets/qr.svg` over whatever QR the image model drew
  (`assets/prompt.md` has the steps), then scan the printed proof with an iPhone and
  an Android phone before the full run.
- The QR opens `https://jughd.vanafast.com:2087/expo`. The app is served on 2087
  because another service owns 443 on that server, so keep 2087 working for as long
  as the banner is in use.
- For more than one banner or booth, give each its own QR with `/expo?src=<name>`
  (lowercase letters, digits and dashes, up to 32). The admin dashboard filters by
  that name. The current QR has no `src`, so its guests show up as `expo`.
- On the booth laptop, sign in with an account listed in `ADMIN_USERNAMES` and open
  `/admin`. Signing in replaces any guest session that browser had.

## Test data

Guests made while testing count on the dashboard. There is no delete button: remove
them in SQL in FK order (`SessionMinute`, `PostureAlert`, `MonitoringSession`,
`Baseline`, `AuthSession`, `PushSubscription`, then `User`), and their
`FunnelEvent` rows by `visitorId`, since events have no FK to `User`. Take a
backup first.

## Further development

Not built yet, roughly in order of usefulness after the first event:

- A guest who clears cookies or switches phones loses the account, and when the
  120 h run out there is no way forward. Converting a guest into a registered
  account (email and password on the same `User` row) would keep their sessions
  and history.
- Nothing deletes old guests or events. Add a scheduled job that removes inactive
  guests and `FunnelEvent` rows after a set number of months, and say so in the
  privacy copy.
- Export the guest table and the events as CSV, for analysis outside the
  dashboard.
- The device table shows model load time and fps. The time from `engine_ready` to
  the first calibration, per device class, would show where guests wait too long
  before monitoring starts.
- Once guests come back over weeks, a view by sign-up day (still active on day 1,
  day 7) would say more than the single "returned" step.
- Guest sign-ups are limited per `req.ip`, which behind Caddy is the proxy, so all
  booths share one 30-a-minute bucket. Key on `CF-Connecting-IP` if several busy
  booths run at once.
- A Cloudflare Origin Rule, or freeing 443 on the server, would let the QR drop
  `:2087`.
- `ADMIN_USERNAMES` grants access, but there is no password reset or user
  management, so a lost admin password needs a database edit.
