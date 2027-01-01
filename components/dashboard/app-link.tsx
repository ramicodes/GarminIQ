"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { isDemoPath, toDemoPath } from "@/lib/demo/path";

export const useIsDemo = () => isDemoPath(usePathname());

/** A link between dashboard pages that stays inside the demo when it is opened there. */
export function AppLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={useIsDemo() ? toDemoPath(href) : href} {...props} />;
}

/** Where the profile behind the guide's notes comes from. */
export function ProfileLink() {
  return useIsDemo()
    ? <>the profile, here an invented 34-year-old who trains most weeks</>
    : <Link href="/dashboard/settings#profile" className="font-medium text-primary underline underline-offset-2">your profile in Settings</Link>;
}

/** The same with a full page load, used where the browser should jump to a section. */
export function AppAnchor({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return <a href={useIsDemo() ? toDemoPath(href) : href} {...props} />;
}
