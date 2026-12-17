export const CHART_W = 300;
export const CHART_H = 200;
export const CHART_PIVOT_Y = CHART_H / 2;
// Grow the viewport in steps instead of rescaling all previous coordinates on
// every animation frame. Draw only actual recorded points, not spline guesses.
export function projectLiveChart(raw) {
    const points = raw.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.t >= 0);
    if (!points.length)
        return [];
    let maxTime = 0;
    let maxAbs = 1;
    for (const point of points) {
        maxTime = Math.max(maxTime, point.t);
        maxAbs = Math.max(maxAbs, Math.abs(point.v));
    }
    let span = 4000;
    while (span < maxTime && span < Number.MAX_VALUE / 2)
        span *= 2;
    span = Math.max(span, maxTime);
    let amplitude = 1;
    while (amplitude < maxAbs && amplitude < Number.MAX_VALUE / 2)
        amplitude *= 2;
    amplitude = Math.max(amplitude, maxAbs);
    // Draw an angular market trace using real observations at a coarser time
    // resolution, not a smoothed wave or fabricated price jitter. Keep the
    // beginning, latest observation, and samples on either side of the pivot.
    const interval = Math.max(350, maxTime / 210);
    const sampled = [points[0]];
    let lastBucket = Math.floor(points[0].t / interval);
    for (let i = 1; i < points.length - 1; i++) {
        const current = points[i];
        const previous = points[i - 1];
        const next = points[i + 1];
        const bucket = Math.floor(current.t / interval);
        const crossing = (current.v >= 0) !== (previous.v >= 0) ||
            (current.v >= 0) !== (next.v >= 0);
        if (bucket > lastBucket || crossing) {
            sampled.push(current);
            lastBucket = bucket;
        }
    }
    if (points.length > 1)
        sampled.push(points[points.length - 1]);
    return sampled.map((source) => ({
        x: source.t / span * (CHART_W - 5),
        y: CHART_PIVOT_Y - source.v / amplitude * (CHART_H / 2 - 12),
        source,
    }));
}
export function liveChartPath(points) {
    return points.map((point, i) => `${i === 0 ? "M" : "L"}${point.x.toFixed(3)},${point.y.toFixed(3)}`).join(" ");
}
