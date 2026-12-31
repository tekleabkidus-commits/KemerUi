/**
 * The version that public/embed/v1/loader.js reports, and what the file holds.
 * After a change to the loader raise both versions and copy the new sum, which
 * `npm test` prints. Otherwise browsers that know the website keep the old file.
 */
export const loaderVersion = 3;
export const loaderSum = "aef61bac6a799a4b939e629ec590c367267b28f9915c0ad64003eaf10cd7e9e2";

/** Whether a website still runs a copy of the loader from before this version. */
export function outdated(capabilities: unknown): boolean {
    const known = (Array.isArray(capabilities) ? capabilities : [])
        .map((item) => /^loader-(\d+)$/.exec(item)?.[1])
        .find(Boolean);
    return Number(known || 0) < loaderVersion;
}
