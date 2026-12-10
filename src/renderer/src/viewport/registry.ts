/** Each scene object registers how to pose itself at time t. Viewport and exporter both use this. */
export const appliers = new Map<string, (t: number) => void>()
export const applyAll = (t: number): void => appliers.forEach((f) => f(t))
