import { useMemo } from 'react';
import { useAuthStore } from '../store/auth.store';
import type { StripeBannerItem } from '../components/common/MovingStripeBanner';

export function useCompanyTickerItems(): StripeBannerItem[] {
  const initData = useAuthStore((s) => s.initData);

  return useMemo(() => {
    const items: StripeBannerItem[] = [];
    const appConfig = initData?.appConfig;

    if (Array.isArray(appConfig?.announcements)) {
      appConfig.announcements.forEach((a: any, idx: number) => {
        const title = typeof a?.title === 'string' ? a.title.trim() : '';
        if (title) {
          items.push({
            id: a.id || `announcement-${idx}`,
            title,
            tag: a.tag || 'Notice',
          });
        }
      });
    }

    if (Array.isArray(appConfig?.offers)) {
      appConfig.offers.forEach((o: any, idx: number) => {
        const title = typeof o?.title === 'string' ? o.title.trim() : '';
        const benefit = typeof o?.benefit === 'string' ? o.benefit.trim() : '';
        if (title) {
          items.push({
            id: o.id || `offer-${idx}`,
            title: benefit ? `${title}: ${benefit}` : title,
            tag: o.badge || 'Offer',
          });
        }
      });
    }

    return items;
  }, [initData?.appConfig]);
}
