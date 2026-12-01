import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { useMusicStore } from '../store/useMusicStore';

let initialized = false;

export function initCapacitorNative(): void {
  if (initialized || !Capacitor.isNativePlatform()) return;
  initialized = true;

  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  StatusBar.setBackgroundColor({ color: '#07080f' }).catch(() => {});
  SplashScreen.hide().catch(() => {});

  CapApp.addListener('backButton', ({ canGoBack }) => {
    const state = useMusicStore.getState();

    // 1. Close full-screen music player or open modals first
    if (state.showFullPlayerModal) {
      state.toggleFullPlayerModal();
      return;
    }
    if (state.showSearchModal) {
      state.closeSearchModal();
      return;
    }
    if (state.showAuthModal) {
      state.closeAuthModal();
      return;
    }
    if (state.showAddToPlaylistModal) {
      state.closeAddToPlaylistModal();
      return;
    }
    if (state.showApiKeyModal) {
      state.toggleApiKeyModal();
      return;
    }
    if (state.showQueueModal) {
      state.toggleQueueModal();
      return;
    }
    if (state.showPlaylistsModal) {
      state.togglePlaylistsModal();
      return;
    }

    // 2. Close active video watch view or non-home views
    if (state.activeView === 'watch' || state.activeVideo) {
      state.closeVideo();
      return;
    }
    if (state.activeView !== 'home') {
      state.setActiveView('home');
      return;
    }
    if (state.viewMode !== 'music') {
      state.setViewMode('music');
      return;
    }

    // 3. Browser history fallback or exit app
    if (canGoBack && window.history.length > 1) {
      window.history.back();
      return;
    }

    CapApp.exitApp().catch(() => {});
  });
}
