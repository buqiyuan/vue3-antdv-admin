// @ts-ignore
/* eslint-disable */

/**
 * 该文件为 @umijs/openapi 插件自动生成，请勿随意修改。如需修改请通过配置 openapi.config.ts 进行定制化。
 * */

import { request, type RequestOptions } from '@/utils/request';

/** 登录 POST /auth/login */
export async function authLogin(body: API.LoginDto, options?: RequestOptions) {
  return request<API.LoginToken>(`/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 刷新访问令牌 无需登录，也不要求当前 access token 仍然有效。提交 refreshToken，校验签名、入库记录、过期时间、用户状态和密码版本后轮换新的 token 与 refreshToken。旧 refreshToken 立即失效，重复使用会被拒绝。 POST /auth/refresh */
export async function authRefresh(body: API.RefreshTokenDto, options?: RequestOptions) {
  return request<API.LoginToken>(`/api/auth/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 注册 POST /auth/register */
export async function authRegister(body: API.RegisterDto, options?: RequestOptions) {
  return request<any>(`/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}
