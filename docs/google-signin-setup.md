# Google Sign-In Setup Guide (Testing Mode)

This guide covers configuring Google OpenID Connect (Authorization Code Flow with PKCE `S256`, `state`, `nonce`, and JWKS ID token verification) for the deployed Vercel frontend (`https://smart-recruitment-ats-backend-five.vercel.app`) and Render backend (`https://smart-recruitment-ats-api.onrender.com`).

Note: Leave Google environment variables unset if you want to keep Google sign-in hidden and disabled (`404`).

## 1. Google Cloud Console Click Steps (Testing Mode)

1. Open Google Cloud Console (`https://console.cloud.google.com/`), select or create a dedicated project for this demo, and navigate to **APIs & Services -> OAuth consent screen**.
2. Choose **External** user type (for general personal `@gmail.com` test accounts) and click **Create**.
3. Fill in the required consent screen fields:
   - App name: `Smart Recruitment ATS`
   - User support email: your Google account email
   - Developer contact email: your Google account email
   - Click **Save and Continue**.
4. On **Scopes**, click **Add or Remove Scopes**, select only the three OpenID Connect scopes:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - Click **Update**, then **Save and Continue**. Do not add Drive, Gmail, or Calendar scopes.
5. On **Test users**, leave **Publishing status** as **Testing**, click **Add users**, add your own Google account email address (and any up to 100 explicit test accounts), and click **Save and Continue**.
6. Go to **APIs & Services -> Credentials**, click **Create Credentials -> OAuth client ID**.
7. Set **Application type** to **Web application** and **Name** to `Smart Recruitment ATS Web`.
8. Under **Authorized JavaScript origins**, add:
   - `https://smart-recruitment-ats-backend-five.vercel.app`
9. Under **Authorized redirect URIs**, add the exact Vercel rewrite callback URI:
   - `https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback`
   *(Do not register the raw `.onrender.com` origin; Vercel proxies `/api/*` so session cookies stay first-party.)*
10. Click **Create** and copy the generated Client ID and Client Secret into your secret manager or Render environment settings (never commit them to git).

## 2. Render Environment Variables (Names Only)

Configure these environment variable names on the Render Web Service (`Dashboard -> Service -> Environment`):

- `PUBLIC_URL`: set to `https://smart-recruitment-ats-backend-five.vercel.app`
- `ALLOWED_ORIGINS`: include `https://smart-recruitment-ats-backend-five.vercel.app`
- `GOOGLE_CLIENT_ID`: Google OAuth 2.0 Web Client ID
- `GOOGLE_CLIENT_SECRET`: Google OAuth 2.0 Web Client Secret
- `GOOGLE_CALLBACK_URL` *(optional override)*: defaults automatically to `${PUBLIC_URL}/api/auth/google/callback` when left unset

## 3. Security Behavior Summary

- **Authorization & Token Verification:** Authorization requests use PKCE `S256`, a session-bound `state`, a session-bound `nonce`, and minimal `openid email profile` scopes. On callback, the API verifies the ID token's `RS256`/`ES256` signature against Google's published JWKS (`https://www.googleapis.com/oauth2/v3/certs`), checks `iss`, `aud`, `exp`, `nonce`, and requires `email_verified === true`.
- **Safe Account Linking & Takeover Defense:** Existing local accounts are linked only if their local email address is already verified (`emailVerifiedAt` non-null). Unverified local accounts are refused (`google_unverified_local`) so an attacker who pre-registers an unverified password account cannot hijack a future Google sign-in. Brand-new Google accounts receive only the `CANDIDATE` role, and deleting a candidate account clears `googleSub`.
- **Cookies, Open Redirects & Rate Limits:** Session cookies stay first-party through the Vercel `/api/*` rewrite (`httpOnly`, `SameSite=Lax`, `Secure` in production) and rotate on callback (`req.session.regenerate`). Optional `returnTo` targets are restricted to allowlisted relative role paths, and both endpoints apply rate limiting.

## 4. Manual Live Test Checklist

1. **Button Hidden Until Configured:** Before setting `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, confirm `https://smart-recruitment-ats-backend-five.vercel.app/login` does not show `"Continue with Google"` and `GET /api/auth/google` returns `404`.
2. **Sign-In Happy Path (Testing Account):** After configuring the Render variables and waiting for redeploy, click `"Continue with Google"` on `/login`, complete Google consent with your allowlisted test Gmail account, and confirm you land on `/candidate` with an active session after page reload.
3. **Consent Denied:** Restart from `/login`, click `"Continue with Google"`, click **Cancel** on Google's consent screen, and verify `/login?oauth_error=google_access_denied` renders the translated notice in English and Hindi.
4. **Role Isolation & Account Deletion:** Confirm a brand-new Google account has Candidate access only (cannot open `/hr` or `/admin`), and confirm deleting the candidate account from `/candidate/profile` works cleanly and removes the `googleSub` link.
5. **Cleanup After Testing (Optional):** Clear `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on Render afterwards if you want the live public demo to revert to password-only seeded access.
