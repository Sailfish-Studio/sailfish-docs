import * as fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import * as pathUtil from 'node:path';
import {fileURLToPath} from 'node:url';
import {transformSync} from 'esbuild';
import renderTemplate from './render-template.ts';
import {parseFrontMatter, renderDocs} from './render-docs.ts';
import {DOCS_ORIGIN} from './service-endpoints.ts';
import type {Files, Mode, Page} from './types.ts';

export const SITE_URL = DOCS_ORIGIN.replace(/\/+$/, '');
export const DEVELOPMENT_PORT = Number(process.env.PORT) || 3000;

const ROOT = pathUtil.join(import.meta.dirname, '..');
const docsRoot = pathUtil.join(ROOT, 'docs');
const staticRoot = pathUtil.join(ROOT, 'static');
const sidebarPath = pathUtil.join(ROOT, 'sidebar.json');
const redirectsPath = pathUtil.join(ROOT, 'redirects.json');
const templatesRoot = pathUtil.join(import.meta.dirname, 'templates');

/**
 * Browser assets are authored in TypeScript but have to be served as plain JavaScript.
 * esbuild strips the type annotations synchronously without producing a module graph.
 */
const transpileStaticScript = (source: string, fileName: string): string =>
  transformSync(source, {
    loader: 'ts',
    target: 'es2022',
    format: 'esm',
    sourcefile: fileName,
    logLevel: 'silent'
  }).code;

/** Path from `from` to `to`, using / as the separator */
const relativePath = (from: string, to: string): string => pathUtil.relative(from, to).split(pathUtil.sep).join('/');

const listFiles = (directory: string): string[] =>
  fs
    .readdirSync(directory, {recursive: true, withFileTypes: true})
    .filter((entry) => entry.isFile())
    .map((entry) => relativePath(directory, pathUtil.join(entry.parentPath, entry.name)))
    .sort();

/** eg. "/" -> "/index.html", "/development/globals" -> "/development/globals.html" */
const routeToOutputPath = (route: string): string => (route === '/' ? '/index.html' : `${route}.html`);

export interface FoundFile {
  type: string;
  contents: string | Buffer;
}

/**
 * Finds a file the same way GitHub Pages does.
 */
export const getFile = (files: Files, path: string): FoundFile | null => {
  for (const candidate of [path, `${path}.html`, `${path}index.html`]) {
    if (Object.hasOwn(files, candidate)) {
      const contents = files[candidate];
      if (contents !== undefined) {
        return {type: pathUtil.extname(candidate), contents};
      }
    }
  }
  return null;
};

export const exportFiles = async (files: Files, root: string): Promise<void> => {
  await fsPromises.rm(root, {recursive: true, force: true});
  for (const [path, contents] of Object.entries(files)) {
    const outputPath = pathUtil.join(root, path);
    await fsPromises.mkdir(pathUtil.dirname(outputPath), {recursive: true});
    await fsPromises.writeFile(outputPath, contents);
  }
};

interface SidebarInputItem {
  label?: string;
  link?: string;
  items?: SidebarInput;
}

type SidebarInput = Array<string | SidebarInputItem>;

interface SidebarItem {
  label: string | undefined;
  route: string | undefined;
  items: SidebarItem[] | undefined;
}

interface ShellData {
  title: string;
  route: string;
  bodyHTML: string;
  description?: string;
  noindex?: boolean;
  usesScratchblocks?: boolean;
}

export const build = (mode: Mode): Files => {
  const files: Files = {};
  const fileSources: Record<string, string> = {};
  const errors: string[] = [];
  const addFile = (path: string, contents: string | Buffer, source: string): void => {
    if (Object.hasOwn(files, path)) {
      errors.push(`${source}: ${path} is already used by ${fileSources[path] ?? 'unknown'}`);
      return;
    }
    files[path] = contents;
    fileSources[path] = source;
  };

  // In development, "Try this extension" links should load the local copy.
  const origin = mode === 'development' ? `http://localhost:${DEVELOPMENT_PORT}` : SITE_URL;

  for (const file of listFiles(staticRoot)) {
    const sourcePath = pathUtil.join(staticRoot, file);
    if (file.endsWith('.ts')) {
      addFile(`/${file.replace(/\.ts$/, '.js')}`, transpileStaticScript(fs.readFileSync(sourcePath, 'utf-8'), file), `static/${file}`);
    } else {
      addFile(`/${file}`, fs.readFileSync(sourcePath), `static/${file}`);
    }
  }

  addFile(
    '/assets/scratchblocks.js',
    fs.readFileSync(fileURLToPath(import.meta.resolve('@sailfish/scratchblocks'))),
    '@sailfish/scratchblocks'
  );

  const pages: Page[] = listFiles(docsRoot)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const name = `docs/${file}`;
      const sourcePath = pathUtil.join(docsRoot, file);
      const {frontMatter, markdown} = parseFrontMatter(fs.readFileSync(sourcePath, 'utf-8'), name);
      const id = file.replace(/\.md$/, '');
      const route = `/${id.replace(/(^|\/)index$/, '')}`;
      return {
        id,
        name,
        sourcePath,
        route,
        frontMatter,
        markdown,
        links: [],
        headingIds: [],
        html: '',
        description: '',
        title: '',
        sidebarLabel: '',
        searchSections: [],
        usesScratchblocks: false
      };
    });
  const pagesById = new Map(pages.map((page) => [page.id, page]));
  const pagesByRoute = new Map(pages.map((page) => [page.route, page]));
  const pagesByFile = new Map(pages.map((page) => [page.sourcePath, page]));

  for (const page of pages) {
    const result = renderDocs(page.markdown, {
      page,
      errors,
      origin,
      links: page.links,
      headingIds: page.headingIds,
      addExampleExtension: (name, code) => addFile(`/example-extensions/${name}.js`, code, page.name),
      getRouteForFile: (file) => pagesByFile.get(file)?.route,
      addImage: (file) => {
        const path = `/assets/docs/${relativePath(docsRoot, file)}`;
        // Multiple pages can use the same image
        if (!Object.hasOwn(files, path)) {
          addFile(path, fs.readFileSync(file), page.name);
        }
        return path;
      },
      usesScratchblocks: false
    });
    page.html = result.html;
    page.description = result.description;
    page.title = page.frontMatter['title'] || result.title;
    page.sidebarLabel = page.frontMatter['sidebar_label'] || page.title;
    page.searchSections = result.searchSections;
    page.usesScratchblocks = result.usesScratchblocks;
  }

  // sidebar.json has page IDs and categories like {"label": "...", "link": "page ID", "items": [...]}.
  // They become {label, route?, items?} for the template.
  const sidebarPages: Page[] = [];
  const resolveSidebar = (items: SidebarInput): SidebarItem[] =>
    items.map((item) => {
      const id = typeof item === 'string' ? item : item.link;
      const page = id ? pagesById.get(id) : undefined;
      if (id && !page) errors.push(`sidebar.json: unknown page ${id}`);
      if (page) sidebarPages.push(page);
      return {
        label: typeof item === 'string' ? page?.sidebarLabel : item.label,
        route: page?.route,
        items: typeof item !== 'string' && item.items ? resolveSidebar(item.items) : undefined
      };
    });
  const sidebar = resolveSidebar(JSON.parse(fs.readFileSync(sidebarPath, 'utf-8')) as SidebarInput);

  // Search results with the same score are shown in sidebar order, then the pages not in the sidebar.
  addFile(
    '/search-index.json',
    JSON.stringify(
      Array.from(new Set([...sidebarPages, ...pages]), (page) => ({
        title: page.title,
        route: page.route,
        sections: page.searchSections
      }))
    ),
    'search index'
  );

  const renderShell = (data: ShellData): string =>
    renderTemplate('page.ejs', {
      siteURL: SITE_URL,
      description: '',
      noindex: false,
      usesScratchblocks: false,
      ...data
    });

  const renderPage = ({contentHTML, ...data}: Omit<ShellData, 'bodyHTML'> & {contentHTML: string}): string =>
    renderShell({
      ...data,
      bodyHTML: renderTemplate('docs.ejs', {sidebar, route: data.route, contentHTML})
    });

  for (const page of pages) {
    const html = renderPage({
      title: page.title,
      description: page.description,
      route: page.route,
      contentHTML: page.html,
      usesScratchblocks: page.usesScratchblocks
    });
    addFile(routeToOutputPath(page.route), html, page.name);
  }

  const redirects = JSON.parse(fs.readFileSync(redirectsPath, 'utf-8')) as Record<string, string>;
  for (const [from, to] of Object.entries(redirects)) {
    if (!pagesByRoute.has(to)) {
      errors.push(`redirects.json: ${from} redirects to unknown page ${to}`);
    }
    addFile(routeToOutputPath(from), renderTemplate('redirect.ejs', {siteURL: SITE_URL, to}), 'redirects.json');
  }

  addFile(
    '/index.html',
    renderShell({
      title: 'Home',
      route: '/',
      bodyHTML: renderTemplate('home.ejs', {sidebar, route: '/'})
    }),
    'home page'
  );

  addFile(
    '/search.html',
    renderPage({
      title: 'Search',
      route: '/search',
      contentHTML: renderTemplate('search.ejs', {}),
      noindex: true
    }),
    'search page'
  );

  addFile(
    '/404.html',
    renderPage({
      title: 'Page Not Found',
      route: '/404',
      contentHTML: renderTemplate('not-found.ejs', {}),
      noindex: true
    }),
    '404 page'
  );

  addFile(
    '/sitemap.xml',
    renderTemplate('sitemap.ejs', {
      siteURL: SITE_URL,
      routes: ['/', ...pages.map((page) => page.route)].sort()
    }),
    'sitemap'
  );

  for (const page of pages) {
    for (const link of page.links) {
      const target = pagesByRoute.get(link.route);
      if (!getFile(files, link.route)) {
        errors.push(`${page.name}: broken link ${link.href}`);
      } else if (target && link.hash && !target.headingIds.includes(link.hash)) {
        errors.push(`${page.name}: link ${link.href} goes to missing heading #${link.hash}`);
      }
    }
  }

  if (errors.length) {
    throw new Error(`Build failed:\n${errors.map((error) => ` - ${error}`).join('\n')}`);
  }

  return files;
};

/**
 * Rebuilds whenever markdown files change.
 * @param callback Receives null if the build failed
 */
export const watch = (callback: (files: Files | null) => void): void => {
  const rebuild = (): void => {
    const start = Date.now();
    process.stdout.write(`[${new Date(start).toLocaleTimeString()}] Building... `);
    try {
      const files = build('development');
      console.log(`done in ${Date.now() - start}ms`);
      callback(files);
    } catch (error: unknown) {
      console.log('error');
      console.error(error);
      callback(null);
    }
  };

  let timeout: ReturnType<typeof setTimeout> | undefined;
  const scheduleRebuild = (): void => {
    clearTimeout(timeout);
    timeout = setTimeout(rebuild, 50);
  };

  for (const directory of [docsRoot, staticRoot, templatesRoot]) {
    fs.watch(directory, {recursive: true}, scheduleRebuild);
  }

  const rootFiles = [sidebarPath, redirectsPath].map((path) => pathUtil.basename(path));
  fs.watch(ROOT, (event, filename) => {
    if (filename && rootFiles.includes(filename)) {
      scheduleRebuild();
    }
  });

  rebuild();
};
