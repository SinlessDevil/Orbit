// Interact with the actual Orbit listbox; never bypass the renderer's controls.
exports.select = async (page, label, option) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page
    .getByRole("listbox", { name: label, exact: true })
    .getByRole("option", { name: option, exact: true })
    .click();
};
