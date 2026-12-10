import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CONTACT_API_META_NAME = 'portfolio-contact-api-url';
const DEFAULT_INDEX_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'dist',
  'portfolio',
  'browser',
  'index.html',
);

function escapeHtmlAttr(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Validates the optional build-time public contact endpoint URL.
 * Returns null when unset (the frontend defaults to `/api/contact`).
 */
export function validatePublicContactUrl(rawValue) {
  if (rawValue === undefined || rawValue === null) return null;
  const trimmed = String(rawValue).trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      throw new Error('PUBLIC_CONTACT_API_URL must not be a protocol-relative URL');
    }
    return trimmed;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`PUBLIC_CONTACT_API_URL is not a valid URL: "${trimmed}"`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('PUBLIC_CONTACT_API_URL must not contain credentials');
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]');

  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('PUBLIC_CONTACT_API_URL must use https:// (or http://localhost for local testing)');
  }

  return parsed.toString();
}

export function injectContactApiMeta(html, contactApiUrl) {
  const existingPattern = new RegExp(
    `\\s*<meta\\s+name="${CONTACT_API_META_NAME}"[^>]*>`,
    'i',
  );
  const cleaned = html.replace(existingPattern, '');

  if (!contactApiUrl) {
    return cleaned;
  }

  const metaTag = `  <meta name="${CONTACT_API_META_NAME}" content="${escapeHtmlAttr(contactApiUrl)}">\n`;
  if (!/<\/head>/i.test(cleaned)) {
    throw new Error('Cannot inject contact API meta tag: </head> not found in index.html');
  }

  return cleaned.replace(/<\/head>/i, `${metaTag}</head>`);
}

export async function runInjectPublicConfig({
  indexPath = DEFAULT_INDEX_PATH,
  publicContactApiUrl = process.env.PUBLIC_CONTACT_API_URL,
} = {}) {
  const validatedUrl = validatePublicContactUrl(publicContactApiUrl);
  const html = await readFile(indexPath, 'utf8');
  const updated = injectContactApiMeta(html, validatedUrl);

  if (updated !== html) {
    await writeFile(indexPath, updated, 'utf8');
  }

  return validatedUrl;
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const configured = await runInjectPublicConfig();
  if (configured) {
    console.log(`[public-config] Injected ${CONTACT_API_META_NAME}=${configured}`);
  }
}
