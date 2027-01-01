import { findBrowser } from './chrome.mjs'; process.exit(findBrowser() ? 0 : 1);
