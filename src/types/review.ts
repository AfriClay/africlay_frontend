export interface Review {
  id: string;
  reviewerEmail: string;
  reviewerName?: string;
  rating: number;
  comment: string;
  isDemo?: boolean;
  productId?: string;
  serviceId?: string;
  storeId?: string;
  createdAt: string;
  updatedAt: string;
}
