const configuredOrigin = process.env.EXPO_PUBLIC_BILLING_ORIGIN?.trim()
export const businessOrigin = (configuredOrigin && httpsOrigin(configuredOrigin)) || 'https://moxfandb.amplify.app'
export const billingOrigin = businessOrigin
export const demoWorkspaceUrl = billingOrigin + '/?demo=1'

function httpsOrigin(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      return url.origin
    }
  } catch {
    return null
  }
  return null
}

export function billingUrl(value: string) {
  try {
    const url = new URL(value)
    return url.origin === billingOrigin ? url : null
  } catch {
    return null
  }
}

export const exportLimit = 8 * 1024 * 1024

// The billing site generates its downloads as in-memory browser URLs.
export const downloadBridge = `
(() => {
  if (location.origin !== ${JSON.stringify(billingOrigin)} || window.moxDownloadBridge) return;
  window.moxDownloadBridge = true;
  const anchors = HTMLAnchorElement.prototype;
  const click = anchors.click;
  const dispatch = anchors.dispatchEvent;
  function capture(anchor) {
    if (!anchor.download || !anchor.href.startsWith('blob:')) return false;
    const post = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
    fetch(anchor.href).then(response => response.blob()).then(blob => {
      if (blob.size > ${exportLimit}) {
        post({ type: 'download-error', sizeLimit: true });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => post({ type: 'download', name: anchor.download, data: reader.result.split(',')[1] });
      reader.onerror = () => post({ type: 'download-error' });
      reader.readAsDataURL(blob);
    }).catch(() => post({ type: 'download-error' }));
    return true;
  }
  anchors.click = function () {
    if (!capture(this)) click.call(this);
  };
  anchors.dispatchEvent = function (event) {
    return event.type === 'click' && capture(this) ? true : dispatch.call(this, event);
  };
  document.addEventListener('click', event => {
    const anchor = event.target instanceof Element && event.target.closest('a[download]');
    if (anchor && capture(anchor)) event.preventDefault();
  });
})();
true;
`
