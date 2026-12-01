import { test, expect } from '@playwright/test';

test.describe('Verify Likes, Playlists, History Recording, and Lyrics', () => {
  test('All core features function normally after playback fix', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // 1. Verify Likes
    const initialFavCount = await page.evaluate(() => {
      const store = (window as any).useMusicStore.getState();
      return store.favoriteSongs?.size || 0;
    });

    await page.evaluate(() => {
      const store = (window as any).useMusicStore.getState();
      const firstSong = store.songsCatalog[0];
      store.toggleSongFavorite(firstSong.id);
    });

    const newFavCount = await page.evaluate(() => {
      const store = (window as any).useMusicStore.getState();
      return store.favoriteSongs?.size || 0;
    });
    expect(newFavCount).not.toBe(initialFavCount);

    // 2. Verify Playlists
    const playlistName = `Test Playlist ${Date.now()}`;
    await page.evaluate((name) => {
      const store = (window as any).useMusicStore.getState();
      store.addPlaylist(name, 'A test playlist description');
    }, playlistName);

    const playlistCreated = await page.evaluate((name) => {
      const store = (window as any).useMusicStore.getState();
      return store.playlists?.some((p: any) => p.name === name);
    }, playlistName);
    expect(playlistCreated).toBe(true);

    // 3. Verify Lyrics
    const lyricsPresent = await page.evaluate(() => {
      const store = (window as any).useMusicStore.getState();
      const firstSong = store.songsCatalog[0];
      return Boolean(firstSong.lyrics && firstSong.lyrics.lines?.length > 0);
    });
    expect(lyricsPresent).toBe(true);

    // 4. Verify History Storage & Recording Engine
    const historyFunctioning = await page.evaluate(async () => {
      const store = (window as any).useMusicStore.getState();
      const firstSong = store.songsCatalog[0];
      store.addToRecentlyPlayed(firstSong);
      return store.recentlyPlayed?.length > 0 && store.recentlyPlayed[0].id === firstSong.id;
    });
    expect(historyFunctioning).toBe(true);
  });
});
