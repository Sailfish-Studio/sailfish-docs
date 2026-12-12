// 所有对外服务地址的唯一来源。业务代码不再硬编码域名，部署时可以用环境变量覆盖。
const env = process.env;

const pick = (key: string, fallback: string): string => env[key] || fallback;

export const SAILFISH_WEBSITE = pick('SAILFISH_WEBSITE', 'https://sailfish.studio');
export const DOCS_ORIGIN = pick('SAILFISH_DOCS_ORIGIN', 'https://docs.sailfish.studio');
export const EXTENSIONS_ORIGIN = pick('SAILFISH_EXTENSIONS_ORIGIN', 'https://extensions.sailfish.studio');
export const EDITOR_ORIGIN = pick('SAILFISH_EDITOR_ORIGIN', `${SAILFISH_WEBSITE}/editor`);
export const PACKAGER_ORIGIN = pick('SAILFISH_PACKAGER_ORIGIN', 'https://packager.sailfish.studio');
export const DESKTOP_ORIGIN = pick('SAILFISH_DESKTOP_ORIGIN', 'https://desktop.sailfish.studio');
export const ORG_GITHUB_URL = 'https://github.com/Sailfish-Studio';
export const ISSUES_URL = `${ORG_GITHUB_URL}/sailfish-docs/issues/new`;
