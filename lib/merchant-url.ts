const PRODUCT_PATH = /\/(?:product(?:s|page)?|browse\/product|dp|p)(?:[./-]|\/|$)/i;

export function isDirectProductUrl(value?: string) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && PRODUCT_PATH.test(url.pathname) && url.pathname !== "/";
  } catch {
    return false;
  }
}
