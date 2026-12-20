// Give the sandboxed srcdoc iframe a parent with a real origin. No HTTP server is needed.
export async function openHost(page, body) {
  const url = 'http://127.0.0.1/dwguard-test';
  await page.route(url, route => route.fulfill({contentType:'text/html; charset=utf-8', body}));
  await page.goto(url);
}
