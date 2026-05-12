import { test, expect } from '@playwright/test';

// "test" is a block where we write our manual test steps
test('My very first automation test', async ({ page }) => {
  
  // Step 1: Tell the browser to go to the login page
  await page.goto('/login');

  // Step 2: Look around the page and "expect" that the word "Login" is visible
  // This is our assertion / Expected Result!
  await expect(page.getByRole('button', { name: /login/i })).toBeVisible();

});
