const playerId = process.argv[2], key = process.env.RGS_OPERATOR_KEY;
if (!playerId || !key)
    throw Error("Set RGS_OPERATOR_KEY and pass a sandbox player ID");
const origin = process.env.RGS_PUBLIC_ORIGIN ?? "http://127.0.0.1:" + (process.env.RGS_PORT ?? 4180);
const res = await fetch(new URL("/rgs/v1/operator/launch", origin), { method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ playerId }) });
if (!res.ok)
    throw Error("Launch request failed with HTTP " + res.status);
console.log((await res.json()).launchUrl);
