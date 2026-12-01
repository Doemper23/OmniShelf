# Google and Apple sign-in

The app is ready for both: the buttons stay hidden until you list the provider in `EXPO_PUBLIC_AUTH_PROVIDERS`
(e.g. `google` or `apple,google`) and rebuild. Do the provider setup first, otherwise the buttons would fail.

Your Supabase project: `jxqtogzklrymgqvulsuc` → callback URL for every provider:

```
https://jxqtogzklrymgqvulsuc.supabase.co/auth/v1/callback
```

In Supabase → Authentication → **URL Configuration**, the Site URL and the redirect list must contain the app's
addresses (`https://omnishelf.pages.dev/**`, your custom domain `/**`, and `omnishelf://**` for the phone apps).

Accounts are matched by email: signing in with Google/Apple using the address of an existing password account
links to that account (Supabase's default for verified emails). Social-only users can add a password later under
Profile → Edit profile → Set a password.

## Google (free)

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project → **APIs & Services → OAuth consent screen**.
   User type *External*, app name *OmniShelf*, support email, authorised domains: `supabase.co` and your app domain.
   Scopes: `openid`, `email`, `profile`. **Publish the app** (otherwise only listed test users can sign in).
2. **Credentials → Create credentials → OAuth client ID → Web application.**
   - Authorised JavaScript origins: `https://omnishelf.pages.dev` (and your custom domain)
   - Authorised redirect URIs: the Supabase callback URL above
3. Supabase → **Authentication → Providers → Google**: enable, paste the Client ID and Client secret.
4. Set `EXPO_PUBLIC_AUTH_PROVIDERS=google` (see `.env.example`) and rebuild / redeploy.

On phones the app opens Google in the system browser (never an embedded web view, which Google blocks) and returns
through the `omnishelf://` link, so the same web client ID works for iOS and Android.

## Apple (needs the paid Apple Developer Program, 99 USD/year)

1. [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources) → **Identifiers → App IDs**:
   create `app.omnishelf` (the bundle id in `app.json`) with the *Sign in with Apple* capability.
2. **Identifiers → Services IDs**: create e.g. `app.omnishelf.web`, enable *Sign in with Apple* → Configure:
   - Domains: `jxqtogzklrymgqvulsuc.supabase.co`
   - Return URLs: the Supabase callback URL above
3. **Keys**: create a key with *Sign in with Apple* for the App ID; download the `.p8` (only once!) and note the
   **Key ID**. Your **Team ID** is under *Membership*. Keep the `.p8` out of git.
4. Generate the client secret (valid 180 days; Apple's limit is 6 months, so set a reminder):

   ```bash
   node scripts/apple-client-secret.mjs --team <TEAM_ID> --key <KEY_ID> --client app.omnishelf.web --p8 ./AuthKey_<KEY_ID>.p8
   ```
5. Supabase → **Authentication → Providers → Apple**: enable;
   - Client IDs: `app.omnishelf.web,app.omnishelf` (Services ID for the web, bundle id for the native iOS flow)
   - Secret Key: the generated token
6. Set `EXPO_PUBLIC_AUTH_PROVIDERS=apple,google` and rebuild. The native iOS button needs a development/production
   build (`eas build`); Expo Go cannot do Sign in with Apple.

Notes:
- **App Store rule 4.8:** an iOS app that offers Google sign-in must also offer Sign in with Apple, so enable both
  for the store build.
- Apple shares the user's name only on the very first sign-in, and may give a private relay address
  (`…@privaterelay.appleid.com`); both are handled (the name falls back to the email's first part).
- Rotating the secret: re-run step 4 and paste the new token; nothing else changes.
