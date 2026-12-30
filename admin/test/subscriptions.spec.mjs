import {test,expect} from '@playwright/test';

test('owner manages subscriptions on Sub AI view and subscription cost counts toward monthly expense',async({page},info)=>{
  await page.setExtraHTTPHeaders({'x-fixture-owner':'yes'});
  await page.clock.setFixedTime(new Date('2026-12-20T18:00:00Z')); // 21 December in Vietnam
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  await page.goto('/');

  // Subscriptions are separated from Thu chi tháng
  await expect(page.locator('#view-ledger')).toBeVisible();
  await expect(page.locator('#view-ai')).toBeHidden();
  await page.getByRole('link',{name:'Sub AI',exact:true}).click();
  await expect(page.locator('#view-ai')).toBeVisible();
  await expect(page.locator('#view-ledger')).toBeHidden();

  await expect(page.getByText('Chưa có subscription nào.')).toBeVisible();
  const dialog=page.getByRole('dialog');
  const add=async(name,amount,day,method='')=>{
    await page.getByRole('button',{name:'+ Thêm subscription'}).click();
    await dialog.getByLabel('Tên subscription').fill(name);
    await dialog.getByLabel('Số tiền mỗi tháng (VND)').fill(amount);
    await dialog.getByLabel('Ngày trừ tiền đầu tiên').fill(day);
    await dialog.getByLabel('Phương thức thanh toán').fill(method);
    await dialog.getByRole('button',{name:'Lưu subscription'}).click();
    await expect(dialog).toHaveCount(0);
  };
  await add('Dịch vụ A','500000','2026-10-05','Visa giả');
  await add('Dịch vụ B','120000','2026-11-28');
  await add('Dịch vụ C','80000','2026-12-21');
  await expect(page.locator('#paid-label')).toHaveText('Đã tốn tháng 12/2026');
  await expect(page.locator('#subscription-paid')).toContainText('580.000');
  await expect(page.locator('#subscription-remaining')).toContainText('120.000');
  await expect(page.locator('#subscription-next')).toContainText('700.000');
  await expect(page.locator('#upcoming strong')).toHaveText(['Dịch vụ B','Dịch vụ A','Dịch vụ C']);
  await expect(page.locator('#upcoming time')).toHaveText(['28/12/2026','05/01/2027','21/01/2027']);
  await expect(page.locator('#upcoming small')).toHaveText(['Qua Visa giả · Đã trừ 05/12','Đã trừ 21/12']);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('subscriptions.png'),fullPage:true});

  // Switch back to Thu chi tháng: total expense includes all 3 subscriptions in 2026-12 (700.000 VND)
  await page.getByRole('link',{name:'Thu chi tháng',exact:true}).click();
  await expect(page.locator('#view-ledger')).toBeVisible();
  await expect(page.locator('#expense')).toContainText('700.000');
  await expect(page.locator('#expense-sub-note')).toContainText('700.000');
  await expect(page.locator('#breakdown-list')).toContainText('Subscription');

  // Switch back to Sub AI to edit/cancel/delete
  await page.getByRole('link',{name:'Sub AI',exact:true}).click();
  await page.getByRole('button',{name:'Sửa subscription Dịch vụ A'}).click();
  await expect(dialog.getByLabel('Phương thức thanh toán')).toHaveValue('Visa giả');
  await expect(page.locator('#payment-methods option').first()).toHaveAttribute('value','Visa giả');
  await dialog.getByLabel('Ngày hủy (để trống nếu đang dùng)').fill('2026-12-21');
  await page.screenshot({path:info.outputPath('subscription-dialog.png')});
  await dialog.getByRole('button',{name:'Lưu subscription'}).click();
  await expect(page.locator('#subscription-next')).toContainText('200.000');
  await expect(page.locator('#subscription-paid')).toContainText('580.000');
  await page.getByText('Đã hủy (1)').click();
  for(const name of ['Dịch vụ A','Dịch vụ B','Dịch vụ C']) {
    await page.getByRole('button',{name:'Sửa subscription '+name}).click();
    await dialog.getByRole('button',{name:'Xóa subscription',exact:true}).click();
    await page.getByRole('dialog',{name:'Xóa subscription?'}).getByRole('button',{name:'Xóa subscription'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Sửa subscription '+name})).toHaveCount(0);
  }
  await expect(page.getByText('Chưa có subscription nào.')).toBeVisible();

  await page.route('**/api/subscriptions',r=>r.fulfill({status:503,json:{message:'Lỗi giả'}}));
  await page.reload();
  await expect(page.locator('#subscriptions-error')).toHaveText('Lỗi giả');
  await page.getByRole('link',{name:'Thu chi tháng',exact:true}).click();
  await expect(page.locator('#count')).toHaveText('0 giao dịch');
  await page.getByRole('link',{name:'Sub AI',exact:true}).click();
  await page.unroute('**/api/subscriptions');
  await page.getByRole('button',{name:'Tải lại subscription'}).click();
  await expect(page.getByText('Chưa có subscription nào.')).toBeVisible();
  expect(issues).toEqual([]);
});
