import { ref } from 'vue';
import { defineStore } from 'pinia';
import { useLockscreenStore } from './lockscreen';
import type { RouteRecordRaw } from 'vue-router';
import { store } from '@/store';
import {
  accessToken,
  currentUserId,
  onUnauthorized,
  refreshToken,
  registerPermsRefresher,
  registerTokenPairWriter,
} from '@/store/runtime';
import Api from '@/api/';
import { resetRouter } from '@/router/reset';
import { generateDynamicRoutes } from '@/router/helper/routeHelper';

export const useUserStore = defineStore(
  'user',
  () => {
    const lockscreenStore = useLockscreenStore();
    const token = accessToken;
    const perms = ref<string[]>([]);
    const menus = ref<RouteRecordRaw[]>([]);
    const userInfo = ref<Partial<API.AccountInfo>>({});

    const sortMenus = (menus: RouteRecordRaw[] = []) => {
      return menus
        .filter((n) => {
          const flag = !n.meta?.hideInMenu;
          if (flag && n.children?.length) {
            n.children = sortMenus(n.children);
          }
          return flag;
        })
        .sort((a, b) => ~~Number(a.meta?.orderNo) - ~~Number(b.meta?.orderNo));
    };

    /** 清空登录态(token、refreshToken、userInfo...) */
    const clearLoginStatus = () => {
      token.value = '';
      refreshToken.value = '';
      currentUserId.value = undefined;
      perms.value = [];
      menus.value = [];
      userInfo.value = {};
      resetRouter();
      setTimeout(() => {
        localStorage.clear();
      });
    };
    /**
     * 保存一对新令牌。
     * 登录和刷新都走这里，保证访问令牌与刷新令牌一起持久化。
     */
    const applyTokenPair = (access: string, nextRefreshToken: string) => {
      token.value = access;
      refreshToken.value = nextRefreshToken;
    };
    /** 登录 */
    const login = async (params: API.LoginDto) => {
      try {
        const data = await Api.auth.authLogin(params);
        applyTokenPair(data.token, data.refreshToken);
        await afterLogin();
        lockscreenStore.setLock(false);
        lockscreenStore.saveLoginPwd(params.password);
      } catch (error) {
        return Promise.reject(error);
      }
    };
    /** 登录成功之后, 获取用户信息以及生成权限路由 */
    const afterLogin = async () => {
      try {
        const { accountProfile } = Api.account;
        // const wsStore = useWsStore();
        const userInfoData = await accountProfile();

        userInfo.value = userInfoData;
        currentUserId.value = userInfo.value.id;
        await fetchPermsAndMenus();
        const { useSSEStore } = await import('./sse');
        useSSEStore().initServerMsgListener();
      } catch (error) {
        return Promise.reject(error);
        // return logout();
      }
    };
    /** 获取权限及菜单 */
    const fetchPermsAndMenus = async () => {
      const { accountPermissions, accountMenu } = Api.account;
      // const wsStore = useWsStore();
      const [menusData, permsData] = await Promise.all([accountMenu(), accountPermissions()]);
      perms.value = permsData;
      const result = generateDynamicRoutes(menusData as unknown as RouteRecordRaw[]);
      menus.value = sortMenus(result);
    };
    /** 登出 */
    const logout = async () => {
      await Api.account.accountLogout();
      const { useSSEStore } = await import('./sse');
      useSSEStore().closeEventSource();
      clearLoginStatus();
    };

    return {
      token,
      refreshToken,
      perms,
      menus,
      userInfo,
      login,
      afterLogin,
      logout,
      clearLoginStatus,
      fetchPermsAndMenus,
      applyTokenPair,
    };
  },
  {
    persist: {
      pick: ['token', 'refreshToken'],
    },
  },
);

// 在组件setup函数外使用
export function useUserStoreWithOut() {
  return useUserStore(store);
}

onUnauthorized(() => {
  void import('./sse').then(({ useSSEStore }) => {
    useSSEStore(store).closeEventSource();
  });
  useUserStore(store).clearLoginStatus();
});

registerTokenPairWriter((access, nextRefreshToken) => {
  useUserStore(store).applyTokenPair(access, nextRefreshToken);
});

registerPermsRefresher(() => {
  void useUserStore(store).fetchPermsAndMenus();
});
