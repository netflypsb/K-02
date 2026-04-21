export interface Citation {
  raw: string;
  authors: string[];
  title: string;
  year: string | null;
  journal: string | null;
  doi: string | null;
  url: string | null;
  volume: string | null;
  pages: string | null;
  publisher: string | null;
  citationType: CitationType;
}

export type CitationType =
  | "article"
  | "book"
  | "book-chapter"
  | "conference"
  | "thesis"
  | "webpage"
  | "unknown";

export type VerificationStatus =
  | "verified"
  | "partially-verified"
  | "not-found"
  | "contradicted"
  | "error";

export interface VerificationResult {
  citation: Citation;
  status: VerificationStatus;
  confidence: number;
  sources: SourceMatch[];
  errors: string[];
}

export interface SourceMatch {
  url: string;
  title: string;
  snippet: string;
  matchScore: number;
  sourceType: "scholar" | "web" | "doi";
  metadata: Record<string, string>;
}

export interface SearchResult {
  query: string;
  results: SearchHit[];
  totalResults: number;
  searchEngine: string;
}

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  authors: string[];
  year: string | null;
  venue: string | null;
  citations: number | null;
}

export interface ExtractedCitations {
  citations: Citation[];
  totalFound: number;
  format: CitationFormat | "mixed" | "unknown";
}

export type CitationFormat = "apa" | "mla" | "chicago" | "harvard" | "ieee" | "vancouver";

export interface BrowserPoolOptions {
  maxBrowsers: number;
  headless: boolean;
  timeout: number;
}

export interface VerifyCitationParams {
  citation: string;
  searchDepth?: "quick" | "standard" | "thorough";
}

export interface BatchVerifyParams {
  citations: string[];
  searchDepth?: "quick" | "standard" | "thorough";
  concurrency?: number;
}

export interface SearchReferenceParams {
  query: string;
  authors?: string[];
  title?: string;
  year?: string;
  maxResults?: number;
}

export interface ExtractCitationsParams {
  text: string;
  formats?: CitationFormat[];
}