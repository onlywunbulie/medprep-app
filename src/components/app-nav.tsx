"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ChatTextIcon,
  ExamIcon,
  FileArrowUpIcon,
  GraduationCapIcon,
  MicrophoneIcon,
  StethoscopeIcon,
  TrophyIcon,
} from "@phosphor-icons/react/ssr";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

/**
 * Persistent left navigation, in the shape of the reference: a fixed rail of
 * icon-plus-caps-label rows, the active one outlined and tinted.
 *
 * Desktop only for now, by explicit decision — the phone layout collapses this
 * into a bottom bar later. Below `lg` the rail is hidden entirely rather than
 * half-adapted, so nothing here has to pretend to be responsive yet.
 */

const LINKS = [
  { href: "/learn", label: "Learn", icon: GraduationCapIcon },
  { href: "/cases", label: "Cases", icon: ChatTextIcon },
  { href: "/exam", label: "Mock exam", icon: ExamIcon },
  { href: "/upload", label: "Slides", icon: FileArrowUpIcon },
] as const;

/** Icon colour: red on the current tab, faded grey on the others. */
const iconTone = (active: boolean) =>
  active ? "text-primary" : "text-ink-muted opacity-50";

export function AppNav() {
  const pathname = usePathname();

  // The highlight moves when the new page is showing, not on the tap: the
  // browser freezes the screen for a moment while it swaps pages, and a glide
  // already under way jumped ahead when the screen came back.
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const activeIndex = LINKS.findIndex((link) => isActive(link.href));

  // The icon of a tab just switched to pops as the highlight arrives. Only on
  // a switch between tabs, never when a page first opens.
  const [seen, setSeen] = useState(activeIndex);
  const [pop, setPop] = useState<{ index: number; n: number } | null>(null);
  if (activeIndex !== seen) {
    setSeen(activeIndex);
    if (seen >= 0 && activeIndex >= 0) {
      setPop({ index: activeIndex, n: (pop?.n ?? 0) + 1 });
    }
  }
  const popped = (index: number) => pop?.index === index;
  const onPopped = () => setPop(null);
  const nav = { isActive, activeIndex, popped, onPopped, popKey: pop?.n ?? 0 };

  return (
    <>
      <SideRail {...nav} />
      <BottomBar {...nav} pathname={pathname} />
    </>
  );
}

interface NavProps {
  isActive: (href: string) => boolean;
  activeIndex: number;
  popped: (index: number) => boolean;
  onPopped: () => void;
  popKey: number;
}

/** A tab's icon, which swells and springs back when its tab is switched to. */
function TabIcon({
  icon: Icon,
  active,
  pop,
  popKey,
  onPopped,
  className,
}: {
  icon: PhosphorIcon;
  /** Outline at rest, solid on the tab she is on. */
  active: boolean;
  pop: boolean;
  popKey: number;
  onPopped: () => void;
  className: string;
}) {
  return (
    <span
      key={pop ? popKey : "still"}
      onAnimationEnd={pop ? onPopped : undefined}
      // Phones only: no pop with a mouse, whichever menu a computer shows.
      className={cn(
        "inline-flex",
        pop && "animate-swell [@media(pointer:fine)]:animate-none",
      )}
    >
      <Icon
        weight={active ? "fill" : "regular"}
        className={className}
        aria-hidden
      />
    </span>
  );
}

/**
 * The highlight behind the active tab. One box that glides from tab to tab on
 * the shared spring, rather than each tab lighting up on its own.
 */
function Highlight({
  index,
  className,
  style,
}: {
  index: number;
  className: string;
  style: (index: number) => React.CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute", className)}
      style={{ ...style(Math.max(index, 0)), opacity: index < 0 ? 0 : 1 }}
    />
  );
}

/**
 * The phone navigation.
 *
 * Below `lg` the side rail is hidden, which until now left no navigation at
 * all — she could reach Learn and then nothing. The `pb-24` on every page has
 * been reserving room for this all along.
 *
 * Fixed to the bottom rather than the top because that is where a thumb is,
 * and padded for the home indicator so the last row is not sitting under it.
 */
/**
 * Screens she is *inside* rather than browsing between.
 *
 * A lesson, a paper, a viva — each is a thing you finish and leave, and each
 * already carries its own way out at the top. Leaving the tab bar underneath
 * offers a fourth wall of the room she is trying to concentrate in, and one
 * mistaken tap loses her place.
 */
const FOCUSED = ["/lesson", "/quiz", "/theory", "/viva", "/challenge"];

function isFocusedRoute(pathname: string) {
  if (FOCUSED.some((prefix) => pathname.startsWith(prefix))) return true;
  // /exam is the list of papers and /cases the list of patients; the nested
  // routes are a paper being sat and a history being taken.
  return pathname.startsWith("/exam/") || pathname.startsWith("/cases/");
}

function BottomBar({
  isActive,
  activeIndex,
  popped,
  onPopped,
  popKey,
  pathname,
}: NavProps & { pathname: string }) {
  if (isFocusedRoute(pathname)) return null;

  return (
    <nav
      aria-label="Main"
      // Named so it stays put above pages as they slide (app/motion.css).
      style={{ viewTransitionName: "bottom-nav" }}
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <Highlight
        index={activeIndex}
        className="tab-glide left-0 top-0 bottom-[env(safe-area-inset-bottom)] w-1/4 bg-primary-soft"
        style={(index) => ({ transform: `translateX(${index * 100}%)` })}
      />
      {LINKS.map((link, index) => {
        const active = isActive(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "press relative flex flex-1 flex-col items-center gap-0.5 py-2.5 transition",
              !active && "hover:bg-raised",
            )}
          >
            <TabIcon
              icon={link.icon}
              active={active}
              pop={popped(index)}
              popKey={popKey}
              onPopped={onPopped}
              className={cn(
                "size-5 shrink-0 transition-opacity",
                iconTone(active),
              )}
            />
            <span
              className={cn(
                "text-xs font-bold",
                active ? "text-primary" : "text-ink-subtle",
              )}
            >
              {link.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The computer side menu. Its icons do not pop: owner's call. */
function SideRail({ isActive, activeIndex }: NavProps) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 border-r border-line bg-surface px-4 py-6 lg:flex"
    >
      <Link href="/learn" className="flex items-center gap-2 px-2">
        <StethoscopeIcon className="size-7 text-primary" aria-hidden />
        <span className="text-2xl font-extrabold tracking-tight text-primary">
          MedPrep
        </span>
      </Link>

      {/* Rows are a fixed 48px with 4px between, so the highlight's place is
          plain arithmetic.

          Moved by the page change itself (app/motion.css, "rail-highlight"):
          Firefox shows a still picture of the page while pages swap, so a
          box animating on the page was hidden and seemed to jump. Each row is
          named too, so it stays painted above the moving box. */}
      <ul className="relative flex flex-col gap-1">
        <Highlight
          index={activeIndex}
          className="rail-glide inset-x-0 top-0 h-12 rounded-xl border-2 border-primary-line bg-primary-soft"
          style={(index) => ({
            transform: `translateY(calc(${index} * (3rem + 0.25rem)))`,
            viewTransitionName: "rail-highlight",
          })}
        />
        {LINKS.map((link, index) => {
          const active = isActive(link.href);

          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                style={{ viewTransitionName: `rail-tab-${index}` }}
                className={cn(
                  "press relative flex h-12 items-center gap-3 rounded-xl border-2 border-transparent px-3 transition",
                  !active && "hover:bg-raised",
                )}
              >
                <link.icon
                  weight={active ? "fill" : "regular"}
                  className={cn(
                    "size-6 shrink-0 transition-opacity",
                    iconTone(active),
                  )}
                  aria-hidden
                />
                <span
                  className={cn(
                    "eyebrow",
                    active ? "text-primary" : "text-ink-muted",
                  )}
                >
                  {link.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Leaderboards are deferred, but the slot is worth holding: it is the
          one nav item she will look for after seeing the reference. */}
      <div className="mt-auto rounded-card border border-line bg-raised p-4">
        <div className="flex items-center gap-2">
          <TrophyIcon className="size-5 text-amber" aria-hidden />
          <span className="eyebrow text-ink-muted">Leaderboards</span>
        </div>
        <p className="mt-2 text-sm text-ink-subtle">
          Coming once you have someone to compete with.
        </p>
      </div>

      <p className="flex items-center gap-2 px-2 text-xs text-ink-subtle">
        <MicrophoneIcon className="size-3.5" aria-hidden />
        Viva practice lives inside each topic
      </p>
    </nav>
  );
}
