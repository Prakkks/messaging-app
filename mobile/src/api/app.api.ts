/**
 * app.api.ts — App Initialization & Global Context API Calls.
 */

import { apiClient } from './client';
import { AppEndpoint } from './endpoints';
import type { AppInitResponse } from '../types/app.types';
import type { ApiSuccessResponse } from '../types/index';

export async function fetchAppInitApi(): Promise<AppInitResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<AppInitResponse>>(
    AppEndpoint.INIT,
  );
  return data.data;
}

