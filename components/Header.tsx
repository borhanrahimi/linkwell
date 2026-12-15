import type { ReactNode } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import SignOutButton from "@/components/SignOutButton";
import LogoMark from "@/components/LogoMark";
import { LockButton } from "@/components/VaultProvider";

type HeaderProps = {
  user?: { name: string; image?: string | null; username?: string | null };
  // Something to put in the middle of the bar: the save box, on the links page.
  children?: ReactNode;
  // Replaces the account part on the right (the demo puts its sign-in there).
  end?: ReactNode;
  // Phones save through the bottom bar's + instead, so the bar stays slim.
  hideMiddleOnPhones?: boolean;
};

// The floating glass bar at the top of every signed-in page. The links scroll
// underneath it. Your picture and name lead to your account page.
// On phones, the middle part (the save box) gets a row of its own, and the
// right side is just your picture (Sign out is on the account page there).
export default function Header({ user, children, end, hideMiddleOnPhones = false }: HeaderProps) {
  return (
    <header
      className={`glass-bar sticky top-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5 pl-5 pr-1.5 ${
        !children ? "rounded-full" : hideMiddleOnPhones ? "rounded-full md:rounded-[1.75rem]" : "rounded-[1.75rem]"
      }`}
    >
      <Link
        href="/"
        className="flex shrink-0 items-center gap-1.5 text-lg font-semibold tracking-tight text-ink"
      >
        <LogoMark className="size-5" />
        Linkwell
      </Link>
      {children && (
        <div
          className={`order-last w-full pr-3.5 pb-1.5 md:order-none md:w-auto md:flex-1 md:pr-0 md:pb-0 ${
            hideMiddleOnPhones ? "max-md:hidden" : ""
          }`}
        >
          {children}
        </div>
      )}
      {end ? (
        <div className="ml-auto flex min-w-0 items-center gap-2">{end}</div>
      ) : (
        user && (
          <div className="ml-auto flex min-w-0 items-center gap-1">
            <Link
              href="/account"
              className="flex min-w-0 items-center gap-2 rounded-full p-1 text-sm font-medium text-ink hover:bg-hover focus:outline-none focus:ring-2 focus:ring-blue-400 md:pr-3"
            >
              <Avatar name={user.name} image={user.image} />
              {/* Phones show just the picture; screen readers still hear the name. */}
              <span className="truncate max-md:sr-only">
                {user.username ? `@${user.username}` : user.name}
              </span>
            </Link>
            <LockButton />
            <SignOutButton className="btn-quiet max-md:hidden" />
          </div>
        )
      )}
    </header>
  );
}
