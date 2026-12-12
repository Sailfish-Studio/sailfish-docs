import * as fs from 'node:fs';
import * as pathUtil from 'node:path';
import MarkdownIt from 'markdown-it';
import type {Env, StateCore, Token} from 'markdown-it';
import markdownItContainer from 'markdown-it-container';
import GithubSlugger from 'github-slugger';
import {escapeHTML, removeHighlightComments, renderCodeBlock} from './highlight.ts';
import {EDITOR_ORIGIN, EXTENSIONS_ORIGIN} from './service-endpoints.ts';
import type {RenderEnv, RenderedDocs, SearchSection} from './types.ts';

// From GitHub's markdown alert SVG icons: https://github.com/primer/octicons
const ICONS: Record<string, string> = {
  info: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"></path></svg>`,
  tip: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z"></path></svg>`,
  warning: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"></path></svg>`,
  danger: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"></path></svg>`
};

// :::type -> [icon, default title]. A different title can be given with ":::type Custom title"
const ADMONITIONS: Record<string, [string, string]> = {
  note: ['info', 'Note'],
  info: ['info', 'Info'],
  tip: ['tip', 'Tip'],
  warning: ['warning', 'Warning'],
  caution: ['warning', 'Caution'],
  danger: ['danger', 'Danger']
};

const md = new MarkdownIt({
  html: true,
  linkify: true
});
// Only turn text into links if it starts with something like https://
md.linkify.set({fuzzyLink: false});

for (const [type, [icon, defaultTitle]] of Object.entries(ADMONITIONS)) {
  md.use(markdownItContainer, type, {
    render: (tokens, idx) => {
      const token = tokens[idx];
      if (token && token.nesting === 1) {
        const title = token.info.trim().slice(type.length).trim() || defaultTitle;
        return `<div class="admonition admonition-${type}"><p class="admonition-title">${icon}<span>${escapeHTML(title)}</span></p>\n`;
      }
      return '</div>\n';
    }
  });
}

const getPlainText = (tokens: Token[]): string =>
  tokens
    .map((token) => {
      if (token.type === 'text' || token.type === 'code_inline') return token.content;
      if (token.type === 'softbreak' || token.type === 'hardbreak') return ' ';
      return '';
    })
    .join('');

// Give headings the same IDs that GitHub and Docusaurus would, or a custom one with "## Heading {#custom-id}"
md.core.ruler.after('inline', 'heading_ids', (state: StateCore) => {
  const env = state.env as unknown as RenderEnv;
  const slugger = new GithubSlugger();
  for (let i = 0; i < state.tokens.length; i++) {
    const heading = state.tokens[i];
    if (!heading || heading.type !== 'heading_open') continue;
    const inline = state.tokens[i + 1];
    const children = inline?.children;
    const lastChild = children && children.length > 0 ? children[children.length - 1] : undefined;

    let id: string;
    const customId = lastChild?.type === 'text' ? lastChild.content.match(/\s*\{#([^}\s]+)\}$/) : null;
    if (lastChild && customId && customId[1] !== undefined && customId.index !== undefined) {
      id = customId[1];
      lastChild.content = lastChild.content.slice(0, customId.index);
    } else {
      // h1 is slugged too even though it doesn't get an ID, so later headings match Docusaurus.
      id = slugger.slug(getPlainText(children ?? []).trim());
    }

    if (heading.tag !== 'h1') {
      if (env.headingIds.includes(id)) {
        env.errors.push(`${env.page.name}: more than one heading has the ID ${id}`);
      }
      heading.attrSet('id', id);
      env.headingIds.push(id);
    }
  }
});

const isExternal = (url: string): boolean => /^[a-z]+:/i.test(url) || url.startsWith('//');

/**
 * Links are rewritten to absolute URLs and recorded so they can be checked after every page is rendered.
 * Links to .md files are resolved using the file system, others are resolved like a browser would.
 * markdown-it has already percent-encoded the URL.
 */
const rewriteLink = (href: string, env: RenderEnv): string => {
  if (isExternal(href)) {
    return href;
  }

  const match = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href);
  if (!match) return href;
  const path = match[1] ?? '';
  const query = match[2] ?? '';
  const hash = match[3] ?? '';
  let route: string | undefined;
  if (path === '') {
    route = env.page.route;
  } else if (path.endsWith('.md')) {
    const file = pathUtil.resolve(pathUtil.dirname(env.page.sourcePath), decodeURIComponent(path));
    route = env.getRouteForFile(file);
    if (!route) {
      env.errors.push(`${env.page.name}: link to missing file ${href}`);
      return href;
    }
  } else {
    route = decodeURIComponent(new URL(path, `https://example.com${env.page.route}`).pathname);
  }

  env.links.push({href, route, hash: decodeURIComponent(hash.slice(1))});
  return encodeURI(route) + query + hash;
};

/**
 * Images are stored next to the markdown, but pages are served at a different URL, so
 * relative paths are rewritten to point to where the build puts them.
 */
const rewriteImage = (src: string, env: RenderEnv): string => {
  if (isExternal(src) || src.startsWith('/')) {
    return src;
  }
  const file = pathUtil.resolve(pathUtil.dirname(env.page.sourcePath), decodeURIComponent(src));
  if (!fs.existsSync(file)) {
    env.errors.push(`${env.page.name}: missing image ${src}`);
    return src;
  }
  return encodeURI(env.addImage(file));
};

md.core.ruler.push('rewrite_urls', (state: StateCore) => {
  const env = state.env as unknown as RenderEnv;
  const visit = (tokens: Token[]): void => {
    for (const token of tokens) {
      if (token.type === 'link_open') {
        token.attrSet('href', rewriteLink(String(token.attrGet('href') ?? ''), env));
      } else if (token.type === 'image') {
        token.attrSet('src', rewriteImage(String(token.attrGet('src') ?? ''), env));
      } else if (token.type === 'html_block' || token.type === 'html_inline') {
        token.content = token.content.replace(
          /(<img\b[^>]*?\bsrc=")([^"]+)"/g,
          (_, before: string, src: string) => `${before}${rewriteImage(src, env)}"`
        );
      }
      if (token.children) {
        visit(token.children);
      }
    }
  };
  visit(state.tokens);
});

// Catch typos like ":::warn" that would otherwise be shown as text.
md.core.ruler.push('check_admonitions', (state: StateCore) => {
  const env = state.env as unknown as RenderEnv;
  for (const token of state.tokens) {
    if (token.type === 'inline' && /^:::/m.test(token.content)) {
      env.errors.push(`${env.page.name}: unknown or unclosed admonition: ${token.content.split('\n')[0] ?? ''}`);
    }
  }
});

md.renderer.rules.heading_close = (tokens, idx) => {
  const token = tokens[idx];
  const tag = token?.tag ?? '';
  const openToken = tokens[idx - 2];
  const rawId = openToken?.attrGet('id');
  const id = rawId === null || rawId === undefined ? null : String(rawId);
  if (!id) {
    return `</${tag}>\n`;
  }
  return `<a class="hash-link" href="#${escapeHTML(id)}" aria-label="Link to this section">#</a></${tag}>\n`;
};

md.renderer.rules.fence = (tokens, idx, _options, env) => {
  const renderEnv = env as unknown as RenderEnv;
  const token = tokens[idx];
  if (!token) return '';
  const language = token.info.trim();

  try {
    if (language === 'scratch') {
      renderEnv.usesScratchblocks = true;
      // Rendered by scratchblocks in the browser because it needs a canvas to measure text
      return `<pre class="blocks">${escapeHTML(token.content)}</pre>\n`;
    }

    // eg. ```js extension=unsandboxed/turbo-mode
    const extensionMatch = /^js extension=(\S+)$/.exec(language);
    const extensionName = extensionMatch?.[1];
    if (extensionName) {
      renderEnv.addExampleExtension(extensionName, token.content);
      // Unsandboxed extensions have to be loaded from the extensions host, which has its own copy.
      const extensionURL = extensionName.startsWith('unsandboxed/')
        ? `${EXTENSIONS_ORIGIN}/docs-examples/${extensionName}.js`
        : `${renderEnv.origin}/example-extensions/${extensionName}.js`;
      const tryURL = `${EDITOR_ORIGIN}?extension=${extensionURL}`;
      const {code, highlightedLines} = removeHighlightComments(token.content);
      return renderCodeBlock(code, 'js', {
        highlightedLines,
        lineNumbers: true,
        titleHTML: `${escapeHTML(extensionName)}.js - <a href="${escapeHTML(tryURL)}" target="_blank" rel="noopener noreferrer">Try this extension</a>`
      });
    }

    const {code, highlightedLines} = removeHighlightComments(token.content);
    return renderCodeBlock(code, language, {highlightedLines});
  } catch (error: unknown) {
    renderEnv.errors.push(`${renderEnv.page.name}: ${error instanceof Error ? error.message : String(error)}`);
    return '';
  }
};

/**
 * Front matter is a list of "key: value" lines between "---" lines at the start of the file.
 * @param source
 * @param name File name for error messages
 */
export const parseFrontMatter = (source: string, name: string): {frontMatter: Record<string, string>; markdown: string} => {
  const KEYS = ['title', 'sidebar_label'];
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
  if (!match) {
    return {frontMatter: {}, markdown: source};
  }

  const frontMatter: Record<string, string> = {};
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const lineMatch = /^(\w+):\s*(.*)$/.exec(line);
    if (!lineMatch) continue;
    const [, key = '', value = ''] = lineMatch;
    if (!KEYS.includes(key)) {
      throw new Error(`${name}: invalid front matter: ${line}`);
    }
    frontMatter[key] = value;
  }
  return {frontMatter, markdown: source.slice(match[0].length)};
};

const stripHTML = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, ' ');

/**
 * Splits a page into sections at each heading for the search index. Code blocks are left out
 * because they made search results worse.
 * @returns The first section is the text before any heading
 */
const getSearchSections = (tokens: Token[]): SearchSection[] => {
  const sections: SearchSection[] = [{id: '', heading: '', text: ''}];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) continue;
    if (token.type === 'heading_open') {
      const rawId = token.attrGet('id');
      const id = rawId === null || rawId === undefined ? null : String(rawId);
      if (id) {
        const inline = tokens[i + 1];
        sections.push({id, heading: inline?.children ? getPlainText(inline.children).trim() : '', text: ''});
      }
      i++;
    } else if (token.type === 'inline') {
      const section = sections[sections.length - 1];
      if (section && token.children) {
        section.text += getPlainText(token.children) + ' ';
      }
    } else if (token.type === 'html_block') {
      const section = sections[sections.length - 1];
      if (section) {
        section.text += stripHTML(token.content) + ' ';
      }
    }
  }
  for (const section of sections) {
    section.text = section.text.replace(/\s+/g, ' ').trim();
  }
  return sections;
};

/**
 * @param markdown
 * @param env Information about the page and callbacks, see builder.ts
 */
export const renderDocs = (markdown: string, env: RenderEnv): RenderedDocs => {
  const tokens = md.parse(markdown, env as unknown as Env);
  const h1 = tokens.findIndex((t) => t.type === 'heading_open' && t.tag === 'h1');
  const paragraph = tokens.findIndex((t) => t.type === 'paragraph_open' && t.level === 0);
  if (h1 === -1) {
    env.errors.push(`${env.page.name}: missing # title`);
  }

  const h1Inline = h1 === -1 ? undefined : tokens[h1 + 1];
  const paragraphInline = paragraph === -1 ? undefined : tokens[paragraph + 1];

  return {
    html: md.renderer.render(tokens, md.options, env as unknown as Env),
    title: h1Inline?.children ? getPlainText(h1Inline.children).trim() : '',
    description: paragraphInline?.children ? getPlainText(paragraphInline.children).trim() : '',
    searchSections: getSearchSections(tokens),
    usesScratchblocks: !!env.usesScratchblocks
  };
};
