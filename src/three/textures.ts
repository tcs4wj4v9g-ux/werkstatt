import * as THREE from 'three';

// Kleine, zur Laufzeit gezeichnete Texturen – keine Bilddateien nötig.
const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, size: [number, number], draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  let t = cache.get(key);
  if (t) return t;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  draw(canvas.getContext('2d')!, size[0], size[1]);
  t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

// Fester Zufall, damit die Werkstatt bei jedem Start gleich aussieht.
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Beschichteter Werkstattboden: Platten mit Fugen, Flecken, Reifenspuren. */
export function concreteTexture() {
  const t = canvasTexture('concrete', [1024, 1024], (c, w, h) => {
    const r = rng(7);
    c.fillStyle = '#7e8389';
    c.fillRect(0, 0, w, h);
    // Wolkige Helligkeitsunterschiede
    for (let i = 0; i < 60; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const g = c.createRadialGradient(sx, sy, 4, sx, sy, 80 + r() * 160);
      const v = r() > 0.5 ? 255 : 20;
      g.addColorStop(0, `rgba(${v},${v},${v},0.06)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 26000; i++) {
      const v = 100 + Math.floor(r() * 60);
      c.fillStyle = `rgba(${v},${v + 2},${v + 6},0.28)`;
      c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // Ölflecken und Reifenabrieb
    for (let i = 0; i < 10; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const g = c.createRadialGradient(sx, sy, 2, sx, sy, 24 + r() * 60);
      g.addColorStop(0, 'rgba(26,24,22,0.3)');
      g.addColorStop(1, 'rgba(26,24,22,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      c.strokeStyle = `rgba(20,20,22,${0.06 + r() * 0.07})`;
      c.lineWidth = 16 + r() * 10;
      c.beginPath();
      const x0 = r() * w;
      const y0 = r() * h;
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + (r() - 0.5) * 300, y0 + (r() - 0.5) * 300, x0 + (r() - 0.5) * 600, y0 + (r() - 0.5) * 200);
      c.stroke();
    }
    // Fugen der Bodenplatten (2 × 2 je Kachel) mit heller Kante
    for (const k of [0, w / 2]) {
      c.fillStyle = 'rgba(30,32,36,0.6)';
      c.fillRect(k - 2, 0, 4, h);
      c.fillRect(0, k - 2, w, 4);
      c.fillStyle = 'rgba(255,255,255,0.1)';
      c.fillRect(k + 2, 0, 2, h);
      c.fillRect(0, k + 2, w, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Asphalt für Hof und Händlerplatz: feine Körnung, hellere Flickstellen, einzelne Risse. */
export function asphaltTexture() {
  const t = canvasTexture('asphalt', [512, 512], (c, w, h) => {
    const r = rng(31);
    c.fillStyle = '#8a8d92';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = 95 + Math.floor(r() * 90);
      c.fillStyle = `rgba(${v},${v},${v + 3},0.4)`;
      c.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    for (let i = 0; i < 14; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const g = c.createRadialGradient(sx, sy, 4, sx, sy, 40 + r() * 90);
      const v = r() > 0.5 ? 200 : 40;
      g.addColorStop(0, `rgba(${v},${v},${v},0.1)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.strokeStyle = 'rgba(30,30,32,0.22)';
    c.lineWidth = 0.8;
    for (let i = 0; i < 4; i++) {
      let x = r() * w;
      let y = r() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        x += (r() - 0.5) * 50;
        y += (r() - 0.3) * 40;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Glanzverteilung des Bodens: blanke Laufwege, stumpfe Fugen und Flecken. */
export function floorRoughTexture() {
  const t = canvasTexture('floor-rough', [256, 256], (c, w, h) => {
    const r = rng(23);
    c.fillStyle = 'rgb(128,128,128)';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const g = c.createRadialGradient(sx, sy, 2, sx, sy, 20 + r() * 50);
      const v = r() > 0.45 ? 70 : 190;
      g.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.fillStyle = 'rgb(215,215,215)';
    for (const k of [0, w / 2]) {
      c.fillRect(k - 1, 0, 2, h);
      c.fillRect(0, k - 1, w, 2);
    }
  });
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Gestrichenes Mauerwerk aus großen Steinen; die Fugen haben eine helle und eine dunkle Kante. */
export function wallTexture() {
  const t = canvasTexture('wall', [512, 512], (c, w, h) => {
    const r = rng(11);
    c.fillStyle = '#dcd9cf';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 195 + Math.floor(r() * 40);
      c.fillStyle = `rgba(${v},${v - 3},${v - 12},0.25)`;
      c.fillRect(r() * w, r() * h, 2, 2);
    }
    const bh = 64;
    const bw = 128;
    for (let y = 0; y < h; y += bh) {
      for (let x = (y / bh) % 2 ? -bw / 2 : 0; x < w; x += bw) {
        // Jeder Stein leicht anders getönt
        const v = Math.floor(r() * 16);
        c.fillStyle = `rgba(${90 + v},${85 + v},${75 + v},0.05)`;
        c.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        c.fillStyle = 'rgba(95,88,78,0.4)';
        c.fillRect(x, y, bw, 2);
        c.fillRect(x, y, 2, bh);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(x + 2, y + 2, bw - 2, 1);
        c.fillRect(x + 2, y + 2, 1, bh - 2);
      }
    }
    // Schmutzfahnen von oben
    for (let i = 0; i < 8; i++) {
      const x = r() * w;
      const g = c.createLinearGradient(0, 0, 0, 120 + r() * 200);
      g.addColorStop(0, 'rgba(70,64,54,0.1)');
      g.addColorStop(1, 'rgba(70,64,54,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 8 + r() * 26, h);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Weicher Schattenverlauf (dunkel am Rand u=0, klar bei u=1) für Raumecken und Wandfüße. */
export function shadeTexture() {
  const t = canvasTexture('shade', [64, 4], (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.42)');
    g.addColorStop(0.35, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  return t;
}

export function doorTexture() {
  const t = canvasTexture('door', [64, 256], (c, w, h) => {
    for (let y = 0; y < h; y += 32) {
      const g = c.createLinearGradient(0, y, 0, y + 32);
      g.addColorStop(0, '#b9bec5');
      g.addColorStop(0.8, '#8f959d');
      g.addColorStop(1, '#4b4f55');
      c.fillStyle = g;
      c.fillRect(0, y, w, 32);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function textTexture(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; font?: number; sub?: string } = {}) {
  const { bg = '#16181d', fg = '#f2f3f5', w = 512, h = 128, font = 64, sub } = opts;
  return canvasTexture(`text:${text}:${bg}:${fg}:${w}:${h}:${sub}`, [w, h], (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `900 ${font}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
    c.fillText(text, w / 2, sub ? h * 0.4 : h / 2, w - 20);
    if (sub) {
      c.font = `600 ${Math.round(font * 0.42)}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
      c.fillText(sub, w / 2, h * 0.78, w - 20);
    }
  });
}

/** Bildschirminhalt des Werkstatt-Computers. */
export function screenTexture() {
  return canvasTexture('screen', [512, 320], (c, w, h) => {
    c.fillStyle = '#0d2238';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff7a1a';
    c.fillRect(0, 0, w, 54);
    c.fillStyle = '#fff';
    c.font = '800 30px -apple-system, Arial, sans-serif';
    c.fillText('GEBRAUCHTWAGEN-BÖRSE', 18, 38);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = '#16395c';
      c.fillRect(18, 74 + i * 78, w - 36, 64);
      c.fillStyle = '#9fc4e8';
      c.fillRect(30, 86 + i * 78, 90, 40);
      c.fillStyle = '#e8eef5';
      c.fillRect(136, 90 + i * 78, 200, 12);
      c.fillStyle = '#ffd23f';
      c.fillRect(136, 112 + i * 78, 110, 12);
    }
  });
}

/** Wiesenstruktur zum Einfärben des Geländes: Halme, Klee und Erdflecken um mittleres Grau (nahtlos kachelbar). */
export function grassDetailTexture() {
  const t = canvasTexture('grassDetail', [512, 512], (c, w, h) => {
    const r = rng(53);
    c.fillStyle = '#757a70';
    c.fillRect(0, 0, w, h);
    // an allen Rändern gespiegelt weitergezeichnet, damit keine Naht entsteht
    const tile = (x: number, y: number, m: number, draw: (x: number, y: number) => void) => {
      for (const ox of [0, x < m ? w : x > w - m ? -w : NaN]) for (const oy of [0, y < m ? h : y > h - m ? -h : NaN]) if (!Number.isNaN(ox + oy)) draw(x + ox, y + oy);
    };
    for (let i = 0; i < 70; i++) {
      const rad = 24 + r() * 60;
      const v = r();
      tile(r() * w, r() * h, rad, (x, y) => {
        const g = c.createRadialGradient(x, y, 2, x, y, rad);
        const col = v < 0.35 ? '92,84,62' : v < 0.7 ? '150,152,112' : '96,116,84';
        g.addColorStop(0, `rgba(${col},0.4)`);
        g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g;
        c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      });
    }
    c.lineCap = 'round';
    for (let i = 0; i < 15000; i++) {
      const v = 70 + r() * 125;
      const warm = r() * 26;
      const a = -Math.PI / 2 + (r() - 0.5) * 2.2;
      const l = 4 + r() * 9;
      const lw = 0.7 + r() * 1.1;
      tile(r() * w, r() * h, 14, (x, y) => {
        c.strokeStyle = `rgba(${v + warm},${v + 12},${v - 18},0.6)`;
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
      });
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Bergkette am Horizont: gestaffelte Grate im Dunst mit Felsflanken, Schneefeldern und bewaldeten Vorbergen (oben durchsichtig). */
export function mountainTexture() {
  const t = canvasTexture('mountains', [2048, 256], (c, w, h) => {
    const r = rng(77);
    c.clearRect(0, 0, w, h);
    /** Gebirgsgrat: Summe periodischer Zacken (nahtlos über die volle Breite). */
    const ridge = (freqs: number[], sharp: number) => {
      const ph = freqs.map(() => r() * 6.28);
      return (x: number) => {
        const u = (x / w) * Math.PI * 2;
        let v = 0;
        let a = 1;
        let sum = 0;
        freqs.forEach((f, i) => {
          const q = Math.sin(u * f + ph[i]);
          v += a * (sharp ? 1 - Math.abs(q) * 1.6 : q);
          sum += a;
          a *= 0.55;
        });
        return v / sum;
      };
    };
    const layers = [
      { top: '#93a7bf', low: '#b4c6d8', base: 0.5, amp: 74, f: ridge([3, 7, 15, 31, 67, 131], 1), snow: 0.5 },
      { top: '#76899b', low: '#a5b9c6', base: 0.66, amp: 46, f: ridge([4, 9, 21, 43, 89], 1), snow: 0 },
      { top: '#5c7672', low: '#8fa79c', base: 0.8, amp: 26, f: ridge([5, 11, 23, 57], 0), snow: 0 },
    ];
    for (const L of layers) {
      for (let x = 0; x < w; x++) {
        const y = h * L.base - L.amp * L.f(x);
        const g = c.createLinearGradient(0, y, 0, h);
        // Flanken: je nach Hangneigung heller (Sonnenseite) oder dunkler
        const slope = L.f(x + 3) - L.f(x - 3);
        g.addColorStop(0, L.top);
        g.addColorStop(1, L.low);
        c.fillStyle = g;
        c.fillRect(x, y, 1, h - y);
        c.fillStyle = slope > 0 ? `rgba(255,248,235,${Math.min(0.2, slope * 1.1)})` : `rgba(30,45,70,${Math.min(0.24, -slope * 1.3)})`;
        c.fillRect(x, y, 1, (h - y) * 0.6);
        if (L.snow) {
          const d = Math.max(0, h * L.snow - 14 - y) * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.9) * Math.sin(x * 0.23)));
          c.fillStyle = `rgba(240,245,251,${slope > 0 ? 0.75 : 0.45})`;
          c.fillRect(x, y, 1, d);
        }
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Hausfassade (Längsseite): Putz, zwei Geschosse mit Sprossenfenstern, Läden, Sockel. Die Putzfarbe kommt je Haus dazu. */
export function facadeTexture() {
  const t = canvasTexture('facade', [512, 384], (c, w, h) => {
    const r = rng(101);
    c.fillStyle = '#efeeea';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 205 + r() * 45;
      c.fillStyle = `rgba(${v},${v},${v - 4},0.35)`;
      c.fillRect(r() * w, r() * h, 2, 2);
    }
    // Schatten unter der Traufe, Spritzwasser am Sockel
    let g = c.createLinearGradient(0, 0, 0, 40);
    g.addColorStop(0, 'rgba(40,40,46,0.45)');
    g.addColorStop(1, 'rgba(40,40,46,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, 40);
    c.fillStyle = '#8f8b84';
    c.fillRect(0, h - 34, w, 34);
    g = c.createLinearGradient(0, h - 90, 0, h - 34);
    g.addColorStop(0, 'rgba(90,84,70,0)');
    g.addColorStop(1, 'rgba(90,84,70,0.22)');
    c.fillStyle = g;
    c.fillRect(0, h - 90, w, 56);
    const win = (x: number, y: number, ww: number, wh: number, door = false) => {
      c.fillStyle = 'rgba(40,38,36,0.35)';
      c.fillRect(x - 5, y - 3, ww + 12, wh + 9);
      c.fillStyle = door ? '#5b4636' : '#f7f7f4';
      c.fillRect(x - 5, y - 5, ww + 10, wh + 10);
      const gg = c.createLinearGradient(x, y, x + ww * 0.6, y + wh);
      gg.addColorStop(0, '#7f97ab');
      gg.addColorStop(0.45, '#33414f');
      gg.addColorStop(1, '#1b232b');
      c.fillStyle = gg;
      if (door) {
        c.fillStyle = '#4a3729';
        c.fillRect(x, y, ww, wh);
        c.fillStyle = '#33414f';
        c.fillRect(x + ww * 0.25, y + 8, ww * 0.5, wh * 0.25);
        return;
      }
      c.fillRect(x, y, ww, wh);
      // Vorhang
      c.fillStyle = 'rgba(235,232,222,0.35)';
      c.fillRect(x, y, ww * 0.2, wh);
      c.fillRect(x + ww * 0.8, y, ww * 0.2, wh);
      c.fillStyle = '#f7f7f4';
      c.fillRect(x + ww / 2 - 2, y, 4, wh);
      c.fillRect(x, y + wh * 0.34, ww, 3);
      // Fensterbank und Läden
      c.fillStyle = '#bdbab3';
      c.fillRect(x - 8, y + wh + 5, ww + 16, 5);
      c.fillStyle = '#5d6e5c';
      for (const sx of [x - 29, x + ww + 7]) {
        c.fillRect(sx, y - 4, 22, wh + 8);
        c.fillStyle = 'rgba(0,0,0,0.22)';
        for (let k = 0; k < wh; k += 6) c.fillRect(sx + 2, y + k, 18, 2);
        c.fillStyle = '#5d6e5c';
      }
    };
    for (const x of [66, 226, 390]) win(x, 58, 52, 78);
    win(66, 222, 52, 78);
    win(390, 222, 52, 78);
    win(222, 222, 60, 126, true);
  });
  t.anisotropy = 8;
  return t;
}

/** Dachziegel in versetzten Reihen (Graustufen, Farbe je Haus). */
export function roofTexture() {
  const t = canvasTexture('rooftiles', [256, 256], (c, w, h) => {
    const r = rng(113);
    c.fillStyle = '#6a6a6a';
    c.fillRect(0, 0, w, h);
    const n = 8;
    const s = w / n;
    for (let y = 0; y < n; y++)
      for (let x = -1; x < n; x++) {
        const v = 150 + r() * 80;
        const px = (x + (y % 2) * 0.5) * s;
        const g = c.createLinearGradient(px, 0, px + s, 0);
        g.addColorStop(0, `rgb(${v * 0.55},${v * 0.55},${v * 0.55})`);
        g.addColorStop(0.35, `rgb(${v},${v},${v})`);
        g.addColorStop(1, `rgb(${v * 0.6},${v * 0.6},${v * 0.6})`);
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(px + 1, y * s, s - 2, s * 0.96, [0, 0, 8, 8]);
        c.fill();
        c.fillStyle = 'rgba(0,0,0,0.4)';
        c.fillRect(px, y * s, s, 3);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Senkrechte Holzschalung (Scheune), Farbe je Gebäude. */
export function planksTexture() {
  const t = canvasTexture('planks', [256, 256], (c, w, h) => {
    const r = rng(127);
    for (let x = 0; x < w; x += 16) {
      const v = 165 + r() * 70;
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(x, 0, 16, h);
      for (let k = 0; k < 22; k++) {
        c.fillStyle = `rgba(${r() > 0.5 ? 255 : 20},${r() > 0.5 ? 255 : 20},20,0.07)`;
        c.fillRect(x + r() * 15, r() * h, 1, 20 + r() * 120);
      }
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(x, 0, 2, h);
    }
    const g = c.createLinearGradient(0, 0, 0, 36);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, 36);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/**
 * Fahrbahn über die ganze Breite (u = quer, v = 18 m längs): Körnung, polierte Reifenspuren, Ölstreifen in der Spurmitte,
 * vergossene Risse, Flickstellen und ausgefranste Ränder.
 */
export function laneTexture() {
  const t = canvasTexture('lane', [512, 1024], (c, w, h) => {
    const r = rng(137);
    c.fillStyle = '#6f7073';
    c.fillRect(0, 0, w, h);
    // Reifenspuren heller (abgefahrener Splitt), Mitte der Spuren dunkler (Öl)
    for (const [x, sw, col] of [[0.14, 0.09, '210,208,204,0.2'], [0.37, 0.09, '210,208,204,0.2'], [0.63, 0.09, '210,208,204,0.2'], [0.86, 0.09, '210,208,204,0.2'], [0.255, 0.07, '22,22,24,0.26'], [0.745, 0.07, '22,22,24,0.26']] as const) {
      const g = c.createLinearGradient((x - sw) * w, 0, (x + sw) * w, 0);
      const off = col.replace(/,[\d.]+$/, ',0');
      g.addColorStop(0, `rgba(${off})`);
      g.addColorStop(0.5, `rgba(${col})`);
      g.addColorStop(1, `rgba(${off})`);
      c.fillStyle = g;
      c.fillRect((x - sw) * w, 0, sw * 2 * w, h);
    }
    // Flicken
    for (const [x, y, pw, ph, v] of [[0.06, 0.2, 0.3, 0.09, 62], [0.6, 0.66, 0.34, 0.06, 78]]) {
      c.fillStyle = `rgba(${v},${v},${v + 3},0.4)`;
      c.fillRect(x * w, y * h, pw * w, ph * h);
      c.strokeStyle = 'rgba(22,22,24,0.4)';
      c.lineWidth = 2;
      c.strokeRect(x * w, y * h, pw * w, ph * h);
    }
    // Splittkorn
    for (let i = 0; i < 90000; i++) {
      const v = 62 + r() * 105;
      c.fillStyle = `rgba(${v + 3},${v + 1},${v - 2},0.36)`;
      const q = 0.7 + r() * 0.8;
      c.fillRect(r() * w, r() * h, q, q);
    }
    // vergossene Risse
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      let x = r() * w;
      let y = 60 + r() * (h - 260);
      const side = r() > 0.5;
      c.strokeStyle = 'rgba(24,24,26,0.55)';
      c.lineWidth = 1.2 + r() * 1.2;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        x += (r() - 0.5) * (side ? 60 : 16);
        y += side ? (r() - 0.5) * 16 : 10 + r() * 12;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    // Ränder: Erde und Sand
    for (let i = 0; i < 2600; i++) {
      const x = Math.pow(r(), 3) * 26;
      c.fillStyle = `rgba(${112 + r() * 40},${100 + r() * 34},${78 + r() * 24},0.5)`;
      c.fillRect(r() > 0.5 ? x : w - x, r() * h, 2 + r() * 3, 2 + r() * 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Straßenbelag: feine Körnung ohne Risse (wird über 6 m gekachelt). */
export function roadTexture() {
  const t = canvasTexture('road', [256, 256], (c, w, h) => {
    const r = rng(91);
    c.fillStyle = '#9a9da2';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const v = 110 + Math.floor(r() * 110);
      c.fillStyle = `rgba(${v},${v},${v + 2},0.45)`;
      c.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Reifenstapel von der Seite: drei Reihen Altreifen, oben ein rot-weißes Förderband (wie an echten Rennstrecken). */
export function tyreWallTexture() {
  const t = canvasTexture('tyrewall', [256, 128], (g, w, h) => {
    g.fillStyle = '#121214';
    g.fillRect(0, 0, w, h);
    const belt = 22;
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 ? '#d22a22' : '#f1f1ee';
      g.fillRect(x, 0, 64, belt);
    }
    const rows = 3;
    const rh = (h - belt) / rows;
    for (let r = 0; r < rows; r++)
      for (let x = (r % 2) * 16; x < w + 32; x += 32) {
        const y = belt + r * rh;
        const grd = g.createLinearGradient(0, y, 0, y + rh);
        grd.addColorStop(0, '#2b2c30');
        grd.addColorStop(0.5, '#1a1b1e');
        grd.addColorStop(1, '#0b0b0c');
        g.fillStyle = grd;
        g.beginPath();
        g.roundRect(x - 15, y + 1.5, 30, rh - 3, 6);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(x - 12, y + 4, 24, 2);
      }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Werbebanden: vier erfundene Werbeflächen nebeneinander (Werkstatt, Öl, Reifen, Zündkerzen). */
export function adBoardTexture() {
  const ads: [string, string, string][] = [
    ['GARAGE KINGS', '#16181d', '#ff7a1a'],
    ['VOLLGAS ÖL', '#f2c200', '#141414'],
    ['GRIP REIFEN', '#1d3f8f', '#ffffff'],
    ['FUNKE ZÜNDKERZEN', '#c8231e', '#ffffff'],
  ];
  const t = canvasTexture('adboards', [2048, 128], (g, w, h) => {
    const pw = w / ads.length;
    ads.forEach(([text, bg, fg], i) => {
      g.fillStyle = bg;
      g.fillRect(i * pw, 0, pw, h);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(i * pw, 0, pw, 10);
      g.fillStyle = fg;
      g.font = `900 ${text.length > 13 ? 58 : 70}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, i * pw + pw / 2, h / 2 + 4, pw - 30);
      g.fillStyle = '#0c0d10';
      g.fillRect(i * pw, 0, 4, h);
    });
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Quer über die Fahrspur: dunkler Gummiabrieb, zu den Rändern weich auslaufend (als Alpha). */
export function rubberTexture() {
  const t = canvasTexture('rubber', [64, 64], (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#000');
    grd.addColorStop(0.25, '#9a9a9a');
    grd.addColorStop(0.4, '#c8c8c8');
    grd.addColorStop(0.5, '#8a8a8a');
    grd.addColorStop(0.6, '#c8c8c8');
    grd.addColorStop(0.75, '#9a9a9a');
    grd.addColorStop(1, '#000');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Kennzeichen im deutschen Format: blaues Feld, schwarze Schrift, geprägter Rand. */
export function plateTexture(text: string) {
  return canvasTexture('plate:' + text, [256, 56], (c, w, h) => {
    c.fillStyle = '#f1f1ec';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f4aa5';
    c.fillRect(3, 3, 24, h - 6);
    c.fillStyle = '#ffffff';
    c.font = '700 16px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('D', 15, h - 9);
    c.strokeStyle = '#17181a';
    c.lineWidth = 3;
    c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = '#141416';
    c.font = '700 42px "DIN Alternate", "Arial Narrow", Arial, sans-serif';
    c.textBaseline = 'middle';
    c.fillText(text, 30 + (w - 30) / 2, h / 2 + 3, w - 46);
  });
}

/** Trapezblech der Hallendecke: helle Stege, dunkle Sicken, Querstöße. */
export function trapezoidTexture() {
  const t = canvasTexture('trapezoid', [128, 512], (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    for (const [p, col] of [[0, '#8f9296'], [0.08, '#787b80'], [0.36, '#74777c'], [0.44, '#b9bbbd'], [0.52, '#d8d8d6'], [0.9, '#d3d3d0'], [0.97, '#a6a8ab'], [1, '#8f9296']] as const) g.addColorStop(p, col);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const r = rng(151);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '40,40,44'},0.04)`;
      c.fillRect(r() * w, r() * h, 2, 6 + r() * 30);
    }
    c.fillStyle = 'rgba(40,42,46,0.4)';
    for (const y of [0, h / 2]) c.fillRect(0, y, w, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Blick durch das Oberlicht: Himmel mit Wolken über Baumwipfeln. */
export function skylightTexture() {
  return canvasTexture('skylight', [512, 224], (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7fabdc');
    g.addColorStop(1, '#dcebf6');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const r = rng(163);
    for (let i = 0; i < 90; i++) {
      const x = 60 + r() * 380;
      const y = 40 + r() * 70 + Math.sin(x * 0.02) * 16;
      const rad = 10 + r() * 30;
      const q = c.createRadialGradient(x, y, 1, x, y, rad);
      q.addColorStop(0, 'rgba(255,255,255,0.3)');
      q.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = q;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 2600; i++) {
      const x = r() * w;
      const top = h - 46 - 26 * Math.abs(Math.sin(x * 0.021)) - 12 * Math.sin(x * 0.07);
      const v = r();
      c.fillStyle = `rgba(${44 + v * 60},${62 + v * 70},${34 + v * 34},0.9)`;
      c.beginPath();
      c.arc(x, top + r() * (h - top), 2 + r() * 4, 0, 6.3);
      c.fill();
    }
  });
}
