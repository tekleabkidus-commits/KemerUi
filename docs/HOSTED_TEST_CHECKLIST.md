# KemerUi hosted test

## Current sign-in check

Sign in with email and password; an enrolled account must not receive an authenticator prompt while `CMS_MFA_ENABLED=false`. Verify browser reopening, two accounts in separate tabs, and that signing out one leaves the other signed in. The existing MFA enrollment/challenge step below is for an explicitly MFA-enabled test environment. See [Staff sign-in and account switching](SIGN_IN.md).

Start after engineering supplies the verified test origin and commit. Use the test account, synthetic names and licensed sample files only. Anyone able to reach a published URL may see its content.

1. Go to **/admin**, sign in and enroll an authenticator. Save recovery codes privately. Sign out and sign in again to confirm the challenge.
2. Create a test brand and a page. Change a text on the page, wait for Saved and reload. The change must still be there.
3. In **Images**, upload a PNG and wait for Ready. Use it in a module and check the preview. Try a short H.264 MP4 with matching WebVTT captions. Note the filename type, size and processing state if it fails.
4. Edit a module, change its layout, override a color, then reset it. Check mobile and desktop widths, keyboard navigation and a dialog. Try a linked shared module and an independent copy.
5. In **Library → Footers**, make a test footer and set it as the standard footer in **Settings → Look**. Try the standard footer, another footer and no footer on a page. Expect one, one and zero footers.
6. Press **View**. Visitors must still see the last version. Press **Publish**, then **Share**, allow the approved test website and paste the script there. Make another change and check that visitors do not see it before you publish. Try **Publish later** and check the time it goes live. Try **Versions → Show this version** and **Take offline**.

M21–M24 use manual data. M27 uses local overlays. Live connectors, native host and financial actions, third-party video and maps, email, event collection, form collection and external purge are off or unavailable. Do not send customer data, make payments or test on a customer site.

## Report an issue

Send the test commit, UTC time, browser/device, width, brand and page label, module and layout, draft or live context, steps, expected and actual results. Include the public test path, job or request ID and a redacted screenshot when helpful. Omit passwords, QR codes, tokens, private preview links, recovery codes, cookies, request bodies and personal data. For unexpected public access or data loss, stop that journey and report it immediately.

