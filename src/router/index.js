import { createRouter, createWebHistory } from 'vue-router'
import MusicHall from '../views/MusicHall.vue'
//创建路由
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),//会消除#号
  routes: [
    {
      path: '/',//URL路径
      name: 'musichall',//路由名称（唯一标识）
      component: MusicHall,//对应的页面组件，在需要时会进行渲染
    },
    {
      path: '/mymusic',
      name: 'mymusic',
      component:() => import("../views/Mymusic.vue")
    },
    {
      path: '/musiclist',
      name: 'musiclist',
      component:() => import("../views/MusicList.vue")
    },
    {
      path: '/login',
      name: 'login',
      component:() => import("../views/Login.vue")
    },
    {
      path: '/player',
      name: 'player',
      component:() => import("../views/Player.vue")
    },
    {
      path: '/search',
      name: 'search',
      component:() => import("../views/Search.vue")
    }
  ],
})

export default router
