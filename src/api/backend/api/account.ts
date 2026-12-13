// @ts-ignore
/* eslint-disable */

/**
 * 该文件为 @umijs/openapi 插件自动生成，请勿随意修改。如需修改请通过配置 openapi.config.ts 进行定制化。
 * */

import { request, type RequestOptions } from '@/utils/request';

/** 账户登出 POST /account/logout */
export async function accountLogout(options?: RequestOptions) {
  return request<any>(`/api/account/logout`, {
    method: 'POST',
    ...(options || {}),
  });
}

/** 获取菜单列表 GET /account/menus */
export async function accountMenu(options?: RequestOptions) {
  return request<API.AccountMenus[]>(`/api/account/menus`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 更改账户密码 PUT /account/password */
export async function accountPassword(body: API.PasswordUpdateDto, options?: RequestOptions) {
  return request<any>(`/api/account/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 获取权限列表 GET /account/permissions */
export async function accountPermissions(options?: RequestOptions) {
  return request<string[]>(`/api/account/permissions`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 获取账户资料 GET /account/profile */
export async function accountProfile(options?: RequestOptions) {
  return request<API.AccountInfo>(`/api/account/profile`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 更改账户资料 PUT /account/profile */
export async function accountUpdate(body: API.AccountUpdateDto, options?: RequestOptions) {
  return request<any>(`/api/account/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}
