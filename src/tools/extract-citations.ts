import type {
  Citation,
  CitationFormat,
  CitationType,
  ExtractCitationsParams,
  ExtractedCitations,
} from '../types/index.js';

// ---------------------------------------------------------------------------
// Tool handler
// ---------------------------------------------------------------------------

export async function handleExtractCitations(
  params: ExtractCitationsParams,
): Promise<ExtractedCitations> {
  const { text, formats } = params;

  const detectedFormats = formats ?? detectFormats(text);
  const citations: Citation[] = [];
  let primaryFormat: CitationFormat | 'mixed' | 'unknown' = 'unknown';

  for (const fmt of detectedFormats) {
    const parsed = extractByFormat(text, fmt);
    for (const c of parsed) {
      if (!citations.some((existing) => existing.raw === c.raw)) {
        citations.push(c);
      }
    }
  }

  if (citations.length > 0) {
    const formatSet = new Set(citations.map((c) => inferFormat(c)));
    if (formatSet.size === 1) {
      primaryFormat = formatSet.values().next().value!;
    } else {
      primaryFormat = 'mixed';
    }
  }

  return {
    citations,
    totalFound: citations.length,
    format: primaryFormat,
  };
}

// ---------------------------------------------------------------------------
// Public citation parser
// ---------------------------------------------------------------------------

export function parseCitation(text: string): Citation {
  const trimmed = text.trim();

  // Try each format in order of specificity
  const parsers: Array<{ test: (t: string) => boolean; parse: (t: string) => Citation }> = [
    { test: isApa, parse: parseApa },
    { test: isChicago, parse: parseChicago },
    { test: isHarvard, parse: parseHarvard },
    { test: isMla, parse: parseMla },
  ];

  for (const { test, parse } of parsers) {
    if (test(trimmed)) {
      return parse(trimmed);
    }
  }

  // Fallback: extract whatever we can
  return parseFallback(trimmed);
}

// ---------------------------------------------------------------------------
// Format detection
// ---------------------------------------------------------------------------

function detectFormats(text: string): CitationFormat[] {
  const formats: CitationFormat[] = [];

  if (isApa(text)) formats.push('apa');
  if (isMla(text)) formats.push('mla');
  if (isChicago(text)) formats.push('chicago');
  if (isHarvard(text)) formats.push('harvard');

  // If no specific format detected, try all
  if (formats.length === 0) {
    formats.push('apa', 'mla', 'chicago', 'harvard');
  }

  return formats;
}

function isApa(text: string): boolean {
  // APA typically: Author, A. B. (Year). Title. Journal, Vol(Pages).
  return /\w+,\s+[A-Z]\..*?\(\d{4}\)/.test(text);
}

function isMla(text: string): boolean {
  // MLA typically: Author. Title. Publisher, Year.
  // No parenthesized year near the start
  return !isApa(text) && !isHarvard(text) && /^\s*[A-Z][a-z]+.*?\.\s+.*?\.\s+.*?,\s*\d{4}/.test(text);
}

function isChicago(text: string): boolean {
  // Chicago: Author. Title. In Editor, Editor. Book Title. Publisher, Year.
  return /\bIn\s+[A-Z]/.test(text);
}

function isHarvard(text: string): boolean {
  // Harvard: Author (Year) Title, Journal, Volume, Pages.
  return /^\s*[A-Z][a-z]+\s*\(\d{4}\)/.test(text);
}

// ---------------------------------------------------------------------------
// Format-specific parsers
// ---------------------------------------------------------------------------

function parseApa(text: string): Citation {
  // Author, A. B. (Year). Title. Journal, Volume(Pages). doi/URL
  const authorMatch = text.match(/^(.+?)\s*\(\d{4}\)/);
  const yearMatch = text.match(/\((\d{4})\)/);
  const doiMatch = text.match(/(?:doi:|https?:\/\/doi\.org\/)(10\.\d{4,}\/[^\s]+)/i);
  const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
  const titleMatch = text.match(/\)\s*\.\s*(.+?)\.\s*/);

  // After title, look for journal, volume, pages
  const afterTitle = titleMatch ? text.substring(text.indexOf(titleMatch[0]) + titleMatch[0].length) : '';
  const journalMatch = afterTitle.match(/^([^,\d]+)/);
  const volumeMatch = afterTitle.match(/(\d+)/);
  const pagesMatch = afterTitle.match(/(\d+[-–]\d+)/);

  const authors = authorMatch ? splitAuthors(authorMatch[1]) : [];
  const title = titleMatch ? titleMatch[1].replace(/\.\s*$/, '').trim() : '';

  return {
    raw: text,
    authors,
    title,
    year: yearMatch ? yearMatch[1] : null,
    journal: journalMatch ? journalMatch[1].trim() : null,
    doi: doiMatch ? doiMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    volume: volumeMatch ? volumeMatch[1] : null,
    pages: pagesMatch ? pagesMatch[1] : null,
    publisher: null,
    citationType: inferCitationType(text, 'apa'),
  };
}

function parseMla(text: string): Citation {
  // Author. Title. Publisher, Year.
  const parts = text.split(/\.\s*/);
  const authors = parts[0] ? splitAuthors(parts[0]) : [];
  const title = parts[1] ? parts[1].trim() : '';
  const publisherYear = parts[2] ? parts[2].trim() : '';
  const yearMatch = publisherYear.match(/(\d{4})/);

  const doiMatch = text.match(/(?:doi:|https?:\/\/doi\.org\/)(10\.\d{4,}\/[^\s]+)/i);
  const urlMatch = text.match(/(https?:\/\/[^\s]+)/);

  return {
    raw: text,
    authors,
    title,
    year: yearMatch ? yearMatch[1] : null,
    journal: null,
    doi: doiMatch ? doiMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    volume: null,
    pages: null,
    publisher: publisherYear.replace(/\d{4}/, '').replace(/,\s*$/, '').trim() || null,
    citationType: inferCitationType(text, 'mla'),
  };
}

function parseChicago(text: string): Citation {
  // Author. Title. In Editor, Editor. Book Title. Publisher, Year.
  const authorMatch = text.match(/^(.+?)\.\s/);
  const inMatch = text.match(/\bIn\s+(.+?)[,.]?\s*([A-Z].+?)\.\s*/);
  const publisherYear = text.match(/([A-Z][^,]+),\s*(\d{4})/);

  const authors = authorMatch ? splitAuthors(authorMatch[1]) : [];
  const title = authorMatch ? text.substring(authorMatch[0].length, text.indexOf('.', authorMatch[0].length) + 1).replace(/\.\s*$/, '').trim() : '';
  const doiMatch = text.match(/(?:doi:|https?:\/\/doi\.org\/)(10\.\d{4,}\/[^\s]+)/i);
  const urlMatch = text.match(/(https?:\/\/[^\s]+)/);

  return {
    raw: text,
    authors,
    title,
    year: publisherYear ? publisherYear[2] : null,
    journal: null,
    doi: doiMatch ? doiMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    volume: null,
    pages: null,
    publisher: publisherYear ? publisherYear[1].trim() : null,
    citationType: 'book-chapter',
  };
}

function parseHarvard(text: string): Citation {
  // Author (Year) Title, Journal, Volume, Pages.
  const authorMatch = text.match(/^(.+?)\s*\(\d{4}\)/);
  const yearMatch = text.match(/\((\d{4})\)/);
  const afterYear = yearMatch ? text.substring(text.indexOf(yearMatch[0]) + yearMatch[0].length) : text;
  const titleJournal = afterYear.split(/,\s*/);
  const title = titleJournal[0] ? titleJournal[0].replace(/^\s*,\s*/, '').replace(/\.\s*$/, '').trim() : '';
  const journal = titleJournal[1] ? titleJournal[1].trim() : null;
  const volume = titleJournal[2] ? titleJournal[2].trim() : null;
  const pages = titleJournal[3] ? titleJournal[3].trim() : null;
  const doiMatch = text.match(/(?:doi:|https?:\/\/doi\.org\/)(10\.\d{4,}\/[^\s]+)/i);
  const urlMatch = text.match(/(https?:\/\/[^\s]+)/);

  const authors = authorMatch ? splitAuthors(authorMatch[1].replace(/\s*$/, '')) : [];

  return {
    raw: text,
    authors,
    title,
    year: yearMatch ? yearMatch[1] : null,
    journal,
    doi: doiMatch ? doiMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    volume,
    pages,
    publisher: null,
    citationType: inferCitationType(text, 'harvard'),
  };
}

function parseFallback(text: string): Citation {
  const doiMatch = text.match(/(?:doi:|https?:\/\/doi\.org\/)(10\.\d{4,}\/[^\s]+)/i);
  const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
  const yearMatch = text.match(/\b(\d{4})\b/);

  let citationType: CitationType = 'unknown';
  if (doiMatch) {
    citationType = 'article';
  } else if (/^https?:\/\//i.test(text.trim())) {
    citationType = 'webpage';
  } else if (/proceedings|conference|symposium/i.test(text)) {
    citationType = 'conference';
  } else if (/thesis|dissertation/i.test(text)) {
    citationType = 'thesis';
  }

  return {
    raw: text,
    authors: [],
    title: '',
    year: yearMatch ? yearMatch[1] : null,
    journal: null,
    doi: doiMatch ? doiMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    volume: null,
    pages: null,
    publisher: null,
    citationType,
  };
}

// ---------------------------------------------------------------------------
// Multi-citation extraction
// ---------------------------------------------------------------------------

function extractByFormat(text: string, format: CitationFormat): Citation[] {
  // Split text on likely citation boundaries
  const segments = splitIntoCitationSegments(text);
  return segments
    .map((seg) => {
      const citation = parseCitation(seg);
      // Only return if we got meaningful content
      if (citation.title || citation.authors.length > 0 || citation.doi || citation.url) {
        return citation;
      }
      return null;
    })
    .filter((c): c is Citation => c !== null);
}

function splitIntoCitationSegments(text: string): string[] {
  // Split on double newlines or numbered citations like [1] or 1.
  const segments = text
    .split(/\n\s*\n|(?=\[\d+\])|(?=\d+\.\s)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return segments;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function splitAuthors(authorStr: string): string[] {
  // Remove trailing punctuation
  const cleaned = authorStr.replace(/[.,;:]+$/, '').trim();
  if (!cleaned) return [];

  // Split on "&", "and", ";"
  return cleaned
    .split(/\s*(?:&|and|;)\s*/i)
    .map((a) => a.trim())
    .filter((a) => a.length > 0);
}

function inferCitationType(text: string, format: string): CitationType {
  if (/\bIn\s+[A-Z]/.test(text)) return 'book-chapter';
  if (/\.pdf\b/i.test(text) || /^https?:\/\//i.test(text.trim())) return 'webpage';
  if (/proceedings|conference|symposium/i.test(text)) return 'conference';
  if (/thesis|dissertation/i.test(text)) return 'thesis';
  if (format === 'mla' && !text.includes('(')) return 'book';
  if (/journal|review|transactions|proceedings/i.test(text)) return 'article';
  return 'unknown';
}

function inferFormat(citation: Citation): CitationFormat {
  if (citation.citationType === 'book-chapter') return 'chicago';
  if (citation.publisher && !citation.journal) return 'mla';
  if (citation.raw.includes('(') && citation.raw.includes(')')) {
    // Could be APA or Harvard; APA has comma before year in parentheses
    if (/,\s*[A-Z]\.\s*\(\d{4}\)/.test(citation.raw)) return 'apa';
    return 'harvard';
  }
  return 'unknown' as CitationFormat;
}