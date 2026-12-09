"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { runtime } from "@/lib/stage/runtime";

/** Set just before a page change that this site started (as opposed to back / forward). */
export const navigation = { fresh: false };

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/**
 * A link to another page of this site. Before the page changes, the cells on
 * the stage let go and the page fades; they gather again on the other side.
 */
export function TLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const router = useRouter();
  const pathname = usePathname();

  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    // let the browser handle new tabs, downloads and anything already dealt with
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (clean(href) === clean(pathname)) {
      runtime.scrollTo(0);
      return;
    }
    navigation.fresh = true;
    runtime.leave().then(() => router.push(href));
  };

  return <Link href={href} onClick={handle} {...rest} />;
}
