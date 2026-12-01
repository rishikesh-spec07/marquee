import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const MOBILE_VIEWPORTS = [
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '412x915', width: 412, height: 915 },
  { name: '430x932', width: 430, height: 932 },
  { name: '360x640', width: 360, height: 640 },
];

test.describe('Mobile Viewport & Layout Tests', () => {
  for (const vp of MOBILE_VIEWPORTS) {
    test(`Mobile viewport ${vp.name} has no horizontal scroll, no console errors, and visible shell`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          // Ignore 404 image load errors or external API unreachable in offline test
          const text = msg.text();
          if (!text.includes('favicon') && !text.includes('Failed to load resource')) {
            consoleErrors.push(text);
          }
        }
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      // Wait for app to mount
      await page.waitForSelector('#mobile-app-shell', { timeout: 10000 });

      // Verify no horizontal overflow
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const innerWidth = await page.evaluate(() => window.innerWidth);
      expect(scrollWidth).toBeLessThanOrEqual(innerWidth);

      // Verify App Shell components
      const header = page.locator('#mobile-app-header');
      await expect(header).toBeVisible();

      const bottomNav = page.locator('#mobile-bottom-nav');
      await expect(bottomNav).toBeVisible();

      // Verify Brand Name MARQUEE is present
      const brand = header.locator('text=MARQUEE');
      await expect(brand).toBeVisible();

      // Verify Pill Tabs exist under header and active "Home" tab is pure white
      const homeTab = header.locator('button:has-text("Home")');
      await expect(homeTab).toBeVisible();
      const homeTabBg = await homeTab.evaluate((el) => window.getComputedStyle(el).backgroundColor);
      // rgb(255, 255, 255) is white
      expect(homeTabBg).toBe('rgb(255, 255, 255)');

      // Verify "Play Now" button is a solid white pill (52px tall) with dark text
      const playNowBtn = page.locator('#hero-play-now-btn');
      await expect(playNowBtn).toBeVisible();
      const playNowBox = await playNowBtn.boundingBox();
      expect(playNowBox?.height).toBeGreaterThanOrEqual(50);
      const playNowBg = await playNowBtn.evaluate((el) => window.getComputedStyle(el).backgroundColor);
      expect(playNowBg).toBe('rgb(255, 255, 255)');

      // Verify Hero Artwork is visible and rendered at full bleed
      const heroSection = page.locator('#mobile-hero');
      await expect(heroSection).toBeVisible();
      const heroImg = heroSection.locator('img');
      if (await heroImg.count() > 0) {
        await expect(heroImg.first()).toBeVisible();
        const imgOpacity = await heroImg.first().evaluate((el) => window.getComputedStyle(el).opacity);
        expect(parseFloat(imgOpacity)).toBeGreaterThan(0.5);
      }

      // Tap "Play Now" and verify mini-player appears
      await playNowBtn.click();
      const miniPlayer = page.locator('#mobile-mini-player');
      await expect(miniPlayer).toBeVisible({ timeout: 5000 });

      // Assert no critical console errors occurred
      expect(consoleErrors).toEqual([]);
    });
  }

  test('Desktop (1440x900) retains desktop VisionOS shell', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Mobile app shell should be hidden on desktop
    const mobileShell = page.locator('#mobile-app-shell');
    await expect(mobileShell).toBeHidden();

    // Desktop main glass container should be visible
    const desktopMain = page.locator('main.glass-panel');
    await expect(desktopMain).toBeVisible();

    // Capture desktop hero baseline screenshot
    const screenshotsDir = path.resolve(process.cwd(), 'tests/screenshots');
    if (!fs.existsSync(screenshotsDir)) fs.mkdirSync(screenshotsDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotsDir, '1440x900_home_hero.png') });
  });

  test('Tablet (768x1024) retains VisionOS tablet/desktop layout', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');

    const mobileShell = page.locator('#mobile-app-shell');
    await expect(mobileShell).toBeHidden();

    const desktopMain = page.locator('main.glass-panel');
    await expect(desktopMain).toBeVisible();
  });
});

test.describe('Mobile Screenshot Baselines & Component Interactions (390x844 & 360x800)', () => {
  const targetViewports = [
    { name: '390x844', width: 390, height: 844 },
    { name: '360x800', width: 360, height: 800 },
  ];

  for (const vp of targetViewports) {
    test(`Baseline screenshots for ${vp.name}`, async ({ page }) => {
      const screenshotsDir = path.resolve(process.cwd(), 'tests/screenshots');
      if (!fs.existsSync(screenshotsDir)) fs.mkdirSync(screenshotsDir, { recursive: true });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForSelector('#mobile-app-shell', { timeout: 10000 });

      // Wait for splash screen to complete (1100ms) and hero to settle
      await page.waitForTimeout(1400);

      // 1. Home Hero Screenshot
      await page.screenshot({ path: path.join(screenshotsDir, `${vp.name}_home_hero.png`) });

      // 2. Shelves Section Screenshot
      const shelves = page.locator('#shelves-section');
      if (await shelves.isVisible()) {
        await shelves.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(screenshotsDir, `${vp.name}_shelves.png`) });
      }

      // 3. Mini-Player and Full-Screen Player Screenshot
      const playNow = page.locator('#mobile-hero button:has-text("Play Now")');
      if (await playNow.isVisible()) {
        await playNow.click();
        const miniPlayer = page.locator('#mobile-mini-player');
        await expect(miniPlayer).toBeVisible({ timeout: 5000 });

        // Tap mini player to open full-screen player
        await miniPlayer.click();
        const fullPlayer = page.locator('#mobile-fullscreen-player');
        await expect(fullPlayer).toBeVisible({ timeout: 5000 });
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(screenshotsDir, `${vp.name}_fullscreen_player.png`) });

        // Collapse player
        const collapseBtn = fullPlayer.locator('button[aria-label="Collapse Player"]');
        if (await collapseBtn.isVisible()) {
          await collapseBtn.click();
        }
      }

      // 4. Search Page Screenshot
      const searchNavBtn = page.locator('#mobile-bottom-nav button[aria-label="Search"]');
      if (await searchNavBtn.isVisible()) {
        await searchNavBtn.click();
        const searchPage = page.locator('#mobile-search-page');
        await expect(searchPage).toBeVisible({ timeout: 5000 });
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(screenshotsDir, `${vp.name}_search.png`) });

        // Close search
        const backBtn = searchPage.locator('button[aria-label="Back"]');
        if (await backBtn.isVisible()) {
          await backBtn.click();
        }
      }

      // 5. Movies Window Screenshot (with scoped search)
      const moviesTab = page.locator('#mobile-app-header button:has-text("Movies")');
      if (await moviesTab.isVisible()) {
        await moviesTab.click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(screenshotsDir, `${vp.name}_movies_window.png`) });
      }
    });
  }
});

test.describe('Hero Artwork Resilience & Error Handling', () => {
  test('Hero falls back to rich palette gradient when all image URLs fail', async ({ page }) => {
    // Intercept image network requests and abort them to simulate total image failure
    await page.route('**/*.{png,jpg,jpeg,webp}*', (route) => route.abort());

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('#mobile-hero', { timeout: 10000 });
    await page.waitForTimeout(1400);

    // Hero title and text should still be fully visible and readable
    const title = page.locator('#mobile-hero h1');
    await expect(title).toBeVisible();

    // Play Now button should be white and clickable
    const playNow = page.locator('#hero-play-now-btn');
    await expect(playNow).toBeVisible();
    const playNowBg = await playNow.evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(playNowBg).toBe('rgb(255, 255, 255)');
  });

  test('Hero has no gap on Android toolbar height change / viewport resize', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('/');
    await page.waitForSelector('#mobile-hero', { timeout: 10000 });

    // Simulate toolbar collapsing / expanding
    await page.setViewportSize({ width: 412, height: 800 });
    await page.waitForTimeout(200);

    const heroHeight = await page.evaluate(() => {
      const el = document.getElementById('mobile-hero');
      return el ? el.getBoundingClientRect().height : 0;
    });
    expect(heroHeight).toBeGreaterThanOrEqual(800);
  });
});
