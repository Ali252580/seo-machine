# SEO Machine

SEO Machine is an open-source SEO workspace built for Persian-speaking teams. It brings together Google rank tracking for Iran, search performance reporting, technical audits, and AI-assisted content planning and writing.

[Open SEO Machine](https://seo-machine-api-lyart.vercel.app/)

## Features

- **Google rank tracking.** Track desktop and mobile rankings in Iran and other supported markets. Run checks on demand or on a schedule, review ranking history, and export results to CSV or Google Sheets.
- **Search performance and reporting.** Connect Google Search Console and Google Analytics 4 to investigate page and query trends. Compare Search Console gains and losses, filter by country or URL pattern, and generate printable reports.
- **Keyword and competitor research.** Research keywords, save keyword lists, review competitors and backlinks, and see where a brand or its pages are cited in AI search results.
- **Technical SEO audits.** Crawl a site, review affected pages, and prioritize fixes by severity.
- **Content planning and writing.** Map topic clusters and pillar pages, find internal linking opportunities, and review competing pages. Use SAM, the built-in SEO assistant, to research and draft articles or site pages, then send reviewed drafts to WordPress.
- **Project recommendations.** Use Search Console, GA4, and rank tracking data where available to identify opportunities and turn them into prioritized actions.
- **Agent integrations.** Use the Model Context Protocol (MCP) to connect compatible AI agents to SEO tools. Reusable SEO skills support workflows such as keyword research and site audits.

## Setup

- [Local development](./docs/LOCAL_DEVELOPMENT.md) covers installation, environment variables, and database setup.
- [Docker](./docs/SELF_HOSTING_DOCKER.md) and [Cloudflare](./docs/SELF_HOSTING_CLOUDFLARE.md) are documented self-hosting options. See also the [Vercel rank tracking guide](./docs/rank-tracking-vercel.md).
- Configure the providers your workflows use. See the [DataForSEO](./docs/DATAFORSEO_API_KEY.md), [SerpApi](./docs/SERPAPI_API_KEY.md), [Google Search Console](./docs/SELF_HOSTING_GOOGLE_SEARCH_CONSOLE.md), and [Google Analytics 4](./docs/SELF_HOSTING_GOOGLE_ANALYTICS.md) setup guides.

## Contributing and license

See the [contribution guide](./docs/CONTRIBUTING.md) to report bugs or propose changes. SEO Machine builds on [OpenSEO](https://github.com/every-app/open-seo) and is available under the [MIT License](./LICENSE).
