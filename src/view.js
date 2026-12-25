// How many screen dots one game pixel gets. The game is drawn at the real size of the screen (main.js, resize), and every
// picture is drawn at a whole number of dots per pixel, so no row or column of a sprite ever comes out thicker than the next.
export const VIEW = { D: 2 };
export const crisp = s => Math.max(1, Math.round(s * VIEW.D)) / VIEW.D; // the nearest size that keeps a picture's pixels even
// The knight is about 0.75 of his painted size and his weapons about 0.86: [dots per knight pixel, dots per weapon pixel].
// At 2 dots per game pixel (small windows) no whole number is close: [0, 0], see player.js.
export const knightDots = (D = VIEW.D) => D < 3 ? [0, 0] : [Math.ceil(D * 0.75 - 0.5), Math.max(1, Math.round(D * 0.8625))];
