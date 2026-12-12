import * as fs from 'node:fs';
import * as pathUtil from 'node:path';
import ejs from 'ejs';

const templatesRoot = pathUtil.join(import.meta.dirname, 'templates');

const renderTemplate = (name: string, data: Record<string, unknown>): string => {
  const path = pathUtil.join(templatesRoot, name);
  const inputEJS = fs.readFileSync(path, 'utf-8');
  return ejs.render(inputEJS, data, {
    // Needed for include()
    filename: path
  });
};

export default renderTemplate;
