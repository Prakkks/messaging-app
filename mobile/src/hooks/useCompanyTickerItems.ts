import { useMemo } from 'react';
import { useAuthStore } from '../store/auth.store';
import type { StripeBannerItem } from '../components/common/MovingStripeBanner';

export function useCompanyTickerItems(): StripeBannerItem[] {
  const initData = useAuthStore((s) => s.initData);

  return useMemo(() => {
    const items: StripeBannerItem[] = [];
    const appConfig = initData?.appConfig;

    if (appConfig?.companyName) {
      items.push({
        id: 'brand-welcome',
        title: `Welcome to ${appConfig.companyName}`,
        tag: 'Official',
      });
    }

    if (appConfig?.description) {
      items.push({
        id: 'brand-desc',
        title: appConfig.description,
        tag: 'Info',
      });
    }

    if (Array.isArray(appConfig?.announcements)) {
      appConfig.announcements.forEach((a: any, idx: number) => {
        if (a?.title) {
          items.push({
            id: a.id || `announcement-${idx}`,
            title: a.title,
            tag: a.tag || 'Notice',
          });
        }
      });
    }

    if (Array.isArray(appConfig?.offers)) {
      appConfig.offers.forEach((o: any, idx: number) => {
        if (o?.title) {
          items.push({
            id: o.id || `offer-${idx}`,
            title: `${o.title}${o.benefit ? `: ${o.benefit}` : ''}`,
            tag: o.badge || 'Offer',
          });
        }
      });
    }

    if (appConfig?.supportHours) {
      items.push({
        id: 'brand-hours',
        title: `Support Hours: ${appConfig.supportHours}`,
        tag: 'Hours',
      });
    }

    // Default fallback if no announcements are configured in backend yet
    if (items.length === 0) {
      items.push(
        { id: 'f-1', title: "Let's Talk — Real-time Company & Customer Communication", tag: 'Live' },
        { id: 'f-2', title: 'End-to-End Encrypted Messaging & Voice Notes', tag: 'Secure' },
        { id: 'f-3', title: 'Direct Customer Support & Announcements', tag: 'Support' }
      );
    }

    return items;
  }, [initData?.appConfig]);
}

