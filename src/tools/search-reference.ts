import type {
  SearchReferenceParams,
  SearchResult,
  SearchHit,
} from '../types/index.js';
import { BrowserPool } from '../browser/pool.js';
import { searchScholar, searchWeb } from '../browser/index.js';

export async function handleSearchReference(
  params: SearchReferenceParams,
): Promise<SearchResult> {
  const { query, authors, title, year, maxResults = 10 } = params;

  const searchQuery = buildQuery(query, authors, title, year);
  const pool = BrowserPool.getInstance();

  let results: SearchHit[] = [];
  let searchEngine = 'scholar';

  // Try Scholar first
  try {
    results = await searchScholar(pool, searchQuery, maxResults);
  } catch {
    // Fall back to web search
    searchEngine = 'web';
  }

  // If scholar returned few results, augment with web search
  if (results.length < maxResults) {
    try {
      const webResults = await searchWeb(pool, searchQuery, maxResults - results.length);
      results = [...results, ...webResults];
    } catch {
      // If both failed and we still have no results, that's ok
    }
  }

  return {
    query: searchQuery,
    results,
    totalResults: results.length,
    searchEngine,
  };
}

function buildQuery(
  query: string,
  authors?: string[],
  title?: string,
  year?: string,
): string {
  const parts: string[] = [];

  if (query) {
    parts.push(query);
  }

  if (authors && authors.length > 0) {
    parts.push(authors.join(' '));
  }

  if (title) {
    parts.push(`"${title}"`);
  }

  if (year) {
    parts.push(year);
  }

  return parts.join(' ');
}