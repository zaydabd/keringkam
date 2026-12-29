/** Gives the page its options (src/lib/utils/testOptions.js): `q` such as 'quality=veryHigh&hour=17'. Before goto. */
export const setOptions = (page, q) => page.addInitScript((text) => (window.__test = text), q);
