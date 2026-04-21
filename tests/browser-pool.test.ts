import { describe, it, expect, afterAll } from 'vitest';
import { BrowserPool } from '../src/browser/pool.js';

describe('BrowserPool', () => {
  afterAll(async () => {
    const pool = BrowserPool.getInstance();
    await pool.close();
  });

  it('creates a singleton instance', () => {
    const pool1 = BrowserPool.getInstance();
    const pool2 = BrowserPool.getInstance();
    expect(pool1).toBe(pool2);
  });

  it('launches a browser on demand', async () => {
    const pool = BrowserPool.getInstance();
    const browser = await pool.getBrowser();
    expect(browser).toBeDefined();
    expect(browser.isConnected()).toBe(true);
  });

  it('creates a page with realistic settings', async () => {
    const pool = BrowserPool.getInstance();
    const page = await pool.getPage();
    expect(page).toBeDefined();

    const viewport = page.viewportSize();
    expect(viewport?.width).toBe(1280);
    expect(viewport?.height).toBe(800);

    await pool.closePage(page);
  });

  it('closes gracefully', async () => {
    const pool = BrowserPool.getInstance();
    await pool.close();

    // After close, getInstance should create a new one
    const pool2 = BrowserPool.getInstance();
    expect(pool2).toBeDefined();
    await pool2.close();
  });
}, 60000);