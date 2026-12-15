import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import './assets/main.css';
import { router } from './router';
import { configureHttpAuth } from './services/http';
import { useAuthStore } from './stores/auth';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);

const authStore = useAuthStore(pinia);

configureHttpAuth({
  getAccessToken: () => authStore.accessToken,
  onRefreshed: (session) => {
    authStore.setSession(session);
  },
  onSessionExpired: () => {
    authStore.clearSession();
    const current = router.currentRoute.value;
    if (current.meta['requiresAuth']) {
      void router.push({
        name: 'login',
        query: { redirect: current.fullPath },
      });
    }
  },
});

app.use(router);
app.mount('#app');
