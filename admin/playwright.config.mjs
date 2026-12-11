import {defineConfig, devices} from '@playwright/test';

export default defineConfig({
  testDir:'test',
  testMatch:'*.spec.mjs',
  workers:1,
  use:{baseURL:'http://127.0.0.1:45973', launchOptions:process.env.GTK_CHROMIUM ? {executablePath:process.env.GTK_CHROMIUM} : {}},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],colorScheme:'light'}},
    {name:'mobile',use:{...devices['iPhone 13 Mini'],defaultBrowserType:'chromium',viewport:{width:360,height:748},colorScheme:'dark'}}
  ],
  webServer:{command:'node test/browser-server.mjs',url:'http://127.0.0.1:45973/ping'}
});
