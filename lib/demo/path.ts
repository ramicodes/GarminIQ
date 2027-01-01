export const DEMO_SETUP_PATH = "/demo/setup";

export const isDemoPath = (pathname: string) => pathname === "/demo" || pathname.startsWith("/demo/");

/** The demo's version of a dashboard address. It has no settings, so those lead to the setup steps. */
export function toDemoPath(href: string): string {
  if (/^\/dashboard\/settings(?=[?#/]|$)/.test(href)) return DEMO_SETUP_PATH;
  return href.replace(/^\/dashboard(?=[?#/]|$)/, "/demo");
}
