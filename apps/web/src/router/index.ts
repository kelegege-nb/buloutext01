import { createRouter, createWebHistory } from 'vue-router';
import { useAppStore } from '@/stores/app';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/board' },
    {
      path: '/join',
      name: 'join',
      component: () => import('@/pages/JoinPage.vue'),
      meta: { public: true },
    },
    { path: '/board', name: 'board', component: () => import('@/pages/BoardPage.vue') },
    {
      path: '/timetable',
      name: 'timetable',
      component: () => import('@/pages/TimetablePage.vue'),
    },
    {
      path: '/task/:id',
      name: 'task-detail',
      component: () => import('@/pages/TaskDetailPage.vue'),
    },
    { path: '/report', name: 'report', component: () => import('@/pages/ReportPage.vue') },
    { path: '/class', name: 'class', component: () => import('@/pages/ClassPage.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/board' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(async (to) => {
  const app = useAppStore();
  if (!app.restored) await app.restore();

  if (to.meta.public) {
    if (app.identity && to.name === 'join') return { name: 'board' };
    return true;
  }

  if (!app.identity) {
    const redirect = to.path && to.path !== '/board' && !to.path.startsWith('/join')
      ? to.path
      : undefined;
    return {
      name: 'join',
      query: redirect ? { redirect } : undefined,
    };
  }

  return true;
});
