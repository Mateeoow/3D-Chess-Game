# Noble 3D Chess

A fully playable 3D chess game built with Next.js, Three.js, and a standalone chess rules engine.

## Run locally

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Deploy on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import that repository.
3. Vercel detects Next.js automatically. Leave the build settings at their defaults, then click **Deploy**.

You can also deploy from this folder after signing in to Vercel:

```bash
npx vercel
```

The game is self-contained: it needs no database, API keys, or environment variables.
