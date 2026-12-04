import axios, { CanceledError } from 'axios';
import { isString } from 'lodash-es';
import qs from 'qs';
import { message as $message, Modal } from 'ant-design-vue';
import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import { ResultEnum } from '@/enums/httpEnum';
import {
  accessToken,
  notifyUnauthorized,
  refreshToken,
  serverConnected,
  writeTokenPair,
} from '@/store/runtime';

export interface RequestOptions extends AxiosRequestConfig {
  /** 是否直接将数据从响应中提取出，例如直接返回 res.data，而忽略 res.code 等信息 */
  isReturnResult?: boolean;
  /** 请求成功是提示信息 */
  successMsg?: string;
  /** 请求失败是提示信息 */
  errorMsg?: string;
  /** 成功时，是否显示后端返回的成功信息 */
  showSuccessMsg?: boolean;
  /** 失败时，是否显示后端返回的失败信息 */
  showErrorMsg?: boolean;
  requestType?: 'json' | 'form';
  /** 不附带 Authorization。刷新接口只提交 refreshToken，不能把任何令牌放进请求头。 */
  skipAuth?: boolean;
  /** 该请求的 401 / 1101 不再触发刷新。刷新接口本身必须带上，避免失败后再次刷新。 */
  skipAuthRefresh?: boolean;
  /** 已经用新访问令牌重放过一次。再次失败就退出，不再刷新。 */
  _retry?: boolean;
  /** 已经按刷新后的访问令牌重放过一次晚到的旧请求。 */
  _staleRetry?: boolean;
}

const UNKNOWN_ERROR = '未知错误，请重试';

/** 真实请求的路径前缀 */
export const baseApiUrl = import.meta.env.VITE_BASE_API_URL;
/** mock请求路径前缀 */
// const baseMockUrl = import.meta.env.VITE_MOCK_API;

const service = axios.create({
  baseURL: baseApiUrl,
  timeout: 10000,
  paramsSerializer(params) {
    return qs.stringify(params, { arrayFormat: 'brackets' });
  },
});

/** 同一时刻只允许一次刷新。并发的 401 / 1101 共用这个 Promise。 */
let refreshTask: Promise<void> | null = null;
let redirectingToLogin = false;

function isRefreshRequest(config?: RequestOptions) {
  return String(config?.url ?? '').includes('/auth/refresh');
}

/** 读出这次请求实际带上的访问令牌，用来判断它是不是刷新前发出的。 */
function bearerFrom(config?: RequestOptions) {
  const headers = config?.headers as
    | { get?: (name: string) => unknown; Authorization?: unknown; authorization?: unknown }
    | undefined;
  if (!headers) return '';
  const raw =
    typeof headers.get === 'function'
      ? (headers.get('Authorization') ?? headers.get('authorization'))
      : (headers.Authorization ?? headers.authorization);
  return String(raw ?? '').replace(/^Bearer\s+/i, '');
}

/**
 * 刷新已经完成，但这条请求仍持有旧访问令牌。
 * 直接用当前令牌重放，避免把同一次失效再换成第二次刷新。
 */
function usedStaleAccessToken(config?: RequestOptions) {
  const sent = bearerFrom(config);
  const current = accessToken.value;
  return Boolean(sent && current && sent !== current);
}

function applyAccessToken(config: RequestOptions, token?: string) {
  if (!token || !config.headers) return;
  config.headers.Authorization = `Bearer ${token}`;
}

/**
 * 只有带刷新令牌、且本身不是刷新请求的失败才尝试续期。
 * 刷新请求失败再走进来会循环换票。
 */
function canRefresh(config?: RequestOptions) {
  if (!config || config._retry || config.skipAuthRefresh || isRefreshRequest(config)) return false;
  return Boolean(refreshToken.value);
}

/**
 * 向 /auth/refresh 换一对新令牌。
 * 走独立的 skipAuth / skipAuthRefresh，请求头不放访问令牌，更不能放刷新令牌。
 */
async function exchangeRefreshToken() {
  const current = refreshToken.value;
  if (!current) throw new Error('缺少 refreshToken');

  const { authRefresh } = await import('@/api/backend/api/auth');
  const data = await authRefresh(
    { refreshToken: current },
    { skipAuth: true, skipAuthRefresh: true, showErrorMsg: false },
  );
  if (!data?.token || !data.refreshToken) throw new Error('刷新失败');

  writeTokenPair(data.token, data.refreshToken);
}

/** 并发请求共享同一次刷新；刷新失败后调用方负责退出登录。 */
function refreshOnce() {
  if (!refreshTask) {
    refreshTask = exchangeRefreshToken().finally(() => {
      refreshTask = null;
    });
  }
  return refreshTask;
}

/** 刷新失败或已经重试过仍失效时，清登录态并回到登录页。路由是 hash 模式。 */
function logoutToLogin(message?: string) {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  notifyUnauthorized();
  $message.error(message || '登录无效，请重新登录');
  const currentPath = (window.location.hash.replace(/^#/, '') || '/').split('?')[0] || '/';
  if (!currentPath.startsWith('/login')) {
    const nextHash = `#/login?redirect=${encodeURIComponent(currentPath)}`;
    window.location.replace(`${window.location.pathname}${window.location.search}${nextHash}`);
  }
}

/**
 * 访问令牌失效时刷新一次并重放原请求。
 * 重放后若仍是 401 / 1101，_retry 会阻止第二次刷新。
 */
async function recoverOrLogout(config: RequestOptions | undefined, message?: string) {
  // 刷新已完成时，晚到的旧请求直接换上新访问令牌，不再发起第二次刷新。
  if (config && !config._retry && !config._staleRetry && usedStaleAccessToken(config)) {
    config._staleRetry = true;
    applyAccessToken(config, accessToken.value);
    return service.request(config);
  }

  if (!canRefresh(config) || !config) {
    logoutToLogin(message);
    const error = new Error(message || '登录无效，请重新登录') as Error & { code: number };
    error.code = ResultEnum.INVALID_LOGIN;
    return Promise.reject(error);
  }

  config._retry = true;
  try {
    await refreshOnce();
  } catch (error) {
    logoutToLogin(message);
    return Promise.reject(error);
  }

  applyAccessToken(config, accessToken.value);
  return service.request(config);
}

service.interceptors.request.use(
  (config) => {
    const token = accessToken.value;
    // skipAuth 用于刷新接口：body 里才是 refreshToken，不能同时塞进 Authorization。
    if (token && config.headers && !(config as RequestOptions).skipAuth)
      config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

service.interceptors.response.use(
  (response: AxiosResponse<BaseResponse>) => {
    const res = response.data;
    const config = response.config as RequestOptions;

    // if the custom code is not 200, it is judged as an error.
    if (res.code !== ResultEnum.SUCCESS) {
      // 业务码 1101 在 HTTP 200 时也表示登录失效，先尝试刷新而不是直接弹错误。
      if (res.code === ResultEnum.INVALID_LOGIN) return recoverOrLogout(config, res.message);

      if (config.showErrorMsg !== false) $message.error(res.message || UNKNOWN_ERROR);

      // 账号在别处登录时不刷新，让用户确认后再退出。
      if (res.code === ResultEnum.LOGGED_IN_ELSEWHERE) {
        Modal.confirm({
          title: '警告',
          content: res.message || '账号异常，您可以取消停留在该页上，或重新登录',
          okText: '重新登录',
          cancelText: '取消',
          onOk: () => {
            notifyUnauthorized();
            window.location.reload();
          },
        });
      }

      // throw other
      const error = new Error(res.message || UNKNOWN_ERROR) as Error & { code: any };
      error.code = res.code;
      return Promise.reject(error);
    }

    serverConnected.value = true;
    return response;
  },
  (error) => {
    if (!(error instanceof CanceledError)) {
      const status = error?.response?.status;
      if (status === 401)
        return recoverOrLogout(error.config as RequestOptions, error?.response?.data?.message);

      // 处理 422 或者 500 的错误异常提示
      const errMsg = error?.response?.data?.message ?? UNKNOWN_ERROR;
      const config = error.config as RequestOptions | undefined;
      if (config?.showErrorMsg !== false) $message.error({ content: errMsg, key: errMsg });
      error.message = errMsg;
    }
    return Promise.reject(error);
  },
);

type BaseResponse<T = any> = Omit<API.ResOp, 'data'> & {
  data: T;
};

export function request<T = any>(
  url: string,
  config: { isReturnResult: false } & RequestOptions,
): Promise<BaseResponse<T>>;
export function request<T = any>(
  url: string,
  config: RequestOptions,
): Promise<BaseResponse<T>['data']>;
export function request<T = any>(
  config: { isReturnResult: false } & RequestOptions,
): Promise<BaseResponse<T>>;
export function request<T = any>(config: RequestOptions): Promise<BaseResponse<T>['data']>;
/**
 *
 * @param url - request url
 * @param config - AxiosRequestConfig
 */
export async function request(_url: string | RequestOptions, _config: RequestOptions = {}) {
  const url = isString(_url) ? _url : _url.url;
  const config = isString(_url) ? _config : _url;
  try {
    // 兼容 from data 文件上传的情况
    const { requestType, isReturnResult = true, ...rest } = config;

    const response = (await service.request({
      url,
      ...rest,
      headers: {
        ...rest.headers,
        ...(requestType === 'form' ? { 'Content-Type': 'multipart/form-data' } : {}),
      },
    })) as AxiosResponse<BaseResponse>;
    const { data } = response;
    const { code, message } = data || {};

    const hasSuccess = data && Reflect.has(data, 'code') && code === ResultEnum.SUCCESS;

    if (hasSuccess) {
      const { successMsg, showSuccessMsg } = config;
      if (successMsg) {
        $message.success(successMsg);
      } else if (showSuccessMsg && message) {
        $message.success(message);
      }
    }

    // 页面代码需要获取 code，data，message 等信息时，需要将 isReturnResult 设置为 false
    if (!isReturnResult) {
      return data;
    } else {
      return data.data;
    }
  } catch (error: any) {
    return Promise.reject(error);
  }
}
