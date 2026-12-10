# Portfolio — Benjamín Cestac

Personal portfolio built with Angular 21 and a serverless contact endpoint powered by Resend, deployable on **Vercel** or **AWS Amplify Hosting + HTTP API Gateway v2 + Lambda**.

## Requirements

- **Node.js**: compatible with Angular 21 (`^20.19.0 || ^22.12.0 || >=24.0.0`, recommended **Node 22 LTS**).

## Local Development

```bash
npm ci --legacy-peer-deps
```

Create a `.env.local` file in the project root (ignored by git) based on `.env.example`:

```env
RESEND_API_KEY=your_resend_api_key
CONTACT_FROM=Portfolio <onboarding@resend.dev>
CONTACT_TO=bcestac12@gmail.com
```

Run both the local `/api/contact` server (port `3001`) and the Angular dev server:

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev:api
npx ng serve
```

Angular proxies `/api/*` requests to `http://127.0.0.1:3001` via `proxy.conf.json`. When `PUBLIC_CONTACT_API_URL` is unset, the frontend defaults to `/api/contact`.

## Tests & Local Verification

```bash
# Angular / Vitest unit tests
npm test -- --watch=false

# Contact API, AWS Lambda adapter, SAM template, and build config tests
npm run test:api

# Production frontend build (dist/portfolio/browser)
npm run build

# Local esbuild verification of the AWS Lambda bundle (dist/aws-lambda/contact-lambda.js)
npm run build:aws
```

API and adapter test suites live under `tests/` (outside `api/`) so Vercel only deploys `api/contact.ts` as a serverless function.

## Rate Limiting Scope

- `api/contact.ts` enforces a bounded, per-instance in-memory rate limit (`5` requests per `10` minutes per IP, capped at `500` active buckets). Unexpired buckets are never evicted early; under full saturation, new untracked IPs receive `429` with `Retry-After` until the earliest active bucket expires.
- Because serverless platforms run multiple warm instances, this in-memory limiter is **per-instance**. On **AWS**, shared cross-instance protection is additionally configured at the HTTP API Gateway stage via `DefaultRouteSettings` (`ThrottlingRateLimit` and `ThrottlingBurstLimit`). On **Vercel**, add an external/edge store or WAF rate limit if strict global enforcement across instances is needed.

## Deployment on Vercel (Contact Form / Resend)

1. `vercel.json` builds the static site (`npm run build`, output `dist/portfolio/browser`) and Vercel deploys `api/contact.ts` at `/api/contact`.
2. In Vercel, open **Project → Settings → Environment Variables** and configure:
   - `RESEND_API_KEY` *(required)* — your Resend API key. Never expose it to the browser or commit it to git.
   - `CONTACT_FROM` *(optional)* — sender address, defaults to `Portfolio <onboarding@resend.dev>`.
   - `CONTACT_TO` *(optional)* — recipient email address, defaults to `bcestac12@gmail.com`.
3. **Custom domain in Resend**: the default `onboarding@resend.dev` sender only delivers to the email address of the Resend account owner. To send from your own domain (or deliver to any other address), verify a domain in the Resend dashboard and set `CONTACT_FROM` (for example, `Portfolio <contact@yourdomain.com>`).
4. Leave `PUBLIC_CONTACT_API_URL` unset on Vercel so the form uses `/api/contact`.
5. Redeploy after adding or updating environment variables.

## Deployment on AWS (Amplify Hosting + HTTP API Gateway v2 + Lambda)

The AWS deployment splits into two clean pieces:

- **Backend (`aws/template.yaml` + `aws/contact-lambda.ts`)**: AWS SAM template provisioning an HTTP API Gateway v2 (`POST /api/contact`) backed by a Node.js 22 Lambda bundled with `esbuild` that reuses `api/contact.ts` and reads the trusted client IP from `requestContext.http.sourceIp`.
- **Frontend (`amplify.yml`)**: Static Angular 21 build hosted on AWS Amplify Hosting, pointing at the API Gateway endpoint via the public build-time variable `PUBLIC_CONTACT_API_URL`.

### 1. Store the Resend API Key in AWS Secrets Manager

Keep `RESEND_API_KEY` strictly server-side in AWS Secrets Manager (never in Amplify environment variables or browser assets):

```bash
aws secretsmanager create-secret \
  --name portfolio/resend-api-key \
  --secret-string '{"RESEND_API_KEY":"re_your_real_key_here"}'
```

> **Rotation note**: `aws/template.yaml` injects `RESEND_API_KEY` using a CloudFormation Secrets Manager dynamic reference (`{{resolve:secretsmanager:...}}`). If you rotate the secret in Secrets Manager, re-deploy the SAM stack so Lambda picks up the updated value.

### 2. Build & Provision the Backend with AWS SAM

Build the standalone Lambda bundle into `dist/aws-lambda/` first (using the lockfile-pinned `esbuild` devDependency, without reinstalling Angular packages), then deploy `aws/template.yaml` directly (`CodeUri: ../dist/aws-lambda`):

```bash
npm ci --legacy-peer-deps
npm run build:aws
sam deploy --guided --template-file aws/template.yaml
```

Key parameters:

- `AllowedOrigins`: comma-separated exact HTTPS origins allowed by HTTP API CORS (for example `https://yourdomain.com,https://main.<app-id>.amplifyapp.com`). Avoid `*` or `https://*` in production.
- `ResendSecretId`: Secrets Manager secret name or ARN (for example `portfolio/resend-api-key`).
- `ResendSecretJsonKey`: JSON key inside the secret string (defaults to `RESEND_API_KEY`).
- `ContactFrom` / `ContactTo`: sender and recipient email addresses.
- `ThrottlingRateLimit` / `ThrottlingBurstLimit`: shared API Gateway stage throttling defaults (`5` req/s, `10` burst).

After `sam deploy` completes, copy the **`ContactApiUrl`** stack output:

```text
https://<api-id>.execute-api.<region>.amazonaws.com/api/contact
```

### 3. Configure AWS Amplify Hosting

`amplify.yml` at the repository root defines the reproducible build:

- **Node version**: Node 22 (`nvm use 22 || (nvm install 22 && nvm use 22)`)
- **Install command**: `npm ci --legacy-peer-deps`
- **Build command**: `npm run build`
- **Artifact output directory**: `dist/portfolio/browser`

If your Amplify Console app uses a custom `amplify.jsonc` / console build specification instead of reading `amplify.yml`, configure the exact same fields:

- `preBuild` / install: Node 22 + `npm ci --legacy-peer-deps`
- `build`: `npm run build`
- `baseDirectory` / output: `dist/portfolio/browser`

In **Amplify Console → Hosting → Environment variables**, set:

- `PUBLIC_CONTACT_API_URL` = the `ContactApiUrl` output from step 2 (public HTTPS URL only; never place `RESEND_API_KEY` in Amplify).

During `npm run build`, `scripts/inject-public-config.mjs` validates `PUBLIC_CONTACT_API_URL` and injects `<meta name="portfolio-contact-api-url" content="...">` into `dist/portfolio/browser/index.html` without generating versioned files in `src/`.

### 4. CORS Origins & Amplify Branch / PR Previews

- HTTP API Gateway handles CORS preflight `OPTIONS` requests automatically using `CorsConfiguration` in `aws/template.yaml`.
- Pass **exact, full HTTPS origins separated by commas** in `AllowedOrigins` (HTTP API v2 CORS documents exact origins and broad `https://*` prefixes, not app-scoped subdomain wildcards; avoid `*` / `https://*` in production):
  - **Production**: `https://yourdomain.com,https://main.<app-id>.amplifyapp.com`
  - **Branch deploys and PR previews**: append each active preview's full HTTPS origin to `AllowedOrigins` (for example `https://yourdomain.com,https://main.<app-id>.amplifyapp.com,https://staging.<app-id>.amplifyapp.com,https://pr-123.<app-id>.amplifyapp.com`), and configure `PUBLIC_CONTACT_API_URL` for those branches (or point preview branches to a staging API stack).
- Reference documentation:
  - [AWS SAM `HttpApiCorsConfiguration`](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-httpapi-httpapicorsconfiguration.html)
  - [Amazon API Gateway HTTP API CORS](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html)

### 5. Post-Deploy Verification

1. **CORS preflight check**:
   ```bash
   curl -i -X OPTIONS "$CONTACT_API_URL" \
     -H "Origin: https://yourdomain.com" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: Content-Type"
   ```
   Confirm `Access-Control-Allow-Origin` echoes your configured origin and `Access-Control-Allow-Methods` includes `POST`.
2. **Validation check (without sending email)**:
   ```bash
   curl -i -X POST "$CONTACT_API_URL" \
     -H "Origin: https://yourdomain.com" \
     -H "Content-Type: application/json" \
     -d '{"name":"","email":"bad","subject":"","message":""}'
   ```
   Confirm HTTP `400` with `Content-Type: application/json` and `{"error":"invalid_name"}`.
3. **Frontend sanity check**: open the deployed Amplify URL, verify the built HTML contains `<meta name="portfolio-contact-api-url" ...>` (and zero secrets in the bundle), and confirm the client only accepts `200` responses with JSON `{"ok":true}` (so an accidental SPA rewrite returning `index.html` is surfaced as an error with the mailto fallback rather than a false success).
