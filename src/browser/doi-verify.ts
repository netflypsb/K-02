import type { SourceMatch } from '../types/index.js';
import type { BrowserPool } from './pool.js';

const DOI_BASE_URL = 'https://doi.org';

function normalizeYear(rawDate: string | null): string | null {
  if (!rawDate) return null;
  const yearMatch = rawDate.match(/\b(19\d{2}|20\d{2})\b/);
  return yearMatch ? yearMatch[1] : null;
}

function buildMatchScore(
  hasTitle: boolean,
  hasAuthors: boolean,
  hasYear: boolean,
  hasDoi: boolean
): number {
  let score = 0.3; // baseline - we resolved the DOI so something exists
  if (hasTitle) score += 0.25;
  if (hasAuthors) score += 0.2;
  if (hasYear) score += 0.1;
  if (hasDoi) score += 0.15;
  return Math.min(score, 1.0);
}

export async function verifyDoi(
  pool: BrowserPool,
  doi: string
): Promise<SourceMatch | null> {
  let page;

  try {
    page = await pool.getPage();

    await pool.waitForRateLimit();

    const url = `${DOI_BASE_URL}/${encodeURIComponent(doi)}`;
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (!response) {
      return null;
    }

    // Wait for the redirect to complete and page to render
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000);

    const finalUrl = page.url();

    // Check for error pages (404, etc.)
    const statusCode = response.status();
    if (statusCode >= 400) {
      return null;
    }

    // Extract metadata from meta tags
    const metadata = await page.evaluate(() => {
      const getMeta = (name: string): string | null => {
        const selectors = [
          `meta[name="${name}"]`,
          `meta[name="citation_${name}"]`,
          `meta[property="og:${name}"]`,
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el?.getAttribute('content')) {
            return el.getAttribute('content');
          }
        }
        return null;
      };

      const getMetaList = (name: string): string[] => {
        const results: string[] = [];
        const elements = document.querySelectorAll(
          `meta[name="citation_${name}"], meta[name="${name}"]`
        );
        elements.forEach((el) => {
          const content = el.getAttribute('content');
          if (content) results.push(content);
        });
        return results;
      };

      // Try citation_* meta tags first (most reliable for academic papers)
      const title =
        getMeta('citation_title') || getMeta('title') || document.title || null;

      const authors = getMetaList('citation_author');
      const authorString = getMeta('citation_author'); // first author fallback

      const date =
        getMeta('citation_date') || getMeta('citation_publication_date') || getMeta('date');

      const journal =
        getMeta('citation_journal_title') || getMeta('citation_journal_abbrev') || null;

      const doiMeta = getMeta('citation_doi') || getMeta('doi');

      const publisher = getMeta('citation_publisher') || null;

      const volume = getMeta('citation_volume') || null;

      const firstPage = getMeta('citation_firstpage') || null;
      const lastPage = getMeta('citation_lastpage') || null;
      const pages = firstPage ? (lastPage ? `${firstPage}-${lastPage}` : firstPage) : null;

      // Also try to get article description for snippet
      const description =
        getMeta('citation_abstract') || getMeta('abstract') || getMeta('description');

      return {
        title,
        authors,
        authorString,
        date,
        journal,
        doi: doiMeta,
        publisher,
        volume,
        pages,
        description,
      };
    });

    if (!metadata.title && !metadata.authors.length && !metadata.date) {
      // Try to extract from page content as a fallback
      const fallbackData = await page.evaluate(() => {
        const h1 = document.querySelector('h1')?.textContent?.trim() || null;
        const title = document.title || null;
        return { h1, title };
      });

      if (!fallbackData.h1 && !fallbackData.title) {
        return null;
      }

      metadata.title = metadata.title || fallbackData.h1 || fallbackData.title;
    }

    const authors = metadata.authors.length > 0
      ? metadata.authors
      : metadata.authorString
        ? [metadata.authorString]
        : [];

    const year = normalizeYear(metadata.date);

    const snippet = metadata.description || metadata.journal || '';

    const matchScore = buildMatchScore(
      !!metadata.title,
      authors.length > 0,
      !!year,
      !!metadata.doi
    );

    return {
      url: finalUrl,
      title: metadata.title || '',
      snippet,
      matchScore,
      sourceType: 'doi',
      metadata: {
        ...(authors.length > 0 ? { authors: authors.join('; ') } : {}),
        ...(year ? { year } : {}),
        ...(metadata.journal ? { journal: metadata.journal } : {}),
        ...(metadata.doi ? { doi: metadata.doi } : {}),
        ...(metadata.publisher ? { publisher: metadata.publisher } : {}),
        ...(metadata.volume ? { volume: metadata.volume } : {}),
        ...(metadata.pages ? { pages: metadata.pages } : {}),
      },
    };
  } catch {
    return null;
  } finally {
    if (page) {
      await pool.closePage(page);
    }
  }
}

export async function verifyUrl(
  pool: BrowserPool,
  url: string
): Promise<SourceMatch | null> {
  let page;

  try {
    page = await pool.getPage();

    await pool.waitForRateLimit();

    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (!response) {
      return null;
    }

    const statusCode = response.status();
    if (statusCode >= 400) {
      return null;
    }

    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000);

    // Extract metadata from meta tags
    const metadata = await page.evaluate(() => {
      const getMeta = (name: string): string | null => {
        const selectors = [
          `meta[name="${name}"]`,
          `meta[name="citation_${name}"]`,
          `meta[property="og:${name}"]`,
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el?.getAttribute('content')) {
            return el.getAttribute('content');
          }
        }
        return null;
      };

      const getMetaList = (name: string): string[] => {
        const results: string[] = [];
        const elements = document.querySelectorAll(
          `meta[name="citation_${name}"], meta[name="${name}"]`
        );
        elements.forEach((el) => {
          const content = el.getAttribute('content');
          if (content) results.push(content);
        });
        return results;
      };

      const title =
        getMeta('citation_title') || getMeta('title') || document.title || null;

      const authors = getMetaList('citation_author');

      const date =
        getMeta('citation_date') ||
        getMeta('citation_publication_date') ||
        getMeta('date');

      const doi = getMeta('citation_doi') || getMeta('doi');

      const journal =
        getMeta('citation_journal_title') || getMeta('citation_journal_abbrev') || null;

      const publisher = getMeta('citation_publisher') || null;

      const description =
        getMeta('citation_abstract') || getMeta('abstract') || getMeta('description');

      return {
        title,
        authors,
        date,
        doi,
        journal,
        publisher,
        description,
      };
    });

    // Fall back to page title if no meta title found
    // metadata.title already includes document.title from page.evaluate
    if (!metadata.title) {
      // Try to get h1 as a last resort
      const h1Text = await page.evaluate(() => {
        return document.querySelector('h1')?.textContent?.trim() || '';
      });
      if (!h1Text) return null;
      metadata.title = h1Text;
    }

    const authors = metadata.authors;
    const year = normalizeYear(metadata.date);
    const snippet = metadata.description || metadata.journal || '';

    const matchScore = buildMatchScore(
      !!metadata.title,
      authors.length > 0,
      !!year,
      !!metadata.doi
    );

    return {
      url,
      title: metadata.title || '',
      snippet,
      matchScore,
      sourceType: 'web',
      metadata: {
        ...(authors.length > 0 ? { authors: authors.join('; ') } : {}),
        ...(year ? { year } : {}),
        ...(metadata.journal ? { journal: metadata.journal } : {}),
        ...(metadata.doi ? { doi: metadata.doi } : {}),
        ...(metadata.publisher ? { publisher: metadata.publisher } : {}),
      },
    };
  } catch {
    return null;
  } finally {
    if (page) {
      await pool.closePage(page);
    }
  }
}