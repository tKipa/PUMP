import { tableApi } from "./api.mjs";
export function pumpTablePlugin() {
    const mount = server => { server.middlewares.use(tableApi()); };
    return { name: "pump-play-money-table", configureServer: mount, configurePreviewServer: mount };
}
