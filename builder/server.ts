import express from 'express';
import type {Express} from 'express';
import {DEVELOPMENT_PORT, getFile, watch} from './builder.ts';
import type {Files} from './types.ts';

/**
 * Creates the development server. `getFiles` is called for every request so that rebuilds are picked up
 * without restarting the process (and so tests can inject a pre-built site).
 */
export const createApp = (getFiles: () => Files | null): Express => {
  const app = express();
  app.set('x-powered-by', false);

  app.use((req, res, next) => {
    // If we don't tell the browser not to cache files, it does by default, and people will get confused when
    // changes aren't being applied if they don't do a reload without cache.
    res.setHeader('Cache-Control', 'no-store');

    // Allows the editor to load the example extensions, same as GitHub Pages.
    res.setHeader('Access-Control-Allow-Origin', '*');

    next();
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    const files = getFiles();
    if (!files) {
      res.contentType('text/plain');
      res.status(500);
      res.send('500 Build did not succeed');
      return;
    }

    let file = null;
    try {
      file = getFile(files, decodeURIComponent(req.path));
    } catch {
      // Malformed percent-encoding
    }
    if (!file) {
      file = getFile(files, '/404.html');
      res.status(404);
    }

    if (file) {
      res.contentType(file.type);
      res.send(file.contents);
    } else {
      res.contentType('text/plain');
      res.status(404);
      res.send('404 Not Found');
    }
  });

  return app;
};

const isMain = (import.meta as ImportMeta & {main?: boolean}).main === true;

if (isMain) {
  let mostRecentBuild: Files | null = null;
  watch((files) => {
    mostRecentBuild = files;
  });

  const app = createApp(() => mostRecentBuild);
  app.listen(DEVELOPMENT_PORT, () => {
    console.log(`Development server is ready on http://localhost:${DEVELOPMENT_PORT}/`);
  });
}
