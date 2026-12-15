import './assets/css/main.css'

import { addCollection } from '@iconify/vue'
import { createApp } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'
import DefaultLayout from './layouts/default.vue'
import { createHead } from '@unhead/vue/client'
import ui from '@bxshefby/b24ui-nuxt/vue-plugin'

import App from './App.vue'

declare const __CHAT_ICONS__: Parameters<typeof addCollection>[0][]
for (const collection of __CHAT_ICONS__) addCollection(collection)

const app = createApp(App)

const head = createHead()
const router = createRouter({
  routes: [
    { path: '/', component: DefaultLayout, children: routes as RouteRecordRaw[] },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./components/NotFound.vue') }
  ],
  history: createWebHistory()
})

app.use(head)
app.use(router)
app.use(ui)

router.afterEach(to => {
  const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]') || document.head.appendChild(document.createElement('meta'))
  robots.name = 'robots'
  const privateRoute = to.matched.some(record => record.name === '/chat/[id]' || record.name === 'not-found')
  robots.content = privateRoute ? 'noindex, nofollow' : 'index, follow'
})

app.mount('#app')
if (window.opener && localStorage.getItem('temp-auth-popup')) {
  localStorage.removeItem('temp-auth-popup')
  window.close()
}

// This will update routes at runtime without reloading the page
if (import.meta.hot) {
  handleHotUpdate(router)
}

void router.isReady().then(async () => {
  const { installTemplateRuntime } = await import('./utils/templateRuntime')
  installTemplateRuntime(router)
})
