import type { SearchHit } from '../types/index.js';
import type { BrowserPool } from './pool.js';

const GOOGLE_SEARCH_URL = 'https://www.google.com/search';

function extractYearFromSnippet(snippet: string): string | null {
  const yearMatch = snippet.match(/\b(19\d{2}|20\d{2})\b/);
  return yearMatch ? yearMatch[1] : null;
}

function extractAuthorsFromSnippet(snippet: string): string[] {
  // Attempt to extract author names from patterns like "Smith, J." or "J. Smith et al."
  const authorPatterns = [
    /([A-Z][a-z]+(?:\s+[A-Z]\.)+(?:\s+[A-Z][a-z]+)?)/g,
    /([A-Z]\.\s+(?:[A-Z]\.\s+)?[A-Z][a-z]+)/g,
    /([A-Z][a-z]+,\s+[A-Z]\.)/g,
  ];

  const authors: string[] = [];
  for (const pattern of authorPatterns) {
    let match;
    while ((match = pattern.exec(snippet)) !== null) {
      const author = match[1].trim();
      if (author && !authors.includes(author)) {
        authors.push(author);
      }
    }
  }

  return authors.slice(0, 5);
}

export async function searchWeb(
  pool: BrowserPool,
  query: string,
  maxResults: number = 10
): Promise<SearchHit[]> {
  const results: SearchHit[] = [];
  let page;

  try {
    page = await pool.getPage();

    await pool.waitForRateLimit();

    const encodedQuery = encodeURIComponent(query);
    const url = `${GOOGLE_SEARCH_URL}?q=${encodedQuery}&num=${Math.min(maxResults, 20)}`;

    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (!response) {
      return [];
    }

    // Check for consent/captcha pages
    const currentUrl = page.url();
    if (
      currentUrl.includes('captcha') ||
      currentUrl.includes('sorry/') ||
      currentUrl.includes('Consent')
    ) {
      return [];
    }

    // Try to accept consent dialog if present
    try {
      const consentButton = await page.$(
        'button#L2AGLb, button[aria-label*="Accept"], button[aria-label*="agree"], form[action] button'
      );
      if (consentButton) {
        await consentButton.click();
        await page.waitForLoadState('domcontentloaded');
        await page.waitForTimeout(1000);
      }
    } catch {
      // No consent dialog, continue
    }

    // Wait for search results
    try {
      await page.waitForSelector('#search, .g, [data-ved]', { timeout: 15000 });
    } catch {
      return [];
    }

    await page.waitForTimeout(500);

    // Parse organic search results
    const searchResults = await page.$$eval('.g', (elements) => {
      return elements
        .map((el) => {
          const titleEl = el.querySelector('h3');
          const linkEl = el.querySelector('a[href^="http"]');

          // Get snippet from various possible locations
          const snippetEl =
            el.querySelector('.Vwi3Pb, .st, [data-sncf], .IsZvec') ||
            el.querySelector('[style*="-webkit-line-clamp"]');

          const title = titleEl?.textContent?.trim() || '';
          const url = linkEl?.getAttribute('href') || '';
          const snippet = snippetEl?.textContent?.trim() || '';

          return { title, url, snippet };
        })
        .filter((r) => r.title && r.url);
    });

    for (const item of searchResults.slice(0, maxResults)) {
      const hit: SearchHit = {
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        authors: extractAuthorsFromSnippet(item.snippet),
        year: extractYearFromSnippet(item.snippet),
        venue: null,
        citations: null,
      };
      results.push(hit);
    }

    return results;
  } catch {
    return results;
  } finally {
    if (page) {
      await pool.closePage(page);
    }
  }
}