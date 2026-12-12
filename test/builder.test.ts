import {describe, expect, test} from 'vitest';
import {getFile} from '../builder/builder.ts';
import {escapeHTML, removeHighlightComments} from '../builder/highlight.ts';
import {parseFrontMatter} from '../builder/render-docs.ts';
import type {Files} from '../builder/types.ts';

describe('getFile', () => {
  const files: Files = {
    '/index.html': '<html>home</html>',
    '/guide.html': '<html>guide</html>',
    '/search-index.json': '[]'
  };

  test('resolves routes like GitHub Pages', () => {
    expect(getFile(files, '/')?.contents).toBe('<html>home</html>');
    expect(getFile(files, '/guide')?.type).toBe('.html');
    expect(getFile(files, '/search-index.json')?.contents).toBe('[]');
    expect(getFile(files, '/missing')).toBeNull();
  });
});

describe('parseFrontMatter', () => {
  test('parses title and sidebar_label', () => {
    const source = '---\ntitle: Hello\nsidebar_label: Hi\n---\n# Hello\n';
    expect(parseFrontMatter(source, 'test.md')).toEqual({
      frontMatter: {title: 'Hello', sidebar_label: 'Hi'},
      markdown: '# Hello\n'
    });
  });

  test('passes through pages without front matter', () => {
    expect(parseFrontMatter('# Hello\n', 'test.md')).toEqual({frontMatter: {}, markdown: '# Hello\n'});
  });
});

describe('highlight helpers', () => {
  test('removes highlight comments', () => {
    const result = removeHighlightComments('line 1\n// highlight-next-line\nline 2\n// highlight-start\nline 3\n// highlight-end\n');
    expect(result.code).toBe('line 1\nline 2\nline 3');
    expect([...result.highlightedLines].sort()).toEqual([1, 2]);
  });

  test('escapes HTML', () => {
    expect(escapeHTML('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});
