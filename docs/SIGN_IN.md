# Staff sign-in and account switching

## Current owner-requested policy

The authenticator requirement is temporarily paused. Staff still sign in with their email address and password. A retained Google Authenticator/TOTP enrollment does not cause a code prompt while the pause is active.

The deployment defaults are:

    CMS_MFA_ENABLED=false
    CMS_PERSISTENT_SIGN_IN=true
    SESSION_DRIVER=database

MFA secrets and recovery codes remain encrypted and unchanged. The standard management Session response continues to report `mfa_verified: false` for a password-only session; the application does not pretend that a factor was verified. To restore the previous factor policy later, explicitly set `CMS_MFA_ENABLED=true` and deploy through the normal configuration-cache process. Owners, Administrators, Publishers and enrolled staff will then receive the existing challenge again.

## Staying signed in

Successful password sessions use the existing revocable database session mechanism. Completed sessions marked for persistent sign-in are not removed by ordinary inactivity expiry or session garbage collection. The browser receives a persistent HttpOnly session cookie, renewed during use, so closing and reopening the browser does not by itself sign the user out.

This is an application policy, not a guarantee that a browser will retain cookies indefinitely. Clearing site cookies, private-browser cleanup or browser retention limits can require a new sign-in. Explicit logout, ending a device session, password changes/reset and access revocation still take effect. A separate remember-me token cannot recreate a revoked session.

Anonymous requests and incomplete MFA challenges retain normal session expiry. The persistent session mode uses the database session driver; retain the existing database and application key on deployment.

## Multiple accounts

Open **Switch account** in the Studio sidebar.

- **Add another account** opens a fresh sign-in context without logging out the current account.
- **Switch to [email]** changes the current tab to an already signed-in account.
- **Sign out of this account** ends only the selected session. Other account contexts and other devices remain signed in.

To work in two accounts side by side, open Studio in another tab, then use **Add another account** in that tab. Each tab keeps the account selected in its own address. Switching one tab does not change another tab's editor. The existing unsaved-change guard runs before deliberate account switches.

The browser remembers only display metadata for the account menu: account name, email, user ID and a non-secret context identifier. Passwords, session-cookie values and CSRF tokens are not stored in that list. Authentication still requires the selected context's valid HttpOnly cookie and database session. A stale menu entry opens sign-in for that context; it never falls back silently to another account.

## Account context for API and protected links

The default context retains the existing session cookie. Additional contexts use a UUID selector:

    /admin?_account=<context-uuid>
    X-Studio-Account: <context-uuid>

The query selector and optional header must agree when both are supplied. Malformed or conflicting selectors are rejected. The UUID selects a separate cookie namespace; it is not a user ID or an authentication credential.

Load the selected admin URL before taking the CSRF token from that document. API calls must retain the selected context and the corresponding `X-CSRF-TOKEN`. Login rotates that context's session and token; reload the selected admin document before subsequent mutations. The CMS client handles this navigation.

Plain browser requests also need context. The CMS carries it through private media, private preview links, copied preview URLs and protected exports. External API clients following a returned upload/preview URL must also attach `X-Studio-Account`, or append `_account` for native browser requests. Public pages, public embeds and external provider URLs remain unchanged.

## Deployment and verification

Apply additive migration `2026_12_26_000015_persistent_sign_in` with the normal deployment command. It adds a default-false session marker; it does not delete accounts, sessions, MFA enrollment, content or publication history. Retain the preceding migrations and do not change `APP_KEY`.

Test both password sign-in and the enabled-MFA policy. The automated regressions cover session persistence, context isolation, logout/revocation, invalid selectors, unchanged authorization and account switching. The Studio browser journey exercises two accounts in one browser, private images, independent reads/writes, the unsaved-change guard, cookie-only restoration and independent logout.

Production deployment status must be checked separately from a GitHub merge. Historical product acceptance evidence remains historical; this owner-requested policy change does not promote unrelated acceptance cases.

