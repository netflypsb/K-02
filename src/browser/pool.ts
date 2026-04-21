import { chromium, Browser, Page } from 'playwright';
import type { BrowserPoolOptions } from '../types/index.js';

const DEFAULT_USER_AGENTS = [
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
];

const DEFAULT_OPTIONS: BrowserPoolOptions = {
  maxBrowsers: 1,
  headless: true,
  timeout: 30000,
};

function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, delay));
}

function pickUserAgent(): string {
  return DEFAULT_USER_AGENTS[Math.floor(Math.random() * DEFAULT_USER_AGENTS.length)];
}

export class BrowserPool {
  private static instance: BrowserPool | null = null;
  private browser: Browser | null = null;
  private options: BrowserPoolOptions;
  private lastNavigationTime: number = 0;
  private readonly minDelayBetweenRequests = 1000;
  private readonly maxDelayBetweenRequests = 3000;

  private constructor(options: Partial<BrowserPoolOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  static getInstance(options?: Partial<BrowserPoolOptions>): BrowserPool {
    if (!BrowserPool.instance) {
      BrowserPool.instance = new BrowserPool(options);
    }
    return BrowserPool.instance;
  }

  async getBrowser(): Promise<Browser> {
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({
        headless: this.options.headless,
      });
    }
    return this.browser;
  }

  async getPage(): Promise<Page> {
    const browser = await this.getBrowser();
    const userAgent = pickUserAgent();

    const context = await browser.newContext({
      userAgent,
      viewport: { width: 1280, height: 800 },
      locale: 'en-US',
      javaScriptEnabled: true,
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    // Disable webdriver detection flag
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
    });

    const page = await context.newPage();

    // Set default timeout
    page.setDefaultTimeout(this.options.timeout);
    page.setDefaultNavigationTimeout(this.options.timeout);

    return page;
  }

  async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastNavigationTime;
    if (elapsed < this.minDelayBetweenRequests) {
      const remaining = this.minDelayBetweenRequests - elapsed;
      await randomDelay(remaining, remaining + 1000);
    } else {
      await randomDelay(this.minDelayBetweenRequests, this.maxDelayBetweenRequests);
    }
    this.lastNavigationTime = Date.now();
  }

  async closePage(page: Page): Promise<void> {
    try {
      const context = page.context();
      await page.close();
      await context.close();
    } catch {
      // Silently ignore errors during cleanup
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      try {
        await this.browser.close();
      } catch {
        // Silently ignore errors during cleanup
      }
      this.browser = null;
    }
    BrowserPool.instance = null;
  }
}