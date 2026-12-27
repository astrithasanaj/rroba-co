/** Phase 2 test switch. Set false to restore web swipe in every environment. */
export const DESPIA_IOS_NATIVE_SWIPE_TEST = true;

/** Require both documented runtime and platform markers; never infer from screen size. */
export function usesNativeSwipe(userAgent: string, testEnabled = DESPIA_IOS_NATIVE_SWIPE_TEST) {
  const agent = userAgent.toLowerCase();
  return testEnabled && agent.includes("despia") &&
    !agent.includes("android") && /iphone|ipad|ipod/.test(agent);
}