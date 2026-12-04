// @ts-ignore
/* eslint-disable */

/**
 * 该文件为 @umijs/openapi 插件自动生成，请勿随意修改。如需修改请通过配置 openapi.config.ts 进行定制化。
 * */

import { request, type RequestOptions } from '@/utils/request';

/** 此处后端没有提供注释 GET /health/database */
export async function healthCheckDatabase(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/database`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 此处后端没有提供注释 GET /health/disk */
export async function healthCheckDisk(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/disk`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 存活探针：进程能响应即视为存活 GET /health/live */
export async function healthLive(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/live`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 此处后端没有提供注释 GET /health/memory-heap */
export async function healthCheckMemoryHeap(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/memory-heap`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 此处后端没有提供注释 GET /health/memory-rss */
export async function healthCheckMemoryRss(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/memory-rss`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 此处后端没有提供注释 GET /health/network */
export async function healthCheckNetwork(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/network`, {
    method: 'GET',
    ...(options || {}),
  });
}

/** 就绪探针：数据库与 Redis 可用才接收流量 GET /health/ready */
export async function healthReady(options?: RequestOptions) {
  return request<API.TerminusHealthCheckResult>(`/api/health/ready`, {
    method: 'GET',
    ...(options || {}),
  });
}
