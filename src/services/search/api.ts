import { api } from '../http-client';
import type { ApiResponse } from '../shared/types';

export interface UnifiedSearchUser {
  _id: string;
  username: string;
  name?: string;
  avatar?: string | null;
}

export interface UnifiedSearchPost {
  _id: string;
  content: string;
  tags?: string[];
  userId: {
    _id: string;
    username: string;
    avatar?: string | null;
  };
  createdAt?: string;
}

export interface UnifiedSearchProduct {
  _id: string;
  title: string;
  coverImage?: string | null;
  price?: number;
  paymentMode?: 'UNICO' | 'ASSINATURA';
  tags?: string[];
  userId: {
    _id: string;
    username: string;
    name?: string;
    avatar?: string | null;
  };
}

export interface UnifiedSearchResult {
  users: UnifiedSearchUser[];
  posts: UnifiedSearchPost[];
  products: UnifiedSearchProduct[];
}

export const searchApi = {
  unified: async (query: string, limit = 10): Promise<ApiResponse<UnifiedSearchResult>> => {
    const response = await api.get<ApiResponse<UnifiedSearchResult>>(
      `/api/search?q=${encodeURIComponent(query)}&limit=${limit}`
    );
    return response.data;
  },
};
