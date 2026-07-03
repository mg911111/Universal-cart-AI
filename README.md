This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Product-search safety

Keep live product discovery on SearchAPI with the cache and hard per-generation cap enabled:

```bash
PRODUCT_SEARCH_PROVIDER=searchapi
PRODUCT_SEARCH_MAX_LIVE_CALLS=2
PRODUCT_SEARCH_CACHE_FIRST=true
SERPAPI_CACHE_ONLY=true
```

Development SearchAPI results are stored in `.cache/searchapi-products.json`. Set `MOCK_PRODUCT_SEARCH=true` for fixture/seed-only validation with zero live provider calls.

For a clearly labeled portfolio fallback when live discovery is unavailable, set:

```bash
PORTFOLIO_DEMO_FALLBACK=true
NEXT_PUBLIC_PORTFOLIO_DEMO_FALLBACK=true
```

Demo picks use local product illustrations and store search pages; they are never presented as verified live listings.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
