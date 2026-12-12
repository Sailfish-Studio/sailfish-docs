import * as Prism from 'prismjs';
import loadLanguages from 'prismjs/components/index.js';

loadLanguages(['javascript', 'json', 'bash', 'python', 'markup']);

const LANGUAGES: Record<string, string> = {
  js: 'javascript',
  json: 'json',
  bash: 'bash',
  py: 'python',
  html: 'markup'
};

export const escapeHTML = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export interface HighlightedCode {
  code: string;
  highlightedLines: Set<number>;
}

/**
 * Lines between "// highlight-start" and "// highlight-end" and the line after "// highlight-next-line"
 * are highlighted. This removes those comments and returns which lines to highlight.
 */
export const removeHighlightComments = (code: string): HighlightedCode => {
  const highlightedLines = new Set<number>();
  let inHighlight = false;
  let highlightNext = false;
  const lines: string[] = [];
  for (const line of code.replace(/\n+$/, '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '// highlight-start') {
      inHighlight = true;
    } else if (trimmed === '// highlight-end') {
      inHighlight = false;
    } else if (trimmed === '// highlight-next-line') {
      highlightNext = true;
    } else {
      if (inHighlight || highlightNext) highlightedLines.add(lines.length);
      highlightNext = false;
      lines.push(line);
    }
  }
  return {
    code: lines.join('\n'),
    highlightedLines
  };
};

/**
 * Prism tokens such as block comments can span multiple lines, so the spans that are
 * open at the end of a line have to be closed and then reopened on the next line.
 * @param html Prism output, which only contains <span> tags and escaped text
 */
const splitLines = (html: string): string[] => {
  const lines: string[] = [];
  const openTags: string[] = [];
  let line = '';
  for (const match of html.matchAll(/<span[^>]*>|<\/span>|\n|[^<\n]+/g)) {
    const part = match[0];
    if (part === '\n') {
      lines.push(line + '</span>'.repeat(openTags.length));
      line = openTags.join('');
    } else {
      if (part.startsWith('<span')) openTags.push(part);
      else if (part === '</span>') openTags.pop();
      line += part;
    }
  }
  lines.push(line);
  return lines;
};

export interface RenderCodeBlockOptions {
  highlightedLines?: Set<number>;
  lineNumbers?: boolean;
  titleHTML?: string;
}

/**
 * @param code Code with highlight comments already removed
 * @param language Empty for plain text
 */
export const renderCodeBlock = (
  code: string,
  language: string,
  options: RenderCodeBlockOptions = {}
): string => {
  let html: string;
  if (language) {
    const prismLanguage = LANGUAGES[language];
    if (!prismLanguage) {
      throw new Error(`Unknown code block language: ${language}`);
    }
    const grammar = Prism.languages[prismLanguage];
    if (!grammar) {
      throw new Error(`Prism language was not loaded: ${prismLanguage}`);
    }
    html = Prism.highlight(code, grammar, prismLanguage);
  } else {
    html = escapeHTML(code);
  }

  const linesHTML = splitLines(html)
    .map((line, i) => {
      const className = options.highlightedLines?.has(i) ? 'line highlighted' : 'line';
      return `<span class="${className}">${line}<br></span>`;
    })
    .join('');

  const title = options.titleHTML ? `<div class="code-title">${options.titleHTML}</div>` : '';
  const preClass = options.lineNumbers ? ' class="line-numbers"' : '';
  return `<div class="code-block">${title}<pre${preClass} tabindex="0"><code>${linesHTML}</code></pre></div>\n`;
};
