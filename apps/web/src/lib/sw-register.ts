export const registerServiceWorker = async (env: { PROD: boolean }) => {
  if (!env.PROD || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
  } catch {
    return;
  }
};
