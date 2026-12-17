"use client";

import Link, { type LinkProps } from "next/link";
import { CaretDoubleLeftIcon, CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";

type Href = LinkProps["href"];
const MotionLink = motion.create(Link);
const nudge = { type: "spring", stiffness: 500, damping: 28 } as const;

/**
 * Page links for keyset (cursor) lists, in the structure of the shadcn pagination component.
 * Cursors do not know a page number, so it offers first, previous and next only.
 */
export function Pagination({
  label,
  first,
  previous,
  next,
}: {
  label: string;
  first?: Href;
  previous?: Href;
  next?: Href;
}) {
  if (!first && !previous && !next) return null;
  return (
    <nav className="pagination" role="navigation" aria-label={label}>
      <ul className="pagination-content">
        {first && (
          <li>
            <MotionLink
              className="pagination-link"
              href={first}
              whileHover="hover"
              whileTap={{ scale: 0.97 }}
            >
              <motion.span variants={{ hover: { x: -3 } }} transition={nudge} aria-hidden>
                <CaretDoubleLeftIcon size={16} />
              </motion.span>
              <span>First</span>
            </MotionLink>
          </li>
        )}
        {previous && (
          <li>
            <MotionLink
              className="pagination-link"
              href={previous}
              aria-label="Go to previous page"
              whileHover="hover"
              whileTap={{ scale: 0.97 }}
            >
              <motion.span variants={{ hover: { x: -3 } }} transition={nudge} aria-hidden>
                <CaretLeftIcon size={16} />
              </motion.span>
              <span>Previous</span>
            </MotionLink>
          </li>
        )}
        {next && (
          <li>
            <MotionLink
              className="pagination-link"
              href={next}
              aria-label="Go to next page"
              whileHover="hover"
              whileTap={{ scale: 0.97 }}
            >
              <span>Next</span>
              <motion.span variants={{ hover: { x: 3 } }} transition={nudge} aria-hidden>
                <CaretRightIcon size={16} />
              </motion.span>
            </MotionLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
