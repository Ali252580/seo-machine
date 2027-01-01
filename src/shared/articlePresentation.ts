import type { ArticleOptions } from "./articleOptions";
export const articleStyles = `
.seo-article{overflow-wrap:anywhere}
.seo-article :is(h4,h5,h6){font-weight:700;line-height:1.7;margin-block:1.25em .38em;color:inherit}
.seo-article h4{font-size:1.08em}.seo-article h5,.seo-article h6{font-size:1em}
.seo-article>nav{margin-block:1.5em;padding-inline-start:1.1em;border-inline-start:3px solid #819cc3}
.seo-article>nav ol{padding-inline-start:1.2em;list-style:decimal}
.seo-article>nav a{color:inherit;text-decoration:underline;text-underline-offset:4px}
.seo-article>aside{display:grid;grid-template-columns:minmax(0,1fr);justify-items:start;gap:.45rem;background:linear-gradient(145deg,#fff,#edf4ff);border:1px solid #c4d6f3;border-inline-start:4px solid #2456be;border-radius:14px;color:#112f56;line-height:1.85;padding:clamp(16px,3.5vw,26px);margin-block:1.6em;text-align:start}
.seo-article>aside>strong{font-size:1.16em;line-height:1.6;text-wrap:balance}
.seo-article>aside>p{margin:0;color:#304968}
.seo-article>aside>a{display:inline-flex;align-items:center;justify-content:center;gap:.8em;min-height:44px;margin-block-start:.55rem;box-sizing:border-box;max-width:100%;border-radius:9px;padding:.58em 1.2em;color:#fff;background:#174aa8;font:inherit;font-weight:700;text-decoration:none;line-height:1.6;text-align:center;overflow-wrap:anywhere}
.seo-article>aside>a:after{content:"→"}.seo-article>aside>a:dir(rtl):after{content:"←"}
.seo-article>aside>a:hover{background:#103777}.seo-article>aside>a:focus-visible{outline:3px solid #df8121;outline-offset:4px}
@media(max-width:480px){.seo-article>aside>a{width:100%}}
`;
export function withContents(
  body: string,
  mode: ArticleOptions["toc"],
  fa = true,
  words = 0,
) {
  const plain = body
    .replace(
      /<nav><strong>[^<]*<\/strong><ol>(?:<li><a href="#section-\d+">[^<]*<\/a><\/li>)+<\/ol><\/nav>/gu,
      "",
    )
    .replace(/<h2 id="section-\d+">/gu, "<h2>");
  if (mode === "off" || (mode === "auto" && words < 1200)) return plain;
  const items: string[] = [];
  const result = plain.replace(
    /<h2>([^<>]+)<\/h2>/gu,
    (_m: string, title: string) => {
      const id = "section-" + (items.length + 1);
      items.push('<li><a href="#' + id + '">' + title + "</a></li>");
      return '<h2 id="' + id + '">' + title + "</h2>";
    },
  );
  if (!items.length) return plain;
  const nav =
    "<nav><strong>" +
    (fa ? "فهرست مطالب" : "Contents") +
    "</strong><ol>" +
    items.join("") +
    "</ol></nav>";
  return result.replace(
    /<h2 id="section-1">/u,
    () => nav + '<h2 id="section-1">',
  );
}
export function stripContents(html: string) {
  return html.replace(/<nav>[\s\S]*?<\/nav>/gi, "");
}
