/**
 * Tipos del dominio — espejo EXACTO de los schemas del backend FastAPI.
 * Fuente: los schemas de cada modulo (backend/app/modules) y
 * backend/app/shared/responses.py
 * No inventar campos: si el backend no lo devuelve, no existe aquí.
 */

// ----------------------------- Envelope -----------------------------
export interface Meta {
  page?: number;
  page_size?: number;
  total_items?: number;
  total_pages?: number;
  [key: string]: unknown;
}

export interface ApiEnvelope<T> {
  data: T;
  meta: Meta;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

// ----------------------------- Auth ---------------------------------
export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface CurrentUser {
  id: number;
  username?: string | null;
  email: string;
  full_name: string;
  roles: string[];
  permissions: string[];
  can_access_warehouse: boolean;
  avatar_id?: number | null;
}

// ----------------------------- Catálogo -----------------------------
export interface Category {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  is_active: boolean;
}

export interface Variant {
  id: number;
  product_id: number;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  is_active: boolean;
  price?: number | string | null;
  stock?: number;
}

export interface ProductImage {
  id: number;
  url: string;
  variant_id: number | null;
  position: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  category_id: number | null;
  is_active: boolean;
  created_at: string;
}

export interface ProductDetail extends Product {
  variants: Variant[];
  images: ProductImage[];
}

// -------------------- Catálogo: create / update ---------------------
// Espejo de los schemas ProductCreate/ProductUpdate/VariantCreate/etc.

export interface ProductCreate {
  sku: string;
  name: string;
  description?: string | null;
  category_id?: number | null;
  is_active?: boolean;
  initial_variant?: VariantCreate;
}

export interface ProductUpdate {
  sku?: string;
  name?: string;
  description?: string | null;
  category_id?: number | null;
  is_active?: boolean;
}

export interface VariantCreate {
  sku?: string;
  size: string;
  color: string;
  is_active?: boolean;
  price?: number;
  stock?: number;
}

export interface VariantUpdate {
  sku?: string;
  size?: string;
  color?: string;
  is_active?: boolean;
  price?: number;
  stock?: number;
}

export interface CategoryCreate {
  name: string;
  slug: string;
  parent_id?: number | null;
  is_active?: boolean;
}

export interface CategoryUpdate {
  name?: string;
  slug?: string;
  parent_id?: number | null;
  is_active?: boolean;
}

export interface ImageCreate {
  url: string;
  variant_id?: number | null;
  position?: number;
}

// ----------------------------- Inventario ---------------------------
// Espejo de inventory/schemas.py

export type MovementType =
  | "IN"
  | "OUT"
  | "ADJUSTMENT"
  | "SALE"
  | "PRODUCTION"
  | "RETURN";

export interface InventoryVariant {
  id: number;
  product_id: number;
  product_name: string;
  description: string | null;
  size: string;
  color: string;
  sku: string;
  barcode: string;
  image_url: string | null;
  is_active: boolean;
  price: string | null;
}

export interface InventoryRead {
  variant_id: number;
  quantity: number;
  updated_at: string;
  variant: InventoryVariant | null;
}

export interface MovementRead {
  id: number;
  variant_id: number;
  movement_type: MovementType;
  quantity: number;
  balance_after: number;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
  user_id: number | null;
  created_at: string;
  variant: InventoryVariant | null;
}

export interface AdjustmentCreate {
  variant_id: number;
  new_quantity: number;
  reason: string;
}
