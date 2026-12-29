const open = "https://developers.openai.com/api/docs/bots";
const google =
  "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers";
const claude =
  "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler";
const perplex = "https://docs.perplexity.ai/docs/resources/perplexity-crawlers";
function entry(
  provider: string,
  surface: string,
  purpose: "search" | "training" | "user" | "control",
  agent: string,
  docs_url: string,
) {
  return {
    provider,
    surface,
    purpose,
    agent,
    docs_url,
    reviewed_at: "2026-12-29",
    version: "v1",
    allowed_regions: [],
    supports_citations: false,
    supports_location: false,
    supports_submission: false,
    enabled: false,
    localAudit: purpose === "search",
  };
}
export const catalog = [
  entry("OpenAI", "ChatGPT Search", "search", "OAI-SearchBot", open),
  entry("OpenAI", "ChatGPT Search", "training", "GPTBot", open),
  entry("Google", "Google AI Overviews", "search", "Googlebot", google),
  entry(
    "Google",
    "Gemini",
    "control",
    "Google-Extended",
    "https://developers.google.com/crawling/docs/google-extended",
  ),
  entry("Perplexity", "Perplexity", "search", "PerplexityBot", perplex),
  entry("Perplexity", "Perplexity", "user", "Perplexity-User", perplex),
  entry("Anthropic", "Claude", "search", "Claude-SearchBot", claude),
  entry("Anthropic", "Claude", "training", "ClaudeBot", claude),
  entry("Anthropic", "Claude", "user", "Claude-User", claude),
  entry(
    "Microsoft",
    "Copilot",
    "search",
    "bingbot",
    "https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0",
  ),
];
export const agents = catalog.filter((i) => i.localAudit).map((i) => i.agent);
