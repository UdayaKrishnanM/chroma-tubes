// Native (Android) integrations with safe web fallbacks.
// Every call is wrapped so a missing plugin or a native error can never crash the game.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { AdMob, AdmobConsentStatus, RewardAdPluginEvents, InterstitialAdPluginEvents } from '@capacitor-community/admob';
import { ADS, AD_IDS, USE_TEST_ADS } from './config.js';

export const isNative = (() => {
  try { return Capacitor.isNativePlatform(); } catch (e) { return false; }
})();

const quiet = (p) => Promise.resolve(p).catch((e) => { console.warn('[native]', e?.message || e); return null; });
const timeout = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- Haptics ----------------
let hapticsOn = true;
export const haptics = {
  setEnabled(v) { hapticsOn = !!v; },
  light() {
    if (!hapticsOn) return;
    if (isNative) quiet(Haptics.impact({ style: ImpactStyle.Light }));
    else if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* ignore */ }
  },
  success() {
    if (!hapticsOn) return;
    if (isNative) quiet(Haptics.notification({ type: NotificationType.Success }));
    else if (navigator.vibrate) try { navigator.vibrate([15, 40, 25]); } catch (e) { /* ignore */ }
  },
  error() {
    if (!hapticsOn) return;
    if (isNative) quiet(Haptics.notification({ type: NotificationType.Warning }));
  },
};

// ---------------- App lifecycle ----------------
export function initNativeShell({ onBack, onPause, onResume }) {
  if (!isNative) return;
  quiet(App.addListener('backButton', () => { try { onBack(); } catch (e) { console.error(e); } }));
  quiet(App.addListener('pause', () => { try { onPause(); } catch (e) { console.error(e); } }));
  quiet(App.addListener('resume', () => { try { onResume(); } catch (e) { console.error(e); } }));
}

export function hideSplash() {
  if (isNative) quiet(SplashScreen.hide({ fadeOutDuration: 250 }));
}

export function exitApp() {
  if (isNative) quiet(App.exitApp());
}

export function openUrl(url) {
  try { window.open(url, '_blank', 'noopener'); } catch (e) { /* ignore */ }
}

// ---------------- Ads ----------------
const adState = { ready: false, canRequest: false, interstitialLoaded: false, rewardLoaded: false, lastInterstitial: 0, busy: false };

async function prepareInterstitial() {
  if (!adState.canRequest) return;
  adState.interstitialLoaded = false;
  const r = await quiet(AdMob.prepareInterstitial({ adId: AD_IDS.interstitial, isTesting: USE_TEST_ADS }));
  adState.interstitialLoaded = !!r;
}

async function prepareReward() {
  if (!adState.canRequest) return;
  adState.rewardLoaded = false;
  const r = await quiet(AdMob.prepareRewardVideoAd({ adId: AD_IDS.rewarded, isTesting: USE_TEST_ADS }));
  adState.rewardLoaded = !!r;
}

export const ads = {
  async init() {
    if (!isNative || !ADS.enabled) return;
    try {
      await AdMob.initialize({ initializeForTesting: USE_TEST_ADS });
      // Google UMP consent (required for users in Europe/UK; no-op elsewhere)
      let info = await quiet(AdMob.requestConsentInfo());
      if (info && !info.canRequestAds && info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        info = (await quiet(AdMob.showConsentForm())) || info;
      }
      adState.canRequest = info ? !!info.canRequestAds : true;
      adState.ready = true;
      quiet(AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => { prepareInterstitial(); }));
      prepareInterstitial();
      prepareReward();
    } catch (e) {
      console.warn('[ads] init failed; game continues without ads', e);
    }
  },

  /** Interstitial between levels; respects frequency caps. Never throws. */
  async maybeInterstitial(levelNumber, winsSinceAd) {
    if (!isNative || !ADS.enabled || !adState.ready || adState.busy) return false;
    if (levelNumber < ADS.interstitialFromLevel) return false;
    if (winsSinceAd < ADS.interstitialEveryNLevels) return false;
    if (Date.now() - adState.lastInterstitial < ADS.interstitialMinGapMs) return false;
    if (!adState.interstitialLoaded) { prepareInterstitial(); return false; }
    adState.busy = true;
    try {
      await AdMob.showInterstitial();
      adState.lastInterstitial = Date.now();
      return true;
    } catch (e) {
      return false;
    } finally {
      adState.busy = false;
      adState.interstitialLoaded = false;
    }
  },

  rewardedAvailable() {
    return !isNative || (adState.ready && adState.rewardLoaded && !adState.busy);
  },

  /** Shows a rewarded ad. Resolves true only if the reward was earned. Never throws or hangs. */
  async rewarded() {
    if (!isNative) {
      // Browser/dev build: simulate an ad so the flow can be tested.
      await timeout(500);
      return true;
    }
    if (!adState.ready || !adState.rewardLoaded || adState.busy) { prepareReward(); return false; }
    adState.busy = true;
    let earned = false;
    const handles = [];
    try {
      const done = new Promise((resolve) => {
        quiet(AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; })).then((h) => h && handles.push(h));
        quiet(AdMob.addListener(RewardAdPluginEvents.Dismissed, () => resolve())).then((h) => h && handles.push(h));
        quiet(AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => resolve())).then((h) => h && handles.push(h));
      });
      AdMob.showRewardVideoAd().then((item) => { if (item) earned = true; }).catch(() => {});
      await Promise.race([done, timeout(180000)]); // safety net: never leave the UI waiting forever
      await timeout(300); // reward event can arrive just after dismiss
      return earned;
    } catch (e) {
      return false;
    } finally {
      handles.forEach((h) => quiet(h.remove()));
      adState.busy = false;
      adState.rewardLoaded = false;
      prepareReward();
    }
  },

  async privacyOptions() {
    if (!isNative) return;
    await quiet(AdMob.showPrivacyOptionsForm());
  },
};
