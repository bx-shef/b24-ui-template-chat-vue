import './main.css'
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import b24ui from '@bxshefby/b24ui-nuxt/vue-plugin'
import App from './App.vue'
import ChatPage from './ChatPage.vue'
import { dialogs } from './dialogs'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: () => '/chat/' + dialogs.value[0]!.id },
    { path: '/chat/:id', component: ChatPage }
  ]
})

createApp(App).use(router).use(b24ui).mount('#app')
