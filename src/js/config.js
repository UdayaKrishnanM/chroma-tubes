// ============================================================
//  App configuration — the ONLY file you need to edit before publishing.
// ============================================================

export const APP = {
  name: 'Chroma Tubes',
  version: '1.0.0',
  packageId: 'com.chromatubes.puzzle', // must match capacitor.config.json appId
  privacyPolicyUrl: 'https://udayakrishnanm.github.io/chroma-tubes/privacy.html',
  supportEmail: 'your-email@example.com',
};

export const ECONOMY = {
  startCoins: 100,
  winBase: 10, // coins for finishing a level
  winPerStar: 5, // bonus per star above 1
  dailyReward: 50,
  hintCost: 25,
  extraTubeCost: 40,
  rewardedAdCoins: 50,
};

// ------------------------------------------------------------
//  Ads (Google AdMob)
//  While USE_TEST_ADS is true, Google's official TEST ids are used.
//  NEVER click your own real ads — Google can ban the account.
//  When your AdMob account is approved:
//    1. put your real ad unit ids below
//    2. set USE_TEST_ADS = false
//    3. put your real AdMob APP id in android/app/src/main/res/values/strings.xml
// ------------------------------------------------------------
export const USE_TEST_ADS = true;

const TEST_IDS = {
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
};
const REAL_IDS = {
  interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
};
export const AD_IDS = USE_TEST_ADS ? TEST_IDS : REAL_IDS;

export const ADS = {
  enabled: true,
  interstitialEveryNLevels: 3, // show an interstitial after every Nth win…
  interstitialFromLevel: 8, // …but never in the first few levels
  interstitialMinGapMs: 120000, // and never more than once every 2 minutes
};
