import { installTemplateRuntime } from './utils/templateRuntime'
import './main.css'
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import b24ui from '@bxshefby/b24ui-nuxt/vue-plugin'
import App from './App.vue'
import ChatPage from './ChatPage.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: ChatPage },
    { path: '/chat/:id', component: ChatPage }
  ]
})

router.afterEach((to, _from, failure) => {
  if (failure) return
  let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
  if (!robots) {
    robots = document.createElement('meta')
    robots.name = 'robots'
    document.head.append(robots)
  }
  robots.content = to.path.startsWith('/chat/') ? 'noindex, nofollow' : 'index, follow'
})

createApp(App).use(router).use(b24ui).mount('#app')

void router.isReady().then(() => installTemplateRuntime(router))
