# Resin Site

Resin's SvelteKit web app and API. This repo is the public web dashboard, the API surface used by iOS and the Chrome extension, and the source of the shared `/api/config` ecosystem configuration.

## Local Development

```sh
npm install
npm run dev
```

The app expects Supabase and server credentials in `.env.local`. Start from `.env.example`.

## Production

Deploy with the Vercel adapter already configured in `svelte.config.js`.

Required production environment variables:

- `PUBLIC_RESIN_APP_URL`
- `PUBLIC_SUPABASE_URL`
- `PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CREDENTIAL_ENCRYPTION_KEY` (at least 32 random characters)
- `DEEPSEEK_API_KEY`
- `RESIN_SYNC_KEY`
- `APPLE_IAP_APP_APPLE_ID` (numeric App Store ID; disables sandbox receipt acceptance by default)
- `RESIN_CHROME_EXTENSION_IDS` (comma-separated allowlist of production Chrome extension IDs)

Set `CREDENTIAL_ENCRYPTION_KEY` before rotating the Supabase service-role key. Existing encrypted credentials are read with the legacy key and re-encrypted automatically during normal use.

Set `APPLE_IAP_ALLOW_SANDBOX=1` only for a deliberate TestFlight validation window. Production transactions remain fail-closed until `APPLE_IAP_APP_APPLE_ID` is configured.

`/api/config` returns the shared production config consumed by web, iOS, and the Chrome extension. Keep `resin-config.json` aligned with the live domain and public Supabase project values.

## Verification

```sh
npm run check
npm run build
```
