# Portfolio — Benjamín Cestac

Personal portfolio built with Angular 21, deployed on Vercel with a serverless contact endpoint powered by Resend.

## Local Development

```bash
npm install --legacy-peer-deps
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

Angular proxies `/api/*` requests to `http://127.0.0.1:3001` via `proxy.conf.json`.

## Deployment on Vercel (Contact Form / Resend)

1. In Vercel, open **Project → Settings → Environment Variables** and configure:
   - `RESEND_API_KEY` *(required)* — your Resend API key. Never expose it to the browser or commit it to git.
   - `CONTACT_FROM` *(optional)* — sender address, defaults to `Portfolio <onboarding@resend.dev>`.
   - `CONTACT_TO` *(optional)* — recipient email address, defaults to `bcestac12@gmail.com`.
2. **Custom domain in Resend**: the default `onboarding@resend.dev` sender only delivers to the email address of the Resend account owner. To send from your own domain (or deliver to any other address), verify a domain in the Resend dashboard and set `CONTACT_FROM` (for example, `Portfolio <contact@yourdomain.com>`).
3. Redeploy after adding or updating environment variables.
