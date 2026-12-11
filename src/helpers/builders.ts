/** Block builders' chart colors, shared by the Block Builders board and the
 *  validator page's builder card. */

/** Builders' colors (No builder in gray). */
export const builderColor = (
  builder: string,
  getThemeColor: (name: string) => string
) =>
  ({
    // Fixed, not the theme's primary: staging's orange (and testnet's
    // pink) would clash with Rakurai's.
    'jito-bam': '#7f3fff',
    harmonic: 'rgb(26, 153, 131)',
    'jito-block-engine': getThemeColor('info'),
    rakurai: getThemeColor('warning'),
    raiku: getThemeColor('danger'),
    paladin: getThemeColor('success')
  })[builder] ?? getThemeColor('quaternary-color');
