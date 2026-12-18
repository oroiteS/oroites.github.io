import type UserConfig from '@11ty/eleventy/UserConfig';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { galleryPreview } from './src/gallery-previews.ts';

const galleryOutput = 'assets/gallery/public';

/** Limit gallery enumeration and copying to files produced by the local photo importer. */
async function publicPhotos() {
  const entries = await fs.readdir(galleryOutput, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const names: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !/^photo-[a-f0-9]{24}\.jpg$/.test(entry.name)) continue;
    const bytes = await fs.readFile(`${galleryOutput}/${entry.name}`);
    const id = createHash('sha256').update(bytes).digest('hex').slice(0, 24);
    if (entry.name !== `photo-${id}.jpg`) {
      throw new Error(`Changed gallery image: ${entry.name}. Re-import the original with pnpm gallery.`);
    }
    names.push(entry.name);
  }
  return names.sort();
}

/** Serve fonts, icons, and math styles locally so the loader never waits for a CDN. */
function copyThemeAssets(config: UserConfig) {
  const dependencies = {
    'katex/dist/katex.min.css': 'katex/katex.min.css',
    'katex/dist/fonts': 'katex/fonts',
    'katex/LICENSE': 'katex/LICENSE',
    '@fortawesome/fontawesome-free/css/all.min.css': 'icons/css/all.min.css',
    '@fortawesome/fontawesome-free/webfonts': 'icons/webfonts',
    '@fortawesome/fontawesome-free/LICENSE.txt': 'icons/LICENSE.txt',
    '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2': 'inter/latin.woff2',
    '@fontsource-variable/inter/LICENSE': 'inter/LICENSE',
    '@fontsource/cousine/files/cousine-latin-400-normal.woff2': 'cousine/latin.woff2',
    '@fontsource/cousine/LICENSE': 'cousine/LICENSE',
    '@fontsource/roboto/files/roboto-latin-400-normal.woff2': 'roboto/latin.woff2',
    '@fontsource/roboto/LICENSE': 'roboto/LICENSE',
  };
  for (const [source, target] of Object.entries(dependencies)) {
    config.addPassthroughCopy({ [`node_modules/${source}`]: `_vendor/${target}` });
  }
}

/** Configure YAML pages, Markdown rendering, and blog pagination. */
export default async function configure(eleventyConfig: UserConfig) {
  const yaml = await import('js-yaml');
  const path = await import('path');
  const photos = await publicPhotos();
  const siteContent = await fs.readFile('./site.yml', 'utf-8');
  const siteData = yaml.load(siteContent);
  siteData.baseurl = (process.env.PAGES_BASE_PATH ?? siteData.baseurl ?? '').replace(/\/$/, '');
  const markdownIt = await import('markdown-it');
  const taskLists = await import('markdown-it-task-lists');
  const texmath = await import('markdown-it-texmath');
  const katex = await import('katex');
  const md = markdownIt.default({ html: true });
  md.use(texmath.default, { engine: katex.default, delimiters: 'dollars', katexOptions: { output: 'html' } });
  md.use(taskLists.default, { enabled: true, label: true, labelAfter: true });

  // Add target="_blank" and rel="noopener noreferrer" to external links
  function addTargetBlank(mdInstance) {
    const defaultRender = mdInstance.renderer.rules.link_open ||
      function (tokens, idx, options, env, self) { return self.renderToken(tokens, idx, options); };
    mdInstance.renderer.rules.link_open = function (tokens, idx, options, env, self) {
      const href = tokens[idx].attrGet('href');
      if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
        tokens[idx].attrSet('target', '_blank');
        tokens[idx].attrSet('rel', 'noopener noreferrer');
      }
      return defaultRender(tokens, idx, options, env, self);
    };
  }
  addTargetBlank(md);

  // Wrap images in <figure> with alt text as <figcaption>
  md.renderer.rules.image = function (tokens, idx, options, env, self) {
    const token = tokens[idx];
    const source = token.attrGet('src') || '';
    const src = source.startsWith('/assets/') ? siteData.baseurl + source : source;
    const alt = token.content || '';
    const title = token.attrGet('title') || '';
    const titleAttr = title ? ` title="${md.utils.escapeHtml(title)}"` : '';
    const img = `<img src="${md.utils.escapeHtml(src)}" alt="${md.utils.escapeHtml(alt)}"${titleAttr}>`;
    if (alt && alt !== 'alt text') {
      return `<figure>${img}<figcaption>${md.utils.escapeHtml(alt)}</figcaption></figure>`;
    }
    return img;
  };

  // Load all YAML files from data directory
  const dataDir = './metadata';
  const dataFiles = await fs.readdir(dataDir);

  for (const file of dataFiles) {
    if (file.endsWith('.yml') || file.endsWith('.yaml')) {
      const filePath = path.join(dataDir, file);
      const content = await fs.readFile(filePath, 'utf-8');
      const data = yaml.load(content);
      const dataName = path.basename(file, path.extname(file));

      // Enrich blog posts with slug, url, external flag, and pre-rendered content
      if (dataName === 'about') {
        for (const item of (data.blog?.items || [])) {
          if (item.path) {
            const slug = path.basename(item.path, path.extname(item.path));
            item.slug = slug;
            item.url = `/blog/${slug}/`;
          }
          if (item.link) {
            item.external = true;
          }
        }
      }

      if (dataName === 'gallery') {
        const imageExts = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg']);
        const expanded = [];
        for (const image of (data.images || [])) {
          if (image.path) {
            const local = path.normalize(image.path.replace(/^\/+/, ''));
            if (local.startsWith('assets/gallery/') && local !== galleryOutput + '/' &&
                !photos.includes(path.relative(galleryOutput, local))) {
              throw new Error('Gallery originals are private. Reference an imported JPG in assets/gallery/public/.');
            }
          }
          if (image.path && image.path.endsWith('/')) {
            const dirPath = path.join('./', image.path);
            const dirEntries = path.resolve(dirPath) === path.resolve(galleryOutput)
              ? photos
              : await fs.readdir(dirPath);
            for (const entry of dirEntries) {
              if (imageExts.has(path.extname(entry).toLowerCase())) {
                expanded.push({ ...image, path: '/' + image.path + entry });
              }
            }
          } else {
            expanded.push(image);
          }
        }
        for (const image of expanded) {
          if (!image.path || image.src) continue;
          const local = path.normalize(image.path.replace(/^\/+/, ''));
          if (path.dirname(local) === galleryOutput && photos.includes(path.basename(local))) {
            image.preview = await galleryPreview(eleventyConfig, local);
          }
        }
        data.images = expanded;
      }

      if (dataName === 'blog') {
        const internalPosts = [];
        for (const post of (data.posts || [])) {
          if (post.image && !post.image.startsWith('http://') && !post.image.startsWith('https://')) {
            post.imageLocal = true;
            if (!post.image.startsWith('/')) post.image = '/' + post.image;
          }
          if (post.path) {
            const slug = path.basename(post.path, path.extname(post.path));
            post.slug = slug;
            post.url = `/blog/${slug}/`;
            const mdContent = await fs.readFile('./' + post.path, 'utf-8');
            const html = md.render(mdContent);
            internalPosts.push({ ...post, content: html });
          }
          if (post.link) {
            post.external = true;
          }
        }
        eleventyConfig.addGlobalData('blogInternalPosts', () => internalPosts);
      }

      eleventyConfig.addGlobalData(dataName, () => data);
    }
  }

  // Compile browser scripts with Node's built-in type stripper.
  for (const name of ['gallery-client', 'contact']) {
    const source = `src/${name}.ts`;
    const client = await fs.readFile(source, 'utf8');
    eleventyConfig.addTemplate(`${name}.liquid`, stripTypeScriptTypes(client), {
      permalink: `/_scripts/_components/${name}.js`,
    });
    eleventyConfig.addWatchTarget(source, { resetConfig: true });
  }

  // Watch YAML files for changes
  eleventyConfig.addWatchTarget("./site.yml", {
    resetConfig: true
  });
  eleventyConfig.addWatchTarget("./metadata/", {
    resetConfig: true
  });
  eleventyConfig.addWatchTarget("./content/", {
    resetConfig: true
  });

  eleventyConfig.addWatchTarget(galleryOutput + "/", { resetConfig: true });

  // Copy files to output
  copyThemeAssets(eleventyConfig);
  eleventyConfig.addPassthroughCopy("_pages");
  eleventyConfig.addPassthroughCopy("_scripts");
  // Camera originals stay local, even when building a preview outside Git.
  for (const entry of await fs.readdir("assets")) {
    if (entry !== "gallery" && !entry.startsWith(".")) {
      eleventyConfig.addPassthroughCopy(`assets/${entry}`);
    }
  }
  for (const name of photos) {
    eleventyConfig.addPassthroughCopy(`${galleryOutput}/${name}`);
  }

  // Add global data from site.yml
  eleventyConfig.addGlobalData("site", () => siteData);
  eleventyConfig.addGlobalData("renderablePages", () => {
    return siteData.pages.filter(p => typeof p.page === 'string');
  });

  // Add renderFile filter to include markdown content
  eleventyConfig.addAsyncShortcode("renderFile", async function (filePath) {
    const taskLists = await import('markdown-it-task-lists');
    const markdownIt = await import('markdown-it');
    const md = markdownIt.default();
    md.use(taskLists.default, { enabled: true, label: true, labelAfter: true });
    addTargetBlank(md);

    const content = await fs.readFile(filePath, 'utf-8');
    return md.render(content);
  });

  /** Prefix local assets with the deployment path and preserve external URLs. */
  eleventyConfig.addFilter('assetUrl', (url: string) =>
    /^(?:[a-z]+:|\/\/)/i.test(url) ? url : siteData.baseurl + '/' + url.replace(/^\/+/, '')
  );

  /** Remove indentation on lines left empty by template conditions. */
  eleventyConfig.addTransform('trimIndent', function (html: string) {
    return this.page.outputPath?.endsWith('.html') ? html.replace(/^[ \t]+$/gm, '') : html;
  });

  // Add JSON filter for serializing data
  eleventyConfig.addFilter("json", (value) => {
    return JSON.stringify(value);
  });

  // Convert Markdown to HTML
  eleventyConfig.addFilter("markdownify", function (value) {
    if (!value) return "";
    // Strip zero-width spaces (U+200B) that KaTeX cannot process
    return md.renderInline(value.replace(/\u200B/g, ''));
  });

  return {
    templateFormats: ["html", "liquid", "njk"],
    pathPrefix: siteData.baseurl,
    dir: {
      input: ".",
      output: "_site",
      includes: "_layout",
    },
  };
};
