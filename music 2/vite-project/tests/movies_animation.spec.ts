import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, 'screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

test.describe('MARQUEE Movies & Animation Suite', () => {

  // Test 1: Desktop Layout (1440x900) - Movies & Animation Hubs, Shelves & Attribution
  test('Desktop (1440x900): Movies & Animation Pages, Shelves, TMDB Attribution', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Monitor network requests: verify NO direct TMDB API requests with keys
    const directTmdbCalls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if ((url.includes('api.tmdb.org') || url.includes('api.themoviedb.org')) && url.includes('api_key')) {
        directTmdbCalls.push(url);
      }
    });

    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    // 1. Verify Music Page is unchanged on initial load
    const desktopShell = page.locator('#desktop-vision-shell');
    await expect(desktopShell).toBeVisible();

    // 2. Switch to Movies category via HeaderNav
    const moviesTab = page.locator('nav button:has-text("Movies")');
    await expect(moviesTab).toBeVisible();
    await moviesTab.click();
    await page.waitForTimeout(2000);

    // Verify Movies Page Hero & Shelves are present
    const trendingShelf = page.locator('#shelf-trending');
    await expect(trendingShelf).toBeVisible({ timeout: 10000 });

    const bollywoodShelf = page.locator('#shelf-bollywood');
    await expect(bollywoodShelf).toBeVisible();

    // Verify TMDB Attribution text
    const tmdbAttribution = page.locator('text=This product uses the TMDB API but is not endorsed or certified by TMDB.');
    await expect(tmdbAttribution.first()).toBeVisible();

    // Verify JustWatch Attribution
    const justWatchAttribution = page.locator('text=Where to watch data provided by JustWatch');
    await expect(justWatchAttribution.first()).toBeVisible();

    // Take Desktop Movies Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop_1440x900_movies.png'), fullPage: false });

    // 3. Switch to Animation category via HeaderNav
    const animTab = page.locator('nav button:has-text("Animation")');
    await expect(animTab).toBeVisible();
    await animTab.click();
    await page.waitForTimeout(2000);

    // Verify Anime Spotlight shelf is present
    const animeShelf = page.locator('#shelf-anime-spotlight');
    await expect(animeShelf).toBeVisible({ timeout: 10000 });

    // Take Desktop Animation Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop_1440x900_animation.png'), fullPage: false });

    // 4. Assert NO client-exposed TMDB requests were made
    expect(directTmdbCalls.length).toBe(0);
  });

  // Test 2: Mobile Viewport (390x844 - iPhone 14)
  test('Mobile (390x844): Mobile Header, Pill Tabs, Scoped Search, Bottom Nav', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    // Verify Mobile App Shell
    const mobileShell = page.locator('#mobile-app-shell');
    await expect(mobileShell).toBeVisible();

    // 1. Navigate to Movies via Mobile Header Tab
    const mobileMoviesPill = page.locator('#mobile-app-header button:has-text("Movies")');
    await expect(mobileMoviesPill).toBeVisible();
    await mobileMoviesPill.click();
    await page.waitForTimeout(2000);

    // Verify Trending shelf on mobile
    const mobileTrending = page.locator('#shelf-trending');
    await expect(mobileTrending).toBeVisible({ timeout: 10000 });

    // Take Mobile Movies Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile_390x844_movies.png'), fullPage: false });

    // 2. Test Scoped Search in Movies Window
    const searchInput = page.locator('input[placeholder*="Search movies"]');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Batman');
    await page.waitForTimeout(1000);

    // Verify search results display
    const resultsHeader = page.locator('h2:has-text("Results for")');
    await expect(resultsHeader).toBeVisible({ timeout: 5000 });

    // 3. Navigate to Animation via Mobile Header Tab
    const mobileAnimPill = page.locator('#mobile-app-header button:has-text("Animation")');
    await expect(mobileAnimPill).toBeVisible();
    await mobileAnimPill.click();
    await page.waitForTimeout(2000);

    // Verify Anime Spotlight shelf on mobile
    const animeShelf = page.locator('#shelf-anime-spotlight');
    await expect(animeShelf).toBeVisible({ timeout: 10000 });

    // Take Mobile Animation Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile_390x844_animation.png'), fullPage: false });
  });

  // Test 3: Small Mobile Viewport (360x800 - Android)
  test('Small Mobile (360x800): Responsive Sizing & Isolation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    const mobileShell = page.locator('#mobile-app-shell');
    await expect(mobileShell).toBeVisible();

    const mobileMoviesPill = page.locator('#mobile-app-header button:has-text("Movies")');
    await mobileMoviesPill.click();
    await page.waitForTimeout(2000);

    const mobileTrending = page.locator('#shelf-trending');
    await expect(mobileTrending).toBeVisible({ timeout: 10000 });

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile_360x800_movies.png'), fullPage: false });
  });

  // Test 4: Tablet Viewport (1024x768)
  test('Tablet (1024x768): VisionOS Desktop Frame Scaling', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    const desktopShell = page.locator('#desktop-vision-shell');
    await expect(desktopShell).toBeVisible();

    const moviesTab = page.locator('nav button:has-text("Movies")');
    await moviesTab.click();
    await page.waitForTimeout(2000);

    const trendingShelf = page.locator('#shelf-trending');
    await expect(trendingShelf).toBeVisible({ timeout: 10000 });

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tablet_1024x768_movies.png'), fullPage: false });
  });

  // Test 5: Legal Player & Media Details Modal
  test('Legal Player: Details Modal, Where to Watch & Attribution', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    // Switch to Movies
    await page.locator('nav button:has-text("Movies")').click();
    await page.waitForTimeout(2000);

    // Click first movie card in Trending
    const firstMovieCard = page.locator('#shelf-trending .snap-start').first();
    await expect(firstMovieCard).toBeVisible();
    await firstMovieCard.click();
    await page.waitForTimeout(1500);

    // Verify Details Modal opened
    const modalSynopsis = page.locator('text=Synopsis');
    await expect(modalSynopsis).toBeVisible({ timeout: 5000 });

    // Verify TMDB Attribution in modal
    const modalTmdbLogo = page.locator('img[alt="TMDB Logo"]').first();
    await expect(modalTmdbLogo).toBeVisible();

    // Verify JustWatch tab
    const whereToWatchTab = page.locator('#tab-where-to-watch');
    await expect(whereToWatchTab).toBeVisible();
    await whereToWatchTab.click();
    await page.waitForTimeout(1000);

    const justWatchCredit = page.getByText('Data provided by JustWatch', { exact: true });
    await expect(justWatchCredit).toBeVisible();

    // Take Modal Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'details_modal_where_to_watch.png'), fullPage: false });
  });

  // Test 6: My Library Multi-Tab (Music, Movies, Animation)
  test('Account & Library: Music, Movies, and Animation Tabs in My Library', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForTimeout(2000);

    // Navigate to My Library
    const libraryTab = page.locator('nav button:has-text("My Library")');
    await expect(libraryTab).toBeVisible();
    await libraryTab.click();
    await page.waitForTimeout(1500);

    // Verify 3 Tabs exist: Music, Movies, Animation
    const musicSubTab = page.locator('button:has-text("Music")');
    const moviesSubTab = page.locator('button:has-text("Movies")');
    const animationSubTab = page.locator('button:has-text("Animation")');

    await expect(musicSubTab.first()).toBeVisible();
    await expect(moviesSubTab).toBeVisible();
    await expect(animationSubTab).toBeVisible();

    // Switch to Movies watchlist tab
    await moviesSubTab.click();
    await page.waitForTimeout(1000);

    // Switch to Animation watchlist tab
    await animationSubTab.click();
    await page.waitForTimeout(1000);

    // Take My Library Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'library_multi_tab.png'), fullPage: false });
  });
});
