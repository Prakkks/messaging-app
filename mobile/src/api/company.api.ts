import { apiClient, publicApiClient } from './client';
import { saveCachedCompanyInfo, getCachedCompanyInfo } from '../services/cache.service';
import type { ApiSuccessResponse } from '../types/api.types';
import type { AnnouncementItem, OfferItem } from '../types/app.types';
export type { AnnouncementItem, OfferItem };

export interface CompanyInfoData {
  companyName: string;
  supportDisplayName: string;
  description?: string;
  supportHours?: string;
  hotline?: string;
  email?: string;
  website?: string;
  facebook?: string;
  instagram?: string;
  insta?: string;
  tiktok?: string;
  telegram?: string;
  whatsapp?: string;
  address?: string;
  office?: string;
  showHotline?: boolean;
  showEmail?: boolean;
  showWebsite?: boolean;
  showFacebook?: boolean;
  showInstagram?: boolean;
  showTiktok?: boolean;
  showTelegram?: boolean;
  showWhatsapp?: boolean;
  announcements?: AnnouncementItem[];
  offers?: OfferItem[];
}

export type UpdateCompanyPayload = Partial<CompanyInfoData>;

let companyInfoInFlight: Promise<CompanyInfoData> | null = null;
let lastCompanyInfoResult: { data: CompanyInfoData; timestamp: number } | null = null;
const COMPANY_INFO_DEDUPE_MS = 1500;

/**
 * Fetches the provider / company configuration.
 * Deduplicates concurrent and back-to-back calls across tabs.
 */
export async function fetchCompanyInfoApi(): Promise<CompanyInfoData> {
  if (companyInfoInFlight) {
    return companyInfoInFlight;
  }
  if (lastCompanyInfoResult && Date.now() - lastCompanyInfoResult.timestamp < COMPANY_INFO_DEDUPE_MS) {
    return lastCompanyInfoResult.data;
  }

  companyInfoInFlight = (async () => {
    try {
      const { data } = await apiClient.get<ApiSuccessResponse<CompanyInfoData>>('/app/company');
      if (data?.data) {
        lastCompanyInfoResult = { data: data.data, timestamp: Date.now() };
        await saveCachedCompanyInfo(data.data);
        return data.data;
      }
    } catch (err) {
      const cached = await getCachedCompanyInfo();
      if (cached) return cached;
      throw err;
    }
    const fallback = await getCachedCompanyInfo();
    if (fallback) return fallback;
    throw new Error('Failed to fetch company info');
  })().finally(() => {
    companyInfoInFlight = null;
  });

  return companyInfoInFlight;
}

/**
 * Non-authenticated public endpoint for login/logout page & visitor dashboard.
 * Uses publicApiClient so that any failure or 401 NEVER triggers session termination or navigation loops.
 */
export async function fetchPublicInfoApi(): Promise<CompanyInfoData | null> {
  try {
    const { data } = await publicApiClient.get<ApiSuccessResponse<CompanyInfoData>>('/app/public-info');
    if (data?.data) {
      await saveCachedCompanyInfo(data.data);
      return data.data;
    }
  } catch {
    try {
      const { data } = await publicApiClient.get<ApiSuccessResponse<CompanyInfoData>>('/app/company');
      if (data?.data) {
        await saveCachedCompanyInfo(data.data);
        return data.data;
      }
    } catch {
      // Fallback to local cached data
    }
  }
  return getCachedCompanyInfo();
}

/**
 * Super Admin updates company provider configuration, announcements, and offers.
 */
export async function updateCompanyInfoApi(
  payload: UpdateCompanyPayload,
): Promise<CompanyInfoData> {
  const { data } = await apiClient.patch<ApiSuccessResponse<CompanyInfoData>>(
    '/app/company',
    payload,
  );
  if (data?.data) {
    await saveCachedCompanyInfo(data.data);
  }
  return data.data;
}

