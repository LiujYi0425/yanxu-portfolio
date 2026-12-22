import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface SectionHeadingProps {
  id: string;
  eyebrow: string;
  zh?: string;
  title: string;
  lead?: string;
  aside?: ReactNode;
}

export function SectionHeading({ id, eyebrow, zh, title, lead, aside }: SectionHeadingProps) {
  return (
    <header className="section-head">
      <div className="section-head__main">
        <motion.p
          className="eyebrow"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-70px' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <i className="eyebrow__dot" aria-hidden="true" />
          {eyebrow}
          {zh && (
            <span className="glyph-tag" lang="zh-Hans" aria-hidden="true">
              {zh}
            </span>
          )}
        </motion.p>
        <motion.h2
          id={`${id}-title`}
          className="section-head__title"
          initial={{ opacity: 0, y: 24, clipPath: 'inset(0 0 100% 0)' }}
          whileInView={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
          viewport={{ once: true, margin: '-70px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.04 }}
        >
          {title}
        </motion.h2>
        {lead && (
          <motion.p
            className="section-head__lead"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-70px' }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          >
            {lead}
          </motion.p>
        )}
      </div>
      {aside && <div className="section-head__aside">{aside}</div>}
    </header>
  );
}
