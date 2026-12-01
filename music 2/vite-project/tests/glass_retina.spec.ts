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

test('Glass Retina Running Color Gradient View', async ({ page }) => {
  page.on('pageerror', err => console.log('PAGE ERROR:', err));
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForTimeout(1500);

  // Directly set store state for authentic track and open the modal
  const stateAfter = await page.evaluate(() => {
    // @ts-ignore
    const store = (window as any).useMusicStore;
    if (!store) return { error: 'no store' };
    store.setState({
      showIntroSplash: false,
      activeTrack: {
        id: 'track-dilruba',
        title: 'Dilruba Dil-nasheen',
        artist: 'Rito Riba & Siddhant Kaushal',
        albumArt: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
        themeColor: '#7c3aed',
        duration: 177,
        currentTime: 21
      },
      isPlayingAudio: true,
      showFullPlayerModal: true
    });
    const s = store.getState();
    return {
      hasActiveTrack: !!s.activeTrack,
      showFullPlayerModal: s.showFullPlayerModal,
      showIntroSplash: s.showIntroSplash
    };
  });
  console.log('Evaluate result:', stateAfter);

  await page.waitForTimeout(1000);

  const html = await page.evaluate(() => document.body.innerHTML.slice(0, 1000));
  console.log('Body start:', html);

  const modal = page.locator('#desktop-now-playing-container');
  await expect(modal).toBeVisible({ timeout: 5000 });

  const modalBox = await modal.boundingBox();
  console.log('Modal bounding box:', modalBox);

  const debugElements = await page.evaluate(() => {
    const el = document.elementFromPoint(100, 450);
    return {
      elAtPoint100_450: el ? {
        tagName: el.tagName,
        id: el.id,
        className: el.className,
        rect: el.getBoundingClientRect()
      } : null
    };
  });
  console.log('Debug element at left:', debugElements);

  await page.waitForTimeout(1000);

  // Take screenshot of Glass Retina Running Color Gradient on Desktop
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'glass_retina_running_color_desktop.png'), fullPage: false });
});

test('Glass Retina Running Color Gradient Mobile View', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForTimeout(1500);

  // Directly set store state for authentic track and open the modal
  await page.evaluate(() => {
    // @ts-ignore
    const store = (window as any).useMusicStore;
    if (store) {
      store.setState({
        showIntroSplash: false,
        activeTrack: {
          id: 'track-dilruba',
          title: 'Dilruba Dil-nasheen',
          artist: 'Rito Riba & Siddhant Kaushal',
          albumArt: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
          themeColor: '#7c3aed',
          duration: 177,
          currentTime: 21
        },
        isPlayingAudio: true,
        showFullPlayerModal: true
      });
    }
  });

  const mobileContainer = page.locator('#mobile-fullscreen-player');
  await expect(mobileContainer).toBeVisible({ timeout: 5000 });

  await page.waitForTimeout(1000);

  // Take screenshot of Glass Retina Running Color Gradient on Mobile
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'glass_retina_running_color_mobile.png'), fullPage: false });
});

test('Floating Audio Player Bar: High-Blur Obsidian Density', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForTimeout(1500);

  // Set active playing track without opening full modal so bottom bar is visible
  await page.evaluate(() => {
    // @ts-ignore
    const store = (window as any).useMusicStore;
    if (store) {
      store.setState({
        showIntroSplash: false,
        activeTrack: {
          id: 'track-soniyo',
          title: 'Soniyo',
          artist: 'Raju Singh, Sonu Nigam',
          albumArt: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
          duration: 328,
          currentTime: 41
        },
        hasPlaybackStarted: true,
        isPlayingAudio: true,
        showFullPlayerModal: false
      });
    }
  });

  const playerBar = page.locator('#desktop-player-bar');
  await expect(playerBar).toBeVisible({ timeout: 5000 });

  // Verify .glass-retina-floating-bar is applied
  const floatingBar = page.locator('#desktop-player-bar .glass-retina-floating-bar');
  await expect(floatingBar).toBeVisible();

  // Take screenshot of Floating Audio Player Bar over cards
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'floating_player_bar_blur.png'), fullPage: false });
});
