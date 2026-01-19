import { get } from './client';
import type { ListingStatus, ListingType, MarketplaceListing } from '@/types/listings';

export const listingsApi = {
  list(params?: {
    seller_id?: string;
    listing_type?: ListingType;
    status?: ListingStatus;
    query?: string;
    limit?: number;
    offset?: number;
  }): Promise<MarketplaceListing[]> {
    const search = new URLSearchParams();
    if (params?.seller_id) search.set('seller_id', params.seller_id);
    if (params?.listing_type) search.set('listing_type', params.listing_type);
    if (params?.status) search.set('status', params.status);
    if (params?.query) search.set('query', params.query);
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.offset) search.set('offset', String(params.offset));
    const query = search.toString();
    return get<MarketplaceListing[]>(`/listings${query ? `?${query}` : ''}`);
  },
};
