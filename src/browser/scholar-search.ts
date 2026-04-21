import type { SearchHit } from '../types/index.js';
import type { BrowserPool } from './pool.js';

const SCHOLAR_BASE_URL = 'https://scholar.google.com/scholar';

function extractCitationCount(citationText: string | null): number | null {
  if (!citationText) return null;
  const match = citationText.match(/(\d[\d,]*)/);
  if (match) {
    return parseInt(match[1].replace(/,/g, ''), 10);
  }
  return null;
}

function extractYearFromSnippet(snippet: string): string | null {
  const yearMatch = snippet.match(/\b(19\d{2}|20\d{2})\b/);
  return yearMatch ? yearMatch[1] : null;
}

function extractAuthorsFromRow(authorText: string): string[] {
  if (!authorText) return [];
  // Author text is typically like "A Smith, B Jones, ... - Journal, 2020"
  const parts = authorText.split(' - ')[0];
  if (!parts) return [];
  return parts
    .split(',')
    .map((a) => a.trim())
    .filter((a) => a.length > 0 && !/^\d{4}$/.test(a));
}

function extractVenueFromRow(rowText: string): string | null {
  const venueMatch = rowText.match(/-\s+([^,]+(?:,\s+\d{4})?)/);
  if (venueMatch) {
    const venue = venueMatch[1].trim();
    // Remove trailing year if present
    return venue.replace(/,\s*\d{4}$/, '').trim() || null;
  }
  return null;
}

export async function searchScholar(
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
    const url = `${SCHOLAR_BASE_URL}?q=${encodedQuery}&num=${Math.min(maxResults, 20)}`;

    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (!response) {
      return [];
    }

    // Check for CAPTCHA or consent pages
    const currentUrl = page.url();
    if (
      currentUrl.includes('captcha') ||
      currentUrl.includes('sorry/') ||
      currentUrl.includes('Consent') ||
      currentUrl.includes('google.com/sorry')
    ) {
      return [];
    }

    // Check for CAPTCHA elements on the page
    const captchaPresent = await page.$('iframe[src*="captcha"], #captcha, .captcha, form[action*="captcha"]');
    if (captchaPresent) {
      return [];
    }

    // Wait for search results to appear
    try {
      await page.waitForSelector('.gs_r.gs_or, .gs_ri', { timeout: 15000 });
    } catch {
      // No results found or page structure changed
      return [];
    }

    // Allow a small delay for rendering
    await page.waitForTimeout(500);

    const searchResults = await page.$$eval('.gs_r.gs_or', (elements) => {
      return elements.map((el) => {
        const titleEl = el.querySelector('.gs_rt a, .gs_rt .gs_ggsL a');
        const titleTextEl = el.querySelector('.gs_rt');
        const snippetEl = el.querySelector('.gs_rs');
        const authorLineEl = el.querySelector('.gs_a');
        const citationEl = el.querySelector('.gs_fl a[href*="cites"]');

        const title = titleTextEl?.textContent?.trim() || titleEl?.textContent?.trim() || '';
        const url = titleEl?.getAttribute('href') || '';
        const snippet = snippetEl?.textContent?.trim() || '';
        const authorLine = authorLineEl?.textContent?.trim() || '';
        const citationText = citationEl?.textContent?.trim() || '';

        return { title, url, snippet, authorLine, citationText };
      });
    });

    for (const item of searchResults.slice(0, maxResults)) {
      if (!item.title) continue;

      const hit: SearchHit = {
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        authors: extractAuthorsFromRow(item.authorLine),
        year: extractYearFromSnippet(item.authorLine) || extractYearFromSnippet(item.snippet),
        venue: extractVenueFromRow(item.authorLine),
        citations: extractCitationCount(item.citationText),
      };
      results.push(hit);
    }

    // Handle "show more" if we need more results
    if (results.length < maxResults) {
      const hasMoreButton = await page.$('#gs_nm_ld button, .gs_ico.gs_ico_nav_arrow');
      if (hasMoreButton) {
        await pool.waitForRateLimit();
        await hasMoreButton.click().catch(() => {});
        try {
          await page.waitForSelector('.gs_r.gs_or, .gs_ri', { timeout: 10000 });
        } catch {
          // No more results loaded
        }
      }
    }

    return results;
  } catch {
    // Return whatever we have so far on error
    return results;
  } finally {
    if (page) {
      await pool.closePage(page);
    }
  }
}