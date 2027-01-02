/** The five clubs: the name on the scarf, its colours and the size that the name fits in. */
// prettier-ignore
export const mix = (a: string, b: string, k: number) =>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
// prettier-ignore
export const CLUB: Record<string, Record<"n" | "c" | "d" | "b" | "k" | "hi", string> & { z: number; h: number }> = {
arsenal:{n:'ARSENAL',c:'#e01022',d:'#5c0610',b:'#ffffff',k:'#ffffff',hi:'#ff6a5e',z:47,h:43},
united:{n:'MAN UNITED',c:'#d3121f',d:'#0d0b0c',b:'#ffd21f',k:'#ffffff',hi:'#ff4433',z:38,h:32},
city:{n:'MAN CITY',c:'#5fb0e6',d:'#0a1f3d',b:'#ffffff',k:'#0a1f3d',hi:'#a9dcfb',z:44,h:39},
chelsea:{n:'CHELSEA',c:'#1553c7',d:'#061c50',b:'#ffffff',k:'#ffffff',hi:'#5fa0ff',z:46,h:42},
liverpool:{n:'LIVERPOOL',c:'#b30f22',d:'#2a050d',b:'#f6d98a',k:'#fff3d0',hi:'#e2454d',z:41,h:35}
};
