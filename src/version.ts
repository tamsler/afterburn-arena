declare const __VERSION__: string;
declare const __COMMIT__: string;

/** The version from package.json. */
export const VERSION: string = __VERSION__;
/** The commit this build was made from. It tells apart builds that have the same version. */
export const COMMIT: string = __COMMIT__;
/** What is new in this version. */
export const NOTES_URL = `https://github.com/tamsler/afterburn-arena/releases/tag/v${VERSION}`;
/** This build comes from a server at home, where two people can play against each other. */
export const LAN: boolean = import.meta.env.MODE === 'lan';
/** Tells apart builds, so that a page and a server only play together if they were built together. */
export const BUILD = `${VERSION} ${COMMIT}`;
