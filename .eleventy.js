const pluginRss = require("@11ty/eleventy-plugin-rss").default;
const crypto = require("crypto");
const fs = require("fs");

function fileHash(path) {
  return crypto.createHash("md5").update(fs.readFileSync(path)).digest("hex").slice(0, 8);
}

const PAGE_SIZE = 10; // keep in sync with `size` in blog.njk, tidbits.njk, projects.njk

module.exports = function (eleventyConfig) {
  eleventyConfig.addPlugin(pluginRss);

  eleventyConfig.addGlobalData("assetVersion", {
    css: fileHash("style.css"),
    js: fileHash("script.js"),
  });

  eleventyConfig.addPassthroughCopy("style.css");
  eleventyConfig.addPassthroughCopy("script.js");
  eleventyConfig.addPassthroughCopy("fonts");
  eleventyConfig.addPassthroughCopy("avatar-pixel.png");
  eleventyConfig.addPassthroughCopy("avatar-pixel-small.png");
  eleventyConfig.addPassthroughCopy("favicon.svg");
  eleventyConfig.addPassthroughCopy("favicon.ico");
  eleventyConfig.addPassthroughCopy("apple-touch-icon.png");
  eleventyConfig.addPassthroughCopy("icon-maskable.png");
  eleventyConfig.addPassthroughCopy("manifest.json");
  eleventyConfig.addPassthroughCopy("llms.txt");
  eleventyConfig.addPassthroughCopy(".well-known");
  eleventyConfig.addPassthroughCopy("62611073cbc6e41a8a8bf05eac0b32b6.txt");
  eleventyConfig.addPassthroughCopy("cv");
  eleventyConfig.addPassthroughCopy("images");

  eleventyConfig.addCollection("posts", (collectionApi) =>
    collectionApi.getFilteredByGlob("src/blog/*.md").sort((a, b) => a.data.number - b.data.number)
  );

  eleventyConfig.addCollection("projects", (collectionApi) =>
    collectionApi.getFilteredByGlob("src/projects/*.md").sort((a, b) => a.data.number - b.data.number)
  );

  eleventyConfig.addCollection("tidbits", (collectionApi) =>
    collectionApi.getFilteredByGlob("src/tidbits/*.md").sort((a, b) => a.data.number - b.data.number)
  );

  // Eleventy lists only page 1 of a paginated index in collections.all, so the
  // sitemap gets the extra /<section>/page/N/ URLs from here.
  eleventyConfig.addCollection("pagerUrls", (collectionApi) => {
    const sections = { posts: "/blog/", projects: "/projects/", tidbits: "/tidbits/" };
    const urls = [];
    for (const [name, base] of Object.entries(sections)) {
      const pages = Math.ceil(collectionApi.getFilteredByGlob(`src/${base === "/blog/" ? "blog" : name}/*.md`).length / PAGE_SIZE);
      for (let n = 2; n <= pages; n++) urls.push(`${base}page/${n}/`);
    }
    return urls;
  });

  eleventyConfig.addCollection("numbered", (collectionApi) => {
    const fromPages = collectionApi
      .getAll()
      .filter((item) => /^P?\d+$/i.test(item.data.pageNumber || "") && !/\/page\/\d+\/$/.test(item.url))
      .map((item) => ({
        number: String(item.data.pageNumber).replace(/^P/i, ""),
        url: item.url,
      }));
    // cv/ is a passthrough-copied static folder, not an Eleventy template,
    // so it never shows up in collectionApi.getAll() - map its number by hand.
    return [...fromPages, { number: "112", url: "/cv/" }];
  });

  eleventyConfig.addFilter("jsonStringify", (obj) => JSON.stringify(obj));

  eleventyConfig.addFilter("pad2", (n) => String(n).padStart(2, "0"));

  eleventyConfig.addFilter("stripP", (s) => String(s).replace(/^P/i, ""));

  eleventyConfig.addFilter("dateDisplay", (isoDate) => {
    const d = new Date(isoDate);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }).toUpperCase();
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
    },
  };
};
