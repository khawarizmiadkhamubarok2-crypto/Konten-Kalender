// Runtime types for database entities
export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: 'admin' | 'content_planner' | 'reviewer';
  createdAt: Date;
  updatedAt: Date;
}

export interface Product {
  id: string;
  brandId: string;
  workspaceId: string;
  name: string;
  variant?: string;
  description?: string;
  price?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Brand {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  createdAt: Date;
}

export interface ContentPlan {
  id: string;
  workspaceId: string;
  accountId: string;
  productId: string;
  date: Date;
  funnel: 'TOFU' | 'MOFU' | 'BOFU';
  styleId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ContentDetail {
  id: string;
  planId: string;
  workspaceId: string;
  contentType: string;
  kind: 'EDUKASI' | 'ISU' | 'PROMO';
  message?: string;
  hook?: string;
  body?: string;
  cta?: string;
  status: 'planned' | 'draft' | 'need_review' | 'approved' | 'revision';
  createdAt: Date;
  updatedAt: Date;
}
