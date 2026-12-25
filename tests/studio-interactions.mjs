import { readFileSync } from "node:fs";
const catalogue = JSON.parse(
    readFileSync(
        new URL("../contracts/module_catalogue.json", import.meta.url),
        "utf8",
    ),
).modules;
export const layerButton = (page, type) =>
    page
        .locator(".studio-layer-list")
        .getByRole("button", {
            name: catalogue.find((m) => m.type_key === type).name,
            exact: true,
        });
export async function inspectorTab(page, name, expand = true) {
    const picker = page
        .locator(".inspector")
        .getByRole("combobox", { name: "Editing", exact: true });
    if ((await picker.isVisible()) && (await picker.inputValue()))
        await picker.selectOption("");
    await page.getByRole("tab", { name, exact: true }).click();
    if (expand)
        for (const item of await page
            .locator(".inspector .studio-array-entry")
            .all()) {
            if (
                (await item.isVisible()) &&
                !(await item.getAttribute("open"))
            ) {
                const isOpen = await item.evaluate((element) => element.open);
                if (!isOpen) await item.locator(":scope > summary").click();
            }
        }
}
export async function selectModule(page, type) {
    await layerButton(page, type).last().press("Enter");
    await inspectorTab(page, "Content");
}
export async function addModule(page, type) {
    await page
        .getByRole("button", { name: "Add modules", exact: true })
        .press("Enter");
    await page
        .getByRole("button", {
            name: "Preview " + catalogue.find((m) => m.type_key === type).name,
            exact: true,
        })
        .press("Enter");
    await page
        .getByRole("button", { name: "Add this module", exact: true })
        .press("Enter");
}
