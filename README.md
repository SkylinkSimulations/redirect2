# SkyLink Vercel Proxy (JS Only)

This version avoids the runtime/version error by using a plain Node.js function (no TypeScript, no custom runtime).

## Deploy
1) Create a GitHub repo and upload these files (keep the `api/` folder).
2) Go to https://vercel.com/new → Import the repo → Deploy.
3) Use the `.vercel.app` URL in TikTok.

If you previously had `api/proxy.ts` in your repo, **delete it** to avoid the
"conflicting paths" error.
