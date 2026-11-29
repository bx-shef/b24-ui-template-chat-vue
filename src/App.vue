<template>
  <B24App>
    <header class="brandbar">
      <a href="/" class="brandname">Методическая</a>
      <a href="https://www.bitrix24.ru/features/company/chat/">Мессенджер в Битрикс24 ↗</a>
    </header>
    <RouterView :key="$route.path" />
    <footer class="sitefoot">
      <span>Учебный центр · Демонстрационный пример</span
      ><a href="https://calendar.templates.bx-shef.by/">Другой пример: Бригада →</a>
    </footer>
  </B24App>
</template>
