export type Mode = 'development' | 'production';

/** A virtual file tree keyed by the path the file will be served at. */
export type Files = Record<string, string | Buffer>;

export interface Link {
  href: string;
  route: string;
  hash: string;
}

export interface SearchSection {
  id: string;
  heading: string;
  text: string;
}

/** A markdown page after it has been parsed, rendered and added to the sidebar. */
export interface Page {
  id: string;
  /** Source path relative to the docs folder, eg. "development/getting-started.md" */
  name: string;
  sourcePath: string;
  route: string;
  frontMatter: Record<string, string>;
  markdown: string;
  links: Link[];
  headingIds: string[];
  html: string;
  description: string;
  title: string;
  sidebarLabel: string;
  searchSections: SearchSection[];
  usesScratchblocks: boolean;
}

/** The environment object passed through markdown-it rules. */
export interface RenderEnv {
  page: Page;
  errors: string[];
  origin: string;
  links: Link[];
  headingIds: string[];
  addExampleExtension: (name: string, code: string) => void;
  getRouteForFile: (file: string) => string | undefined;
  addImage: (file: string) => string;
  usesScratchblocks: boolean;
}

export interface RenderedDocs {
  html: string;
  title: string;
  description: string;
  searchSections: SearchSection[];
  usesScratchblocks: boolean;
}
