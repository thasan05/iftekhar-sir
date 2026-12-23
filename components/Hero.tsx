"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import type { Hero as HeroContent, Identity } from "@/lib/schema";
import { ProofUnderline } from "@/components/ui/ProofUnderline";
import { EASE_MANUSCRIPT } from "@/components/ui/motion";

const STEP = 0.09;

interface HeroProps {
  hero: HeroContent;
  identity: Identity;
  showPrimary: boolean;
  showSecondary: boolean;
}

export function Hero({ hero, identity, showPrimary, showSecondary }: HeroProps) {
  const reduceMotion = useReducedMotion();

  const enter = (index: number, className: string) => ({
    className: `motion-reveal ${className}`,
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: reduceMotion ? 0 : 0.55,
      delay: reduceMotion ? 0 : 0.06 + index * STEP,
      ease: EASE_MANUSCRIPT,
    },
  });

  return (
    <section id="top" className="pt-8 pb-16 sm:pt-12 sm:pb-section lg:pt-14">
      <div className="mx-auto w-full max-w-shell px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-10 sm:gap-12 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.55fr)] lg:items-center lg:gap-16">
          <div className="min-w-0 order-2 lg:order-1">
            {hero.eyebrow.length > 0 ? (
              <motion.p
                {...enter(
                  0,
                  "flex flex-wrap items-center gap-x-2.5 gap-y-2 font-mono text-label uppercase text-ink-soft",
                )}
              >
                {hero.eyebrow.map((part, index) => (
                  <span key={`${part}-${index}`} className="flex items-center gap-2.5">
                    {index > 0 ? (
                      <span aria-hidden="true" className="text-pen">
                        ·
                      </span>
                    ) : null}
                    {part}
                  </span>
                ))}
              </motion.p>
            ) : null}

            <motion.h1
              {...enter(
                1,
                "mt-5 max-w-[12ch] text-[clamp(2.5rem,13vw,4.75rem)] leading-[0.9] sm:mt-6 sm:leading-normal",
              )}
            >
              {identity.name}
            </motion.h1>

            <motion.p {...enter(2, "mt-5 max-w-xl font-serif text-h3 text-ink-soft sm:mt-6")}>
              {identity.title}, {identity.department}
              <span className="block">{identity.institution}</span>
            </motion.p>

            <motion.p {...enter(3, "mt-7 max-w-prose text-lede text-ink sm:mt-8")}>
              {hero.taglineLead}
              <ProofUnderline>{hero.taglineMarked}</ProofUnderline>
              {hero.taglineTail}
            </motion.p>

            <motion.div
              {...enter(
                4,
                "mt-8 flex flex-col items-stretch gap-4 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-7 sm:gap-y-4",
              )}
            >
              {showPrimary ? (
                <a
                  href={hero.primaryCta.href}
                  className="inline-flex min-h-11 items-center justify-center rounded-sheet bg-ink px-5 py-3 font-mono text-micro uppercase tracking-[0.16em] text-paper transition-colors duration-200 ease-manuscript hover:bg-ink-soft sm:min-h-0 sm:justify-start"
                >
                  {hero.primaryCta.label}
                </a>
              ) : null}
              {showSecondary ? (
                <a
                  href={hero.secondaryCta.href}
                  className="pen-link inline-flex min-h-11 items-center font-mono text-micro uppercase tracking-[0.16em] sm:min-h-0"
                >
                  {hero.secondaryCta.label}
                </a>
              ) : null}
            </motion.div>
          </div>

          <motion.div
            {...enter(
              2,
              "relative mx-auto order-1 mt-10 aspect-square w-52 shrink-0 sm:mt-0 sm:w-56 lg:order-2 lg:mx-0 lg:mt-0 lg:w-full lg:max-w-[19rem] lg:justify-self-end",
            )}
          >
            <div className="absolute inset-3 sm:inset-0">
              <Image
                src={hero.portrait.src}
                alt={hero.portrait.alt}
                fill
                priority
                sizes="(min-width: 1024px) 19rem, (min-width: 640px) 14rem, 11.5rem"
                className="rounded-full object-contain sm:object-cover sm:object-center"
              />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-ink/15"
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
