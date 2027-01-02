import { defineConfig } from "vite";
import laravel from "laravel-vite-plugin";
export default defineConfig({
    plugins: [laravel(["resources/js/admin.tsx", "resources/js/public.tsx", "resources/js/promo/frame.ts", "resources/js/promo/feature-frame.ts", "resources/js/promo/winners-frame.ts"])],
});
