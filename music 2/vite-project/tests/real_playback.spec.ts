import { test, expect } from '@playwright/test';

function normalizeTitle(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\(official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\[official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\(lyric(?:al)?(?:\s*video)?\)/gi, '')
    .replace(/\[lyric(?:al)?(?:\s*video)?\]/gi, '')
    .replace(/from\s+["'][^"']+["']/gi, '')
    .replace(/\|\s*[^|]+$/g, '')
    .replace(/[^a-z0-9]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: {
    args: ['--autoplay-policy=no-user-gesture-required']
  }
});

test.describe('Real YouTube Playback Integrity Check', () => {
  test('plays 5 real tracks to >= 8s without mocks or fake time', async ({ page }) => {
    test.setTimeout(240000); // 4 minutes total

    console.log('\n======================================================');
    console.log('STARTING REAL YOUTUBE PLAYBACK CHECK (390x844)');
    console.log('No mocks, no fake timers. Real YouTube IFrame execution.');
    console.log('======================================================\n');

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);

    // Wait for playerCore to initialize
    await page.waitForFunction(() => Boolean((window as any).playerCore));

    // Get catalog tracks from store
    const catalogTracks = await page.evaluate(() => {
      const store = (window as any).useMusicStore?.getState?.();
      return (store?.songsCatalog || []).map((t: any) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        youtubeId: t.youtubeId,
        duration: t.duration
      }));
    });

    console.log(`Loaded store catalog (${catalogTracks.length} tracks).`);

    // Pick 5 distinct tracks: hero plus 4 from the shelves
    const candidateTitles = [
      'Tauba Tauba',
      'Apna Bana Le',
      'Jhoome Jo Pathaan',
      'Tere Vaaste',
      'Aayi Nai',
      'Taras'
    ];

    const tracksToTest: any[] = [];
    for (const title of candidateTitles) {
      const match = catalogTracks.find((t: any) => t.title.toLowerCase() === title.toLowerCase());
      if (match && !tracksToTest.some((x) => x.id === match.id)) {
        tracksToTest.push(match);
      }
      if (tracksToTest.length === 5) break;
    }

    expect(tracksToTest.length).toBe(5);

    const checkResults: Array<{
      index: number;
      catalogTitle: string;
      videoId: string;
      playerVideoTitle: string;
      playerState: number;
      currentTime: number;
      errorCode: any;
      matched: boolean;
    }> = [];

    for (let i = 0; i < tracksToTest.length; i++) {
      const track = tracksToTest[i];
      const trackNum = i + 1;
      const isHero = i === 0;

      console.log(`\n--- [Track ${trackNum}/5] ${isHero ? 'Hero Track' : 'Shelf Track'}: "${track.title}" by ${track.artist} ---`);

      // Start playback
      if (isHero) {
        const heroPlayBtn = page.locator('#hero-play-now-btn, button:has-text("Play Now")').first();
        if (await heroPlayBtn.isVisible()) {
          console.log(`Clicking Hero "Play Now" button...`);
          await heroPlayBtn.click();
        } else {
          console.log(`Starting hero track playback via playerCore...`);
          await page.evaluate(async (t) => {
            await (window as any).playerCore.playTrack(t);
          }, track);
        }
      } else {
        console.log(`Starting shelf track #${trackNum} playback via playerCore...`);
        await page.evaluate(async (t) => {
          await (window as any).playerCore.playTrack(t);
        }, track);
      }

      // Wait until currentTime >= 8s with 35s timeout per track
      const startTime = Date.now();
      let lastReportedTime = 0;
      let videoData: any = null;
      let playerState = -1;
      let lastError: any = null;

      while (Date.now() - startTime < 35000) {
        await page.waitForTimeout(1000);

        const status = await page.evaluate(() => {
          const pc = (window as any).playerCore;
          const yt = pc?.ytPlayer;
          return {
            time: yt && typeof yt.getCurrentTime === 'function' ? yt.getCurrentTime() : 0,
            state: yt && typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1,
            videoData: yt && typeof yt.getVideoData === 'function' ? yt.getVideoData() : null,
            loadedVideoId: pc?.currentLoadedVideoId || null,
            lastError: pc?.lastYtError || null
          };
        });

        lastReportedTime = status.time || 0;
        playerState = status.state;
        videoData = status.videoData;
        lastError = status.lastError;

        if (status.time > 0) {
          console.log(`  [Playback Clock] ${status.time.toFixed(1)}s (state: ${playerState})`);
        }

        if (status.time >= 8.0) {
          break;
        }

        if (lastError) {
          console.error(`  YouTube reported error code: ${lastError}`);
          break;
        }
      }

      console.log(`  Reached ${lastReportedTime.toFixed(2)}s for "${track.title}"`);

      const actualVideoTitle = videoData?.title || '';
      const actualVideoId = videoData?.video_id || (await page.evaluate(() => (window as any).playerCore?.currentLoadedVideoId)) || track.youtubeId;

      console.log(`  catalog title:               "${track.title}"`);
      console.log(`  videoId:                     ${actualVideoId}`);
      console.log(`  player.getVideoData().title: "${actualVideoTitle}"`);
      console.log(`  player state:                ${playerState} (${playerState === 1 ? 'PLAYING' : playerState})`);
      console.log(`  error code:                  ${lastError}`);

      // Verify currentTime reached >= 8s
      expect(lastReportedTime, `Track "${track.title}" should reach currentTime >= 8s`).toBeGreaterThanOrEqual(8.0);
      expect(lastError, `Track "${track.title}" should have no YouTube error`).toBeNull();

      // Integrity assertion: player video title must match catalog title
      const normCat = normalizeTitle(track.title);
      const normVid = normalizeTitle(actualVideoTitle);
      const matched = normVid.includes(normCat) || normCat.includes(normVid);

      console.log(`  integrity title match:       ${matched ? 'PASS (VERIFIED)' : 'FAIL'}`);

      expect(
        matched,
        `Video title "${actualVideoTitle}" MUST match catalog title "${track.title}"`
      ).toBe(true);

      checkResults.push({
        index: trackNum,
        catalogTitle: track.title,
        videoId: actualVideoId,
        playerVideoTitle: actualVideoTitle,
        playerState,
        currentTime: Number(lastReportedTime.toFixed(2)),
        errorCode: lastError,
        matched
      });
    }

    console.log('\n======================================================');
    console.log('ALL 5 REAL PLAYBACK CHECKS COMPLETED SUCCESSFULLY');
    console.log('======================================================');
    console.table(
      checkResults.map((r) => ({
        '#': r.index,
        'Catalog Title': r.catalogTitle,
        'Video ID': r.videoId,
        'Player Video Title': r.playerVideoTitle.slice(0, 40) + '...',
        'Time': `${r.currentTime}s`,
        'State': r.playerState,
        'Matched': r.matched ? 'YES' : 'NO'
      }))
    );
  });
});
