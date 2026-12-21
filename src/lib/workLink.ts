import { useCallback, type MouseEvent } from 'react';
import type { WorkLink } from '../types';
import { track } from './analytics';
import { useI18n } from './i18n';
import { toast } from './toast';

/**
 * Shared outbound-link handler for work links.
 * Placeholder demo links never navigate; they explain what to replace instead.
 */
export function useWorkLink() {
  const { t } = useI18n();
  return useCallback(
    (event: MouseEvent<HTMLAnchorElement>, link: WorkLink, workId: string) => {
      if (link.placeholder || !link.url) {
        event.preventDefault();
        toast(t.toast.placeholder, 'warn');
        return;
      }
      track('work_outbound', { work: workId, url: link.url });
    },
    [t],
  );
}
