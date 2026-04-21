import { describe, it, expect } from 'vitest';
import { handleVerifyCitation } from '../src/tools/verify-citation.js';
import { handleBatchVerify } from '../src/tools/batch-verify.js';
import { handleSearchReference } from '../src/tools/search-reference.js';

describe('handleVerifyCitation', () => {
  it('returns error status for citations that cannot be found', async () => {
    // Using a very obscure/obviously-fake citation
    const result = await handleVerifyCitation({
      citation: 'Xyzwvu, A. B. (2099). Quantum banana peeling on Mars. Journal of Fake Stuff, 999, 1-10.',
      searchDepth: 'quick',
    });

    expect(result).toBeDefined();
    expect(result.citation).toBeDefined();
    expect(result.citation.raw).toContain('Xyzwvu');
    expect(result.status).toMatch(/not-found|error|partially-verified/);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
    expect(Array.isArray(result.sources)).toBe(true);
    expect(Array.isArray(result.errors)).toBe(true);
  }, 120000);

  it('parses DOI from citation text', async () => {
    const result = await handleVerifyCitation({
      citation: 'Some Author (2020). Title. Journal, 1, 1-10. doi:10.1038/s41586-020-2649-2',
      searchDepth: 'quick',
    });

    expect(result).toBeDefined();
    expect(result.citation.doi).toContain('10.1038');
  });
});

describe('handleBatchVerify', () => {
  it('processes multiple citations', async () => {
    const results = await handleBatchVerify({
      citations: [
        'Smith, J. (2020). Machine Learning. Journal, 1, 1-10.',
        'Jones, K. (2019). Deep Learning. Nature, 2, 20-30.',
      ],
      searchDepth: 'quick',
      concurrency: 1,
    });

    expect(results).toHaveLength(2);
    expect(results[0].citation).toBeDefined();
    expect(results[1].citation).toBeDefined();
  }, 180000);
});

describe('handleSearchReference', () => {
  it('builds search query from params', async () => {
    const result = await handleSearchReference({
      query: 'machine learning',
      authors: ['Smith'],
      year: '2020',
      maxResults: 3,
    });

    expect(result).toBeDefined();
    expect(result.query).toBeDefined();
    expect(result.query).toContain('machine learning');
    expect(Array.isArray(result.results)).toBe(true);
    expect(typeof result.totalResults).toBe('number');
  }, 120000);
});