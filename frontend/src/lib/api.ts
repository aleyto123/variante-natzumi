/**
 * Capa de acceso a la API — punto ÚNICO de comunicación con Express.
 * El frontend NUNCA se conecta a PostgreSQL; todo pasa por /api/v1.
 *
 * - Desenvuelve el envelope { data, meta } y devuelve `data`.
 * - Los errores del backend { error: { code, message } } se lanzan como ApiError.
 * - Adjunta el access token (JWT) cuando exista.
 */

import type { ApiEnvelope, ApiError, Meta } from "@/types";

// El binding se lee al ejecutar la funcion; nunca en el build ni en middleware.
function apiUrl(path: string): string {
  if (typeof window === "undefined") {
    const backendUrl = process.env.BACKEND_URL;
    if (backendUrl) {
      // Conserva cualquier prefijo incluido en la URL interna del binding.
      const base = `${backendUrl.replace(/\/+$/, "")}/`;
      return new URL(`api/v1${path}`, base).toString();
    }
    if (process.env.VERCEL) {
      throw new ApiClientError(
        "CONFIGURATION_ERROR",
        "El servicio frontend requiere el binding BACKEND_URL.",
        0
      );
    }
  }

  const configured = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (typeof window === "undefined") {
    // Una URL relativa del navegador no sirve para fetch en Node local.
    if (configured && /^https?:\/\//.test(configured)) {
      return `${configured.replace(/\/+$/, "")}${path}`;
    }
    const backend = process.env.BACKEND_DEV_URL ?? "http://127.0.0.1:8000";
    return new URL(`api/v1${path}`, `${backend.replace(/\/+$/, "")}/`).toString();
  }
  return `${(configured ?? "/api/v1").replace(/\/+$/, "")}${path}`;
}

const ACCESS_TOKEN_KEY = "lkm_access_token";
const REFRESH_TOKEN_KEY = "lkm_refresh_token";

// ----------------------------- Tokens --------------------------------
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(access: string, refresh: string): void {
  // Cada pestaña mantiene la cuenta que inició sesión en ella.
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, access);
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.dispatchEvent(new Event("nm-auth"));
}

export function clearTokens(): void {
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.dispatchEvent(new Event("nm-auth"));
}

// ----------------------------- Error --------------------------------
export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

// ----------------------------- Request ------------------------------
interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  auth?: boolean;
  renewed?: boolean;
}

export interface Result<T> {
  data: T;
  meta: Meta;
}

let refreshPending: Promise<void> | null = null;

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<Result<T>> {
  const { body, auth = true, renewed = false, headers, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(headers as Record<string, string> | undefined),
  };

  if (auth) {
    const token = getAccessToken();
    if (token) finalHeaders["Authorization"] = `Bearer ${token}`;
  }

  const url = apiUrl(path);
  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: finalHeaders,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      "NETWORK_ERROR",
      "No se pudo conectar con el servidor.",
      0
    );
  }

  if(response.status===401 && auth && !renewed && !path.startsWith("/auth/refresh") && getRefreshToken()) {
    const refreshToken = getRefreshToken();
    if(!refreshPending) refreshPending=(async()=>{
      const result=await request<{access_token:string;refresh_token:string}>("/auth/refresh",{method:"POST",auth:false,body:{refresh_token:refreshToken}});
      // Do not restore a session if the user logged out during renewal.
      if(getRefreshToken() === refreshToken)setTokens(result.data.access_token,result.data.refresh_token);
    })().catch(error=>{
      if(getRefreshToken() === refreshToken)clearTokens();
      throw error;
    }).finally(()=>{refreshPending=null;});
    await refreshPending;
    return request<T>(path,{...options,renewed:true});
  }
  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const err = payload as ApiError | null;
    const code = err?.error?.code ?? "UNKNOWN_ERROR";
    const message =
      err?.error?.message ?? "Ocurrió un error inesperado en el servidor.";
    throw new ApiClientError(code, message, response.status);
  }

  const envelope = payload as ApiEnvelope<T> | null;
  return {
    data: (envelope?.data ?? null) as T,
    meta: envelope?.meta ?? {},
  };
}

export const api = {
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>(path, { ...options, method: "PUT", body }),
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
};

// ----------------------------- Endpoints ----------------------------
// Helpers tipados para los endpoints reales del backend.
import type {
  AdjustmentCreate,
  Category,
  CurrentUser,
  InventoryRead,
  MovementRead,
  MovementType,
  Product,
  ProductCreate,
  ProductDetail,
  ProductUpdate,
  TokenResponse,
  Variant,
  VariantCreate,
  VariantUpdate,
} from "@/types";

export const authApi = {
  login: (email: string, password: string) =>
    api.post<TokenResponse>("/auth/login", { email, password }, { auth: false }),
  me: () => api.get<CurrentUser>("/auth/me"),
  logout: (refreshToken: string) =>
    api.post<{ logged_out: boolean }>("/auth/logout", {
      refresh_token: refreshToken,
    }),
};

export const catalogApi = {
  listProducts: (params?: {
    page?: number;
    page_size?: number;
    search?: string;
    category_id?: number;
    only_active?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    if (params?.search) qs.set("search", params.search);
    if (params?.category_id) qs.set("category_id", String(params.category_id));
    if (params?.only_active) qs.set("only_active", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<Product[]>(`/products${suffix}`, { auth: false });
  },
  getProduct: (id: number) =>
    api.get<ProductDetail>(`/products/${id}`, { auth: false }),
  listCategories: (params?: {
    page?: number;
    page_size?: number;
    only_active?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    if (params?.only_active) qs.set("only_active", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<Category[]>(`/categories${suffix}`, { auth: false });
  },

  // --- Escritura (requiere permiso catalog:write en el token) ---
  createProduct: (body: ProductCreate) =>
    api.post<Product>("/products", body),
  updateProduct: (id: number, body: ProductUpdate) =>
    api.patch<Product>(`/products/${id}`, body),
  deleteProduct: (id: number) =>
    api.delete<{ deleted: boolean; id: number; name: string }>(`/products/${id}`),
  createVariant: (productId: number, body: VariantCreate) =>
    api.post<Variant>(`/products/${productId}/variants`, body),
  updateVariant: (variantId: number, body: VariantUpdate) =>
    api.patch<Variant>(`/variants/${variantId}`, body),
  createCategory: (body: import("@/types").CategoryCreate) =>
    api.post<Category>("/categories", body),
  updateCategory: (id: number, body: import("@/types").CategoryUpdate) =>
    api.patch<Category>(`/categories/${id}`, body),
  addImage: (
    productId: number,
    body: import("@/types").ImageCreate
  ) => api.post<import("@/types").ProductImage>(`/products/${productId}/images`, body),
  uploadImage: (productId: number, file: File, variantId?: number) => {
    const body = new FormData();
    body.append("file", file);
    if (variantId !== undefined) body.append("variant_id", String(variantId));
    return api.post<import("@/types").ProductImage>(`/products/${productId}/images/upload`, body);
  },
  deleteImage: (productId: number, imageId: number) =>
    api.delete(`/products/${productId}/images/${imageId}`),
};

export const inventoryApi = {
  listInventory: (params?: { page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<InventoryRead[]>(`/inventory${suffix}`);
  },
  listMovements: (params?: {
    page?: number;
    page_size?: number;
    variant_id?: number;
    movement_type?: MovementType;
  }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    if (params?.variant_id) qs.set("variant_id", String(params.variant_id));
    if (params?.movement_type) qs.set("movement_type", params.movement_type);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<MovementRead[]>(`/inventory/movements${suffix}`);
  },
  getInventory: (variantId: number) =>
    api.get<InventoryRead>(`/inventory/${variantId}`),
  adjust: (body: AdjustmentCreate) =>
    api.post<MovementRead>("/inventory/adjustments", body),
};
