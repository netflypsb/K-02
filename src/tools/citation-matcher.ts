import type { Citation, SearchHit } from '../types/index.js';

/**
 * Compute a fuzzy match score between a parsed Citation and a SearchHit.
 * Returns a value between 0 and 1, combining title (0.5), author (0.3), and year (0.2).
 */
export function matchCitation(citation: Citation, hit: SearchHit): number {
  const titleScore = matchTitle(citation.title, hit.title);
  const authorScore = matchAuthors(citation.authors, hit.authors);
  const yearScore = matchYear(citation.year, hit.year);

  return titleScore * 0.5 + authorScore * 0.3 + yearScore * 0.2;
}

/**
 * Title matching via word overlap, ignoring case and punctuation.
 */
function matchTitle(a: string, b: string): number {
  const wordsA = extractWords(a);
  const wordsB = extractWords(b);

  if (wordsA.length === 0 && wordsB.length === 0) return 1;
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const setB = new Set(wordsB);
  const matches = wordsA.filter((w) => setB.has(w)).length;
  return matches / Math.max(wordsA.length, wordsB.length);
}

/**
 * Author matching with last-name priority and fuzzy tolerance.
 */
function matchAuthors(citationAuthors: string[], hitAuthors: string[]): number {
  if (citationAuthors.length === 0 && hitAuthors.length === 0) return 1;
  if (citationAuthors.length === 0 || hitAuthors.length === 0) return 0;

  const lastNamesA = citationAuthors.map((a) => extractLastName(a).toLowerCase());
  const lastNamesB = hitAuthors.map((a) => extractLastName(a).toLowerCase());

  let matched = 0;
  for (const name of lastNamesA) {
    if (lastNamesB.some((b) => b === name || levenshtein(name, b) <= 1)) {
      matched++;
    }
  }

  return matched / Math.max(lastNamesA.length, lastNamesB.length);
}

/**
 * Year matching: exact match yields 1, off-by-one yields 0.5, otherwise 0.
 */
function matchYear(a: string | null, b: string | null): number {
  if (a === null && b === null) return 1;
  if (a === null || b === null) return 0.5;

  const yearA = parseInt(a, 10);
  const yearB = parseInt(b, 10);

  if (isNaN(yearA) || isNaN(yearB)) return 0;

  if (yearA === yearB) return 1;
  if (Math.abs(yearA - yearB) === 1) return 0.5;
  return 0;
}

/**
 * Extract significant words from a string, stripping punctuation and
 * converting to lowercase.
 */
function extractWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

/**
 * Extract last name from an author string.
 * Handles formats like "Smith, John", "John Smith", "Smith J.", "Smith, J. A."
 */
function extractLastName(author: string): string {
  const trimmed = author.trim();
  if (trimmed.includes(',')) {
    // "Smith, John" or "Smith, J. A."
    return trimmed.split(',')[0].trim();
  }
  // "John Smith" -> take last word
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1];
}

/**
 * Compute Levenshtein distance between two strings.
 */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0) as number[]);

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }

  return dp[m][n];
}