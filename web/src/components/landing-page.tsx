import { GradientText, Squares } from "../react-bits";
/**
 * Canonical marketing landing page.
 *
 * The page uses a soft cream canvas, restrained hairline surfaces, charcoal
 * type, and a single orange emphasis moment around the MCP section.
 */

import { type ReactNode } from "react";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { ProductHuntLaurel } from "@/components/product-hunt-laurel";
import { SiteFooter } from "@/components/site-footer";
import { featurePages } from "@/lib/feature-pages";
import { appUrl } from "@/lib/app-url";
import "./landing-page.css";

const SIGNUP_URL = appUrl("/sign-up");
const PRODUCT_HUNT_URL =
  "https://www.producthunt.com/products/openseo?launch=openseo";
const GITHUB_URL = "https://github.com/every-app/open-seo";
const DISCORD_URL = "https://discord.gg/c9uGs3cFXr";

type Testimonial = {
  quote: string;
  name: string;
  initial: string;
  handle: string;
  href: string;
  network: "x" | "linkedin" | "web";
  avatarSrc?: string;
};

const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      "All of the value, none of the bloat. OpenSEO is a no-brainer compared to the expensive alternatives!",
    name: "Fed",
    initial: "F",
    handle: "@foliofed",
    href: "https://x.com/foliofed",
    network: "x",
    avatarSrc: "/avatars/fed-avatar.jpg",
  },
  {
    quote:
      "I've been using OpenSEO for the past 3 months, Ben keeps launching features to make it the best. I use it every day to find where my competitors are ranking.",
    name: "Samik",
    initial: "S",
    handle: "Subclip",
    href: "https://www.subclip.app/",
    network: "web",
    avatarSrc: "/avatars/samik-avatar.jpg",
  },
  {
    quote:
      "It's so straightforward and incredibly easy to get started. OpenSEO gives you the complete setup, stripped of all the fluff that you get elsewhere.",
    name: "Tom Raine",
    initial: "T",
    handle: "LinkedIn",
    href: "https://www.linkedin.com/in/tom-raine-hk/",
    network: "linkedin",
    avatarSrc: "/avatars/tom-avatar.jpeg",
  },
];

// ─── Icons (inline SVG only, per project convention) ─────────────────

type IconProps = { size?: number; className?: string };

function strokeProps(size: number, className?: string) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
}

function IconArrowRight({ size = 16, className }: IconProps) {
  return (
    <svg {...strokeProps(size, className)}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function IconGithub({ size = 16, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function IconX({ size = 14, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.66l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function IconLinkedIn({ size = 14, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.07 2.07 0 110-4.14 2.07 2.07 0 010 4.14zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.22.79 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

function IconLink({ size = 14, className }: IconProps) {
  return (
    <svg {...strokeProps(size, className)}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function IconDiscord({ size = 18, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

// ─── Shared bits ─────────────────────────────────────────────────────

function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`itc-container ${className}`}>{children}</div>;
}

function ArrowCta({
  href = SIGNUP_URL,
  className = "itc-btn itc-btn-primary",
  children = "شروع کار با سئو",
  size = "md",
}: {
  href?: string;
  className?: string;
  children?: ReactNode;
  size?: "md" | "lg";
}) {
  return (
    <a
      href={href}
      className={`${className}${size === "lg" ? " itc-btn-lg" : ""}`}
    >
      {children}
      <IconArrowRight size={size === "lg" ? 18 : 16} className="itc-arrow" />
    </a>
  );
}

// ─── Hero ────────────────────────────────────────────────────────────

function Hero() {
  return (
    <section className="itc-hero">
      <Squares />
      <Container>
        <a
          href={PRODUCT_HUNT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="itc-hero-ph-laurel"
          aria-label="رتبهٔ اول محصول روز در Product Hunt"
        >
          <ProductHuntLaurel />
        </a>
        <h1
          className="itc-display-xl itc-hero-title"
          style={{ maxWidth: 1180, margin: "0 auto" }}
        >
          پلتفرم مدرن و <GradientText>متن‌باز سئو</GradientText>
        </h1>
        <p
          className="itc-subhead itc-muted itc-hero-subtitle"
          style={{ maxWidth: 640, margin: "24px auto 0" }}
        >
          بدون دادهٔ باکیفیت، هوش مصنوعی فقط پیشنهادهای کلی می‌دهد. SEO Machine
          کمک می‌کند شما و عامل هوش مصنوعی‌تان با هم روی استراتژی سئو و محتوای
          متناسب با کسب‌وکارتان کار کنید.
        </p>
        <div className="itc-hero-ctas">
          <div className="itc-hero-cta-group">
            <ArrowCta size="lg" />
            <p className="itc-hero-cta-note">بدون نیاز به کارت اعتباری</p>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ─── Testimonial (true-black inverse strip) ──────────────────────────

function Testimonial() {
  return (
    <section className="itc-inverse">
      <Container>
        <div className="itc-testimonials">
          <h2
            className="itc-display-md itc-testimonials-title"
            style={{ margin: "0 auto 32px" }}
          >
            مورد اعتماد صدها کاربر در سراسر جهان
          </h2>
          <div className="itc-quote-grid">
            {TESTIMONIALS.map((t) => (
              <figure className="itc-quote-card" key={t.name}>
                <div className="itc-quote-mark" aria-hidden="true">
                  &ldquo;
                </div>
                <blockquote className="itc-quote-text">{t.quote}</blockquote>
                <figcaption className="itc-quote-attr">
                  <span className="itc-quote-avatar" aria-hidden="true">
                    {t.avatarSrc ? (
                      <img
                        src={t.avatarSrc}
                        alt=""
                        className="itc-quote-avatar-img"
                      />
                    ) : (
                      t.initial
                    )}
                  </span>
                  <span className="itc-quote-meta">
                    <span className="itc-quote-name">{t.name}</span>
                    <a
                      href={t.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="itc-quote-handle"
                    >
                      {t.network === "x" ? (
                        <IconX size={11} />
                      ) : t.network === "linkedin" ? (
                        <IconLinkedIn size={12} />
                      ) : (
                        <IconLink size={12} />
                      )}
                      {t.handle}
                    </a>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

// ─── Product ─────────────────────────────────────────────────────────

const FEATURE_CARDS = [
  {
    page: featurePages.keywordResearch,
    blurb: "ایده‌ها، حجم جستجو، سختی، نیت کاربر و نتایج زنده را بررسی کنید.",
  },
  {
    page: featurePages.domainOverview,
    blurb: "ترافیک ارگانیک و کلمات کلیدی رتبه‌دار را برآورد کنید.",
  },
  {
    page: featurePages.backlinks,
    blurb: "بک‌لینک‌ها، دامنه‌های ارجاع‌دهنده و کیفیت لینک‌ها را ببینید.",
  },
  {
    page: featurePages.rankTracking,
    blurb: "جایگاه کلمات کلیدی را در گذر زمان پیگیری کنید.",
  },
  {
    page: featurePages.siteAudit,
    blurb: "صفحات را خزش کنید و مشکلات فنی را پیدا کنید.",
  },
  {
    page: featurePages.aiBrandVisibility,
    blurb: "اشاره‌ها، ارجاع‌ها و پرامپت‌های جستجوی هوش مصنوعی را بررسی کنید.",
  },
  {
    page: featurePages.aiSearchPrompts,
    blurb: "پاسخ پرامپت‌ها را در مدل‌های هوش مصنوعی مقایسه کنید.",
  },
  {
    page: featurePages.savedKeywords,
    blurb: "ایده‌ها را برای تولید محتوا و پایش سازمان‌دهی کنید.",
  },
];

function DemoVideo() {
  return (
    <video
      style={{ width: "100%" }}
      width={1280}
      height={966}
      poster="/demo-poster.webp"
      muted
      loop
      autoPlay
      playsInline
      preload="metadata"
      aria-label="نمایش OpenSEO: تحقیق کلمات کلیدی"
    >
      <source src="/demo.mp4" type="video/mp4" />
      <img
        src="/demo-poster.webp"
        alt="داشبورد تحقیق کلمات کلیدی OpenSEO"
        width={1280}
        height={966}
        loading="lazy"
        decoding="async"
      />
    </video>
  );
}

function ProductSection() {
  return (
    <section className="itc-section itc-section-demo">
      <Container>
        <div className="itc-narrow">
          <h2 className="itc-display-lg">SEO Machine را در عمل ببینید</h2>
          <p className="itc-subhead itc-muted" style={{ margin: "20px 0 0" }}>
            تحقیق کلمات کلیدی، تحلیل رقبا، بک‌لینک‌ها، ردیابی رتبه، ممیزی فنی
            و دیده‌شدن در جستجوی هوش مصنوعی؛ همگی بر پایهٔ داده‌های واقعی
            DataForSEO و در ارتباط با یکدیگر.
          </p>
        </div>

        <div className="itc-mockup" style={{ marginTop: 48 }}>
          <div className="itc-mockup-media" style={{ aspectRatio: "1280/966" }}>
            <DemoVideo />
          </div>
        </div>

        <div className="itc-feature-list-grid">
          {FEATURE_CARDS.map(({ page, blurb }) => (
            <a
              key={page.slug}
              href={`/features/${page.slug}`}
              className="itc-card itc-feature-list-card"
            >
              <p style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>
                {page.eyebrow}
              </p>
              <p
                className="itc-body-sm itc-muted"
                style={{ margin: "8px 0 0" }}
              >
                {blurb}
              </p>
            </a>
          ))}
        </div>

        <div className="itc-feature-more-header">
          <a href="/features" className="itc-textlink">
            همهٔ امکانات <IconArrowRight size={15} className="itc-arrow" />
          </a>
        </div>
      </Container>
    </section>
  );
}

// ─── MCP: the page's one Fin Orange moment ───────────────────────────

function McpSection() {
  return (
    <section className="itc-mcp-section">
      <Container>
        <div className="itc-mcp-grid">
          <div>
            <p className="itc-eyebrow" style={{ color: "#ff5600" }}>
              پروتکل زمینهٔ مدل (MCP)
            </p>
            <h2 className="itc-display-lg">با MCP قدرتمندتر شوید</h2>
            <p className="itc-body-lg itc-muted" style={{ margin: "20px 0 0" }}>
              به‌جای حدس، دادهٔ واقعی سئو را در اختیار عامل خود بگذارید.
              عامل می‌تواند کلمات کلیدی، رقبا، بک‌لینک‌ها و عملکرد
              Google Search Console را بررسی کند و شما نتیجه را در SEO Machine ببینید.
            </p>
            <div style={{ marginTop: 32 }}>
              <a href="/features/mcp" className="itc-btn itc-btn-fin">
                آشنایی با ابزارهای MCP
                <IconArrowRight size={16} className="itc-arrow" />
              </a>
            </div>
          </div>

          <div className="itc-terminal">
            <div className="itc-terminal-bar">
              <span style={{ display: "flex", gap: 6 }} aria-hidden="true">
                <span className="itc-terminal-dot" />
                <span className="itc-terminal-dot" />
                <span className="itc-terminal-dot" />
              </span>
              <span className="itc-terminal-label">SEO Machine · MCP</span>
            </div>
            <pre>
              <code>
                <span className="t-orange">›</span> find and cluster keywords
                for <span className="t-bright">seomachine.ir</span>
                {"\n\n"}
                <span className="t-dim">
                  ⏺ openseo.keyword_research(seed: &quot;open source seo&quot;)
                </span>
                {"\n"}
                {"  "}keyword{"                      "}volume{"     "}kd{"\n"}
                {"  "}open source seo{"              "}
                <span className="t-bright">1,300</span>
                {"      "}
                <span className="t-dim">12</span>
                {"\n"}
                {"  "}open source seo tools{"        "}
                <span className="t-bright">720</span>
                {"        "}
                <span className="t-dim">9</span>
                {"\n"}
                {"  "}self-hosted seo platform{"     "}
                <span className="t-bright">210</span>
                {"        "}
                <span className="t-dim">4</span>
                {"\n\n"}
                <span className="t-orange">✓</span>
                <span className="t-dim">
                  {" "}
                  Saved 3 keywords to your workspace.
                </span>
                {"\n"}
                <span className="t-orange">↳</span>
                <span className="t-dim"> View data in app: </span>
                <span className="t-bright">seo-machine-api-lyart.vercel.app/keywords</span>
              </code>
            </pre>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ─── Open source ─────────────────────────────────────────────────────

function OpenSourceSection() {
  return (
    <section className="itc-section itc-section-open-source">
      <Container>
        <div className="itc-narrow">
          <h2 className="itc-display-lg">۱۰۰٪ متن‌باز</h2>
          <p className="itc-subhead itc-muted" style={{ margin: "20px 0 0" }}>
            هرکس باید بتواند ابزارهای خود را میزبانی و شخصی‌سازی کند.
            اگر کسی قصد دارد ابزار سئوی خودش را بسازد، می‌تواند OpenSEO را
            نقطهٔ شروع قرار دهد.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 24,
            marginTop: 32,
          }}
        >
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="itc-btn itc-btn-secondary"
          >
            <IconGithub size={16} />
            ستاره‌دادن در GitHub
          </a>
          <a href="/open-source-seo" className="itc-textlink">
            چرا متن‌باز؟ <IconArrowRight size={15} className="itc-arrow" />
          </a>
        </div>
      </Container>
    </section>
  );
}

// ─── Footer ──────────────────────────────────────────────────────────

function Footer() {
  return (
    <footer className="itc-footer">
      <Container>
        <div
          style={{
            paddingTop: 64,
            paddingBottom: 40,
            display: "flex",
            flexWrap: "wrap",
            gap: 32,
            alignItems: "flex-end",
            justifyContent: "space-between",
            borderBottom: "1px solid #ebe7e1",
          }}
        >
          <div style={{ maxWidth: 420 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>
              از خبرها باخبر بمانید
            </p>
            <p className="itc-body-sm itc-muted" style={{ margin: "6px 0 0" }}>
              تازه‌های محصول، امکانات جدید و گاهی نگاهی به پشت صحنه.
            </p>
          </div>
          <div
            className="itc-newsletter"
            style={{ width: "100%", maxWidth: 384 }}
          >
            <NewsletterSignup />
          </div>
        </div>

        <div className="itc-sitefooter" style={{ paddingTop: 40 }}>
          <SiteFooter />
        </div>

        <p
          className="itc-caption itc-subtle"
          style={{ margin: 0, padding: "40px 0 32px" }}
        >
          © 2026 Every App, Inc.
        </p>
      </Container>
    </footer>
  );
}

// ─── Page ────────────────────────────────────────────────────────────

export function LandingPage() {
  return (
    <div className="itc">
      <Hero />
      <McpSection />
      <Testimonial />
      <OpenSourceSection />
      <ProductSection />
      <Footer />
      <a
        href={DISCORD_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="itc-discord"
        aria-label="پیوستن به دیسکورد OpenSEO"
      >
        <IconDiscord size={18} />
        <span>Discord</span>
      </a>
    </div>
  );
}
