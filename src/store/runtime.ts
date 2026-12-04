import { ref } from 'vue';

/** Access token shared by the user store and the HTTP client without importing either side. */
export const accessToken = ref<string>();

/**
 * 刷新令牌。只放进 POST /auth/refresh 的请求体。
 * 不能写入 Authorization，否则会被后端当成访问令牌。
 */
export const refreshToken = ref<string>();

type TokenPairWriter = (access: string, refresh: string) => void;

let tokenPairWriter: TokenPairWriter | undefined;

/** 让用户仓库在令牌轮换后落盘。HTTP 客户端不直接依赖 Pinia。 */
export function registerTokenPairWriter(writer: TokenPairWriter) {
  tokenPairWriter = writer;
}

/**
 * 同时替换访问令牌和刷新令牌。
 * 旧刷新令牌在接口成功时已经作废，只更新一边会让下次刷新失败并被登出。
 */
export function writeTokenPair(access: string, refresh: string) {
  accessToken.value = access;
  refreshToken.value = refresh;
  tokenPairWriter?.(access, refresh);
}

/** Logged-in user id. The SSE client reads it without importing the user store. */
export const currentUserId = ref<string | number>();

type PermsRefresher = () => void;
let permsRefresher: PermsRefresher | undefined;

export function registerPermsRefresher(handler: PermsRefresher) {
  permsRefresher = handler;
}

export function requestPermsRefresh() {
  permsRefresher?.();
}

/** Backend reachability. The SSE store watches this; the HTTP client only writes it. */
export const serverConnected = ref(true);

type UnauthorizedHandler = () => void;

const unauthorizedHandlers = new Set<UnauthorizedHandler>();

export function onUnauthorized(handler: UnauthorizedHandler) {
  unauthorizedHandlers.add(handler);
  return () => {
    unauthorizedHandlers.delete(handler);
  };
}

export function notifyUnauthorized() {
  unauthorizedHandlers.forEach((handler) => handler());
}
