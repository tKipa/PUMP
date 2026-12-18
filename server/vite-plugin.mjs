import { tableApi } from "./api.mjs";
export function pumpTablePlugin() {
    const mount = server => { server.middlewares.use(tableApi()); };
    let mode;
    return { name: "pump-play-money-table", configureServer: mount, configurePreviewServer: mount,
        configResolved(config) { mode = config.mode; },
        generateBundle() {
            if (mode === "table") this.emitFile({ type: "asset", fileName: "pump-table.json",
                source: JSON.stringify({mode:"table"}) });
        }
    };
}
