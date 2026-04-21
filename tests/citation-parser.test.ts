import { describe, it, expect } from 'vitest';
import { parseCitation, handleExtractCitations } from '../src/tools/extract-citations.js';

describe('parseCitation', () => {
  it('parses APA format citation', () => {
    const text = 'Smith, J. A., & Jones, B. C. (2020). Machine learning for citation verification. Journal of AI Research, 15(3), 234-256. doi:10.1234/jair.2020.015';
    const citation = parseCitation(text);

    expect(citation.authors.length).toBeGreaterThan(0);
    expect(citation.year).toBe('2020');
    expect(citation.doi).toContain('10.1234');
    expect(citation.citationType).toBeDefined();
  });

  it('parses MLA format citation', () => {
    const text = 'Smith, John. Machine Learning for Citation Verification. Oxford University Press, 2020.';
    const citation = parseCitation(text);

    expect(citation.authors.length).toBeGreaterThan(0);
    expect(citation.year).toBe('2020');
    expect(citation.publisher).toBeDefined();
  });

  it('parses Chicago format citation with "In"', () => {
    const text = 'Smith, John. "Citation Verification." In Jones, Bob. Handbook of AI. MIT Press, 2019.';
    const citation = parseCitation(text);

    expect(citation.citationType).toBe('book-chapter');
  });

  it('parses Harvard format citation', () => {
    const text = 'Smith, J. (2020) Machine learning for citation verification, Journal of AI Research, 15, 234-256.';
    const citation = parseCitation(text);

    expect(citation.year).toBe('2020');
  });

  it('extracts DOI from text', () => {
    const text = 'See https://doi.org/10.1038/s41586-020-2649-2 for details';
    const citation = parseCitation(text);

    expect(citation.doi).toBe('10.1038/s41586-020-2649-2');
  });

  it('extracts URL from text', () => {
    const text = 'Smith, J. (2020). Some title. https://example.com/paper.pdf';
    const citation = parseCitation(text);

    expect(citation.url).toContain('example.com');
  });

  it('handles unknown format gracefully', () => {
    const text = 'Some random text without a clear citation format';
    const citation = parseCitation(text);

    expect(citation.raw).toBe(text);
    expect(citation.citationType).toBeDefined();
  });

  it('detects webpage citation type', () => {
    const text = 'https://example.com/article about something';
    const citation = parseCitation(text);

    expect(citation.citationType).toBe('webpage');
  });

  it('detects conference citation type', () => {
    const text = 'Smith, J. (2020). Deep learning for citations. Proceedings of the Conference on AI, 15, 234-256.';
    const citation = parseCitation(text);

    expect(citation.citationType).toBe('conference');
  });
});

describe('handleExtractCitations', () => {
  it('extracts multiple citations from text', async () => {
    const text = `Smith, J. A. (2020). Machine learning for citation verification. Journal of AI Research, 15(3), 234-256.

Jones, B. C., & Lee, K. D. (2019). Deep learning approaches. Nature Machine Intelligence, 2, 123-135. doi:10.1038/s42256-019-0123`;

    const result = await handleExtractCitations({ text });

    expect(result.citations.length).toBeGreaterThanOrEqual(2);
    expect(result.totalFound).toBeGreaterThanOrEqual(2);
  });

  it('handles single citation', async () => {
    const text = 'Smith, J. A. (2020). Machine learning for citation verification. Journal of AI Research, 15(3), 234-256.';
    const result = await handleExtractCitations({ text });

    expect(result.citations.length).toBeGreaterThanOrEqual(1);
  });

  it('handles empty text', async () => {
    const result = await handleExtractCitations({ text: '' });
    expect(result.citations).toBeDefined();
  });

  it('filters by format when specified', async () => {
    const text = `Smith, J. A. (2020). Machine learning. Journal of AI, 15, 234-256.

Brown, R. Deep Learning. MIT Press, 2021.`;

    const result = await handleExtractCitations({ text, formats: ['apa'] });
    expect(result.citations).toBeDefined();
  });
});