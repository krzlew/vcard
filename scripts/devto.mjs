// Cross-post src/blog/*.md to dev.to through the Forem API.
//
//   npm run devto                       dry run: write converted files to _devto/
//   npm run devto -- --push             create missing articles as drafts
//   npm run devto -- --push --update    also overwrite articles that already exist
//   npm run devto -- --only 211,212     limit to these post numbers
//
// --push needs DEVTO_API_KEY in the environment.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const matter = require("gray-matter");
const site = require("../src/_data/site.js");

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const push = args.includes("--push");
const update = args.includes("--update");
const onlyAt = args.indexOf("--only");
const only = onlyAt === -1 ? null : (args[onlyAt + 1] || "").split(",").filter(Boolean);

const known = ["--push", "--update", "--only"];
const unknown = args.filter((a, i) => !known.includes(a) && !(onlyAt !== -1 && i === onlyAt + 1));
if (unknown.length) fail(`unknown argument: ${unknown.join(" ")}`);
if (only && !only.every((n) => /^\d+$/.test(n))) fail("--only needs post numbers, e.g. --only 211,212");

// The override exists for local testing only, so the key cannot be sent elsewhere.
const api = process.env.DEVTO_API_URL || "https://dev.to/api";
if (api !== "https://dev.to/api" && !/^http:\/\/(localhost|127\.0\.0\.1):\d+(\/|$)/.test(api)) {
  fail("DEVTO_API_URL may only point at localhost");
}
const delayMs = Number(process.env.DEVTO_DELAY_MS ?? 3000);

function fail(message) {
  console.error(`devto: ${message}`);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const absolute = (path) => site.url + path;

// dev.to shows every newline as a line break; the site joins them. Join
// hard-wrapped lines so both render the same. Called on text outside code fences.
function unwrap(lines) {
  const alone = /^\s*(#{1,6}\s|\||<|([-*_=])(\s*\2){2,}\s*$)/; // heading, table, HTML, rule
  const item = /^\s*([-*+]|\d+[.)])\s/;
  const interrupts = /^\s*([-*+]|1[.)])\s/; // only these start a list mid-paragraph
  const quote = /^\s*>\s?/;
  const out = [];
  let open = false; // can the previous line take a continuation?
  let inList = false;
  for (const line of lines) {
    const prev = out[out.length - 1];
    const blank = !line.trim();
    const quoted = quote.test(line);
    const starts =
      alone.test(line) || interrupts.test(line) || (inList && item.test(line)) ||
      (quoted && (!quote.test(prev ?? "") || item.test(line.replace(quote, ""))));
    const indentedCode = !open && !inList && /^( {4}|\t)/.test(line);
    if (open && !blank && !starts) {
      out[out.length - 1] = `${prev.trimEnd()} ${line.replace(quote, "").trim()}`;
    } else {
      out.push(line);
    }
    if (item.test(line)) inList = true;
    else if (!blank && !/^\s/.test(line) && !open) inList = false;
    // two trailing spaces or a backslash mean the author wanted the break
    open = !blank && !alone.test(line) && !indentedCode && !/( {2}|\\)$/.test(line) && !/^\s*>\s*$/.test(line);
  }
  return out;
}

function convert(body) {
  // {% raw %} only exists for Eleventy; dev.to would print it inside code blocks.
  let text = body
    .replace(/^[ \t]*\{%-?\s*(?:end)?raw\s*-?%\}[ \t]*\r?\n/gm, "")
    .replace(/\{%-?\s*(?:end)?raw\s*-?%\}/g, "");

  let fence = null;
  const out = [];
  let prose = [];

  const flush = () => {
    if (!prose.length) return;
    out.push(
      unwrap(prose)
        .join("\n")
        // image galleries: keep each <img> as a plain Markdown image
        .replace(/<div class="project-shots">([\s\S]*?)<\/div>/g, (_, inner) =>
          [...inner.matchAll(/<img\b[^>]*>/g)]
            .map(([img]) => {
              const src = img.match(/\ssrc="([^"]*)"/)?.[1] ?? "";
              const alt = img.match(/\salt="([^"]*)"/)?.[1] ?? "";
              return `![${alt}](${src})`;
            })
            .join("\n\n"),
        )
        // root-relative links and images
        .replace(/\]\((\/(?!\/)[^)\s]*)/g, (_, path) => `](${absolute(path)}`),
    );
    prose = [];
  };

  for (const line of text.split("\n")) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (fence) {
      out.push(line);
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
    } else if (marker) {
      flush();
      fence = marker;
      out.push(line);
    } else {
      prose.push(line);
    }
  }
  flush();
  return out.join("\n").trim() + "\n";
}

// dev.to allows four tags, letters and digits only
const tags = (list = []) =>
  [...new Set(list.map((t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean))].slice(0, 4);

const backlink = (url) => `\n---\n\n*Originally posted on [${url.replace(/^https:\/\//, "").replace(/\/$/, "")}](${url})*\n`;

function loadPosts() {
  const dir = join(root, "src/blog");
  const posts = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const { data, content } = matter(readFileSync(join(dir, name), "utf8"));
      return {
        name,
        number: String(data.number),
        article: {
          title: data.title,
          description: data.summary,
          canonical_url: absolute(data.permalink),
          tags: tags(data.tags).join(","),
          body_markdown: convert(content) + backlink(absolute(data.permalink)),
        },
      };
    })
    .sort((a, b) => a.number - b.number);

  const missing = (only || []).filter((n) => !posts.some((p) => p.number === n));
  if (missing.length) fail(`no such post: ${missing.join(", ")}`);

  return posts.filter((p) => !only || only.includes(p.number));
}

async function request(method, path, body) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(api + path, {
      method,
      headers: {
        "api-key": process.env.DEVTO_API_KEY,
        accept: "application/vnd.forem.api-v1+json",
        "content-type": "application/json",
        "user-agent": "blog-crosspost",
      },
      body: body && JSON.stringify(body),
    });
    if (response.status === 429 && attempt < 5) {
      const wait = Number(response.headers.get("retry-after") ?? 30);
      console.log(`rate limited, waiting ${wait}s`);
      await sleep(wait * 1000);
      continue;
    }
    if (!response.ok) fail(`${method} ${path} -> ${response.status} ${(await response.text()).slice(0, 300)}`);
    return response.json();
  }
}

// map canonical URL -> article id for everything already on the account, drafts included
async function existingArticles() {
  const found = new Map();
  for (let page = 1; ; page++) {
    const batch = await request("GET", `/articles/me/all?per_page=100&page=${page}`);
    for (const a of batch) {
      if (a.canonical_url) found.set(a.canonical_url.replace(/\/$/, ""), a.id);
    }
    if (batch.length < 100) return found;
  }
}

const posts = loadPosts();

if (!push) {
  const outDir = join(root, "_devto");
  mkdirSync(outDir, { recursive: true });
  for (const { name, number, article } of posts) {
    writeFileSync(join(outDir, name), article.body_markdown);
    console.log(`${number}  ${article.title}\n     tags: ${article.tags}\n     canonical: ${article.canonical_url}`);
  }
  console.log(`dry run: ${posts.length} file(s) in _devto/, nothing sent`);
} else {
  if (!process.env.DEVTO_API_KEY) fail("set DEVTO_API_KEY first");
  const existing = await existingArticles();
  for (const { number, article } of posts) {
    const id = existing.get(article.canonical_url.replace(/\/$/, ""));
    if (id && !update) {
      console.log(`skip ${number}: already on dev.to (id ${id})`);
      continue;
    }
    if (id) {
      // no `published` here, so an update never publishes or unpublishes
      await request("PUT", `/articles/${id}`, { article });
      console.log(`updated ${number} (id ${id})`);
    } else {
      const created = await request("POST", "/articles", { article: { ...article, published: false } });
      console.log(`draft ${number}: ${created.url ?? created.id}`);
    }
    await sleep(delayMs);
  }
}
