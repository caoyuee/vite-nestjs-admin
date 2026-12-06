import { defineStore } from 'pinia';
import { type UserState } from '@/stores/interface';
import piniaPersistConfig from '@/stores/helper/persist';

export const useUserStore = defineStore('geeker-user', {
  // id: "geeker-user",
  state: (): UserState => ({
    token: '',
    userInfo: {
      name: 'Geeker',
      username: '',
      email: '',
      phone: '',
      avatar: '',
      status: false,
    },
  }),
  getters: {},
  actions: {
    // Set Token
    setToken(token: string) {
      this.token = token;
    },
    // Set setUserInfo
    setUserInfo(userInfo: UserState['userInfo']) {
      this.userInfo = userInfo;
    },
  },
  persist: piniaPersistConfig('you-guess-user'),
});
