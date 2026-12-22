import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface SectionHeadingProps {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
  aside?: ReactNode;
}

export function SectionHeading({ id, eyebrow, title, lead, aside }: SectionHeadingProps) {
  return (
    <header className="section-heading">
      <div className="section-heading__main">
        <motion.p
          className="eyebrow"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <i className="eyebrow__dot" aria-hidden="true" />
          {eyebrow}
        </motion.p>
        <motion.h2
          id={`${id}-title`}
          className="section-heading__title"
          initial={{ opacity: 0, y: 28, filter: 'blur(10px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
        >
          {title}
        </motion.h2>
        {lead && (
          <motion.p
            className="section-heading__lead"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
          >
            {lead}
          </motion.p>
        )}
      </div>
      {aside && <div className="section-heading__aside">{aside}</div>}
    </header>
  );
}
