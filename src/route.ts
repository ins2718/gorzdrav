export function parseRouteHash(hash: string): ScheduleRoute {
    try {
        const params: unknown = JSON.parse(decodeURIComponent(hash.replace(/^#/, "")));
        if (!Array.isArray(params)) return {};
        const route: ScheduleRoute = {};
        for (const entry of params) {
            if (!entry || typeof entry !== "object") continue;
            for (const key of ["lpu", "speciality"] as const) {
                const value = entry[key];
                if (typeof value === "number" || (typeof value === "string" && value.trim())) route[key] = String(value);
            }
        }
        return route;
    } catch {
        return {};
    }
}
