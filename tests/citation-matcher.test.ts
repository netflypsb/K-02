import { describe, it, expect } from 'vitest';
import { matchCitation } from '../src/tools/citation-matcher.js';
import type { Citation, SearchHit } from '../src/types/index.js';

describe('matchCitation', () => {
  it('returns 1 for exact matches', () => {
    const citation: Citation = {
      raw: 'Smith, J. (2020). Test Title. Journal, 1, 1-10.',
      authors: ['Smith, J.'],
      title: 'Test Title',
      year: '2020',
      journal: 'Journal',
      doi: null,
      url: null,
      volume: '1',
      pages: '1-10',
      publisher: null,
      citationType: 'article',
    };

    const hit: SearchHit = {
      title: 'Test Title',
      url: 'https://example.com',
      snippet: 'A test paper',
      authors: ['Smith, J.'],
      year: '2020',
      venue: 'Journal',
      citations: 10,
    };

    const score = matchCitation(citation, hit);
    expect(score).toBeGreaterThanOrEqual(0.8);
  });

  it('returns lower score for partial title match', () => {
    const citation: Citation = {
      raw: 'Smith, J. (2020). Machine Learning for Citation Verification.',
      authors: ['Smith, J.'],
      title: 'Machine Learning for Citation Verification',
      year: '2020',
      journal: null,
      doi: null,
      url: null,
      volume: null,
      pages: null,
      publisher: null,
      citationType: 'article',
    };

    const hit: SearchHit = {
      title: 'Machine Learning for Document Analysis',
      url: 'https://example.com',
      snippet: '',
      authors: ['Smith, J.'],
      year: '2020',
      venue: null,
      citations: null,
    };

    const score = matchCitation(citation, hit);
    expect(score).toBeGreaterThan(0.3);
    expect(score).toBeLessThan(0.9);
  });

  it('returns low score for mismatched citations', () => {
    const citation: Citation = {
      raw: 'Smith, J. (2020). Quantum Computing.',
      authors: ['Smith, J.'],
      title: 'Quantum Computing',
      year: '2020',
      journal: null,
      doi: null,
      url: null,
      volume: null,
      pages: null,
      publisher: null,
      citationType: 'article',
    };

    const hit: SearchHit = {
      title: 'Organic Farming Techniques',
      url: 'https://example.com',
      snippet: '',
      authors: ['Brown, K.'],
      year: '2015',
      venue: null,
      citations: null,
    };

    const score = matchCitation(citation, hit);
    expect(score).toBeLessThan(0.3);
  });

  it('handles missing authors gracefully', () => {
    const citation: Citation = {
      raw: 'Unknown (2020). Some Title.',
      authors: [],
      title: 'Some Title',
      year: '2020',
      journal: null,
      doi: null,
      url: null,
      volume: null,
      pages: null,
      publisher: null,
      citationType: 'article',
    };

    const hit: SearchHit = {
      title: 'Some Title',
      url: 'https://example.com',
      snippet: '',
      authors: [],
      year: '2020',
      venue: null,
      citations: null,
    };

    const score = matchCitation(citation, hit);
    expect(score).toBeGreaterThan(0);
  });

  it('handles missing year gracefully', () => {
    const citation: Citation = {
      raw: 'Smith. Some Title.',
      authors: ['Smith, J.'],
      title: 'Some Title',
      year: null,
      journal: null,
      doi: null,
      url: null,
      volume: null,
      pages: null,
      publisher: null,
      citationType: 'article',
    };

    const hit: SearchHit = {
      title: 'Some Title',
      url: 'https://example.com',
      snippet: '',
      authors: ['Smith, J.'],
      year: null,
      venue: null,
      citations: null,
    };

    const score = matchCitation(citation, hit);
    expect(score).toBeGreaterThanOrEqual(0.5);
  });
});