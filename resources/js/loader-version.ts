/**
 * The version that public/embed/v1/loader.js reports, and what the file holds.
 * After a change to the loader raise both versions and copy the new sum, which
 * `npm test` prints. Otherwise browsers that know the website keep the old file.
 */
export const loaderVersion = 3;
export const loaderSum = "8be790012f288a157b208a04daeb075302693c36cf4e5c2d5dfaf9f0fade14aa";

/**
 * Copies from before version 3 do not introduce themselves and cannot fetch a
 * newer file. Later ones do it themselves when the frame names loaderVersion.
 */
export function unnumbered(capabilities: unknown): boolean {
    return !(
        Array.isArray(capabilities) &&
        capabilities.some((item) => /^loader-\d+$/.test(item))
    );
}
