// dist/home.html: index.html plus the landing text, for crawlers that don't run JS. nginx serves it at "/" only.
// The inline script drops the text before first paint; React then renders the full landing page.
import { join } from "node:path";

import { PLAY_STORE_URL } from "../../api/src/lib/utils/app-stores";
import { FAQS, HOW_IT_WORKS_STEPS } from "../src/components/landing/faq-data";

const SITE = "https://spentowl.com/";
const PERSON = "https://hishivam.com/#person";
const PROJECT = "https://hishivam.com/projects/spentowl/";
const TITLE = "SpentOwl · Expense tracker and bill splitter";
const dist = join(import.meta.dir, "../dist");

const html = await Bun.file(join(dist, "index.html")).text();
const description = html.match(/name="description"\s+content="([^"]+)"/)?.[1];
if (!description) throw new Error("index.html has no meta description");

const graph = [
  {
    "@type": "SoftwareApplication",
    "@id": `${SITE}#app`,
    name: "SpentOwl",
    url: SITE,
    description,
    image: `${SITE}images/piggy-bank.webp`,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Android, iOS, Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    sameAs: [PLAY_STORE_URL, PROJECT],
    author: { "@id": PERSON },
    publisher: { "@id": PERSON },
  },
  {
    "@type": "Person",
    "@id": PERSON,
    name: "Shivam Shukla",
    url: "https://hishivam.com/",
  },
  {
    "@type": "FAQPage",
    "@id": `${SITE}#faq`,
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  },
];

const head = `<link rel="canonical" href="${SITE}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="SpentOwl" />
    <meta property="og:title" content="${TITLE}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${SITE}" />
    <meta property="og:image" content="${SITE}images/piggy-bank.webp" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>
  </head>`;

const steps = HOW_IT_WORKS_STEPS.map(
  (s) => `<li><strong>${s.title}</strong>: ${s.desc}</li>`,
).join("");
const faqs = FAQS.map((f) => `<h3>${f.q}</h3><p>${f.a}</p>`).join("");
const body = `<main id="static-home">
      <h1>SpentOwl: expense tracker and bill splitter</h1>
      <p>${description}</p>
      <p><a href="${PLAY_STORE_URL}">Get SpentOwl on Google Play</a></p>
      <h2>How it works</h2><ol>${steps}</ol>
      <h2>Frequently asked questions</h2>${faqs}
      <p><a href="/privacy">Privacy policy</a> · <a href="/support">Help and support</a></p>
      <p>AI agents can record and look up money for a user: <a href="/api/agent">guide for agents</a>.</p>
      <p>SpentOwl is built by <a href="https://hishivam.com/">Shivam Shukla</a>. <a href="${PROJECT}">How SpentOwl is built</a></p>
    </main>
    <script>document.getElementById("static-home").remove()</script>
    <div id="app"></div>`;

const page = html
  .replace("</head>", () => head)
  .replace('<div id="app"></div>', () => body);
if (!page.includes("static-home") || !page.includes("ld+json"))
  throw new Error("index.html changed: home-page.ts found nowhere to insert");
await Bun.write(join(dist, "home.html"), page);
