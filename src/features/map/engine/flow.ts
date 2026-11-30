import type { Map as MaplibreMap } from 'maplibre-gl';
import type { BoilerStatus } from '@/shared/api/types';
import { hexToRgb, stablePhase } from './geometry';

/**
 * OQIM QATLAMI — kotyoldan tuman markaziga «kabel» va undagi doimiy impulslar.
 *
 * ⚠️⚠️ NIMA UCHUN CANVAS, WebGL qatlam yoki GeoJSON EMAS:
 *   • GeoJSON nuqtalarni har kadrda `setData` qilish MapLibre'ni har kadrda
 *     qayta kesishga (worker) majburlardi — 200 kotyolda ham xarita qotardi;
 *   • WebGL maxsus qatlam har kadrda BUTUN xaritani qayta chizdirardi;
 *   • canvas esa faqat o'z chiziqlarini chizadi: kadr narxi ~1 ms.
 *
 * ⚠️ SINXRON: xarita qimirlayotganda chizish MapLibre'ning `render`
 * hodisasida (o'sha kadrning o'zida) bajariladi — chiziqlar surishda
 * xaritadan «orqada qolmaydi». Xarita tinch turganda o'z sikli (≈45 fps)
 * faqat impulslarni yurgizadi.
 *
 * ⚠️ BEZAK EMAS — MA'LUMOT: impuls tezligi holatga bog'liq (faol tez,
 * ishlamayotgan sekin), aloqasi yo'q kotyolda OQIM YO'Q — chiziq uzuq-uzuq
 * va jim. «Hamma joyda bir xil oqim» ishlamayotgan qozonxonani ham
 * «ishlayapti» qilib ko'rsatgan bo'lardi.
 *
 * ⚠️ Ko'rinmasa ishlamaydi: tab yashirin, xarita ekrandan tashqarida yoki
 * «harakatni kamaytirish» yoqilgan bo'lsa — sikl to'xtaydi (chiziqlar
 * qoladi, impulslar yo'q).
 */

export interface FlowItem {
  id: string;
  lng: number;
  lat: number;
  hubId: string;
  status: BoilerStatus;
  /** Chiziq va impuls rangi (holat yoki termal). */
  color: string;
}

export interface FlowHub {
  id: string;
  lng: number;
  lat: number;
  /** Markaz belgisining radiusi, px — chiziq shu chetda tugaydi. */
  radius: number;
}

export interface FlowData {
  flows: FlowItem[];
  hubs: FlowHub[];
  /** Tuman ko'rinishi — chiziqlar qalinroq, impulslar kattaroq. */
  detail: 'region' | 'district';
  dark: boolean;
  reducedMotion: boolean;
  enabled: boolean;
}

/** Impuls tezligi, px/s — ekranda bir xil, zoomga bog'liq emas. */
const SPEED: Record<BoilerStatus, number> = {
  active: 44,
  medium: 31,
  inactive: 16,
  offline: 0,
};

const TAIL = 4;

type Curve = {
  flow: FlowItem;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  length: number;
};

export class FlowOverlay {
  private readonly map: MaplibreMap;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private data: FlowData = {
    flows: [],
    hubs: [],
    detail: 'region',
    dark: false,
    reducedMotion: false,
    enabled: false,
  };
  private offsetOf: (id: string) => [number, number] | undefined = () =>
    undefined;
  private rgbCache = new Map<string, string>();
  private dpr = 1;
  private width = 0;
  private height = 0;
  private raf = 0;
  private running = false;
  private last = 0;
  private lastDraw = 0;
  private clock = 0;
  private inView = true;
  private observer: IntersectionObserver | null = null;
  /** Kadr narxi (ms, silliq o'rtacha) — sekin qurilmada dumlar qisqaradi. */
  private cost = 0;
  private quality = 2;

  constructor(map: MaplibreMap) {
    this.map = map;
    const canvas = document.createElement('canvas');
    canvas.className = 'iss-flow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    /* ⚠️ Xarita kanvasidan KEYIN, markerlardan OLDIN: chiziqlar xarita
       ustida, lekin pinlar va tuman belgilari ostida qoladi. */
    const host = map.getCanvasContainer();
    host.insertBefore(canvas, map.getCanvas().nextSibling);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    map.on('resize', this.onResize);
    map.on('render', this.onRender);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(([entry]) => {
        this.inView = entry?.isIntersecting ?? true;
        this.sync();
      });
      this.observer.observe(map.getContainer());
    }
    this.onResize();
  }

  /** Pin ekranda surilgan bo'lsa (yonma-yon pinlar yelpig'ichi) — chiziq pin uchidan chiqsin. */
  setOffsetResolver(fn: (id: string) => [number, number] | undefined): void {
    this.offsetOf = fn;
  }

  setData(data: FlowData): void {
    this.data = data;
    this.sync();
    this.draw();
  }

  destroy(): void {
    this.stop();
    this.map.off('resize', this.onResize);
    this.map.off('render', this.onRender);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.observer?.disconnect();
    this.canvas.remove();
  }

  /* ───────────────────────── Hodisalar ───────────────────────── */

  private readonly onResize = (): void => {
    const container = this.map.getContainer();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = container.clientWidth;
    this.height = container.clientHeight;
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.draw();
  };

  /** Xarita o'zi chizgan har kadrda — surish/zoom paytida aniq sinxron. */
  private readonly onRender = (): void => {
    this.draw();
  };

  private readonly onVisibility = (): void => {
    this.sync();
  };

  /* ───────────────────────── Sikl ───────────────────────── */

  private sync(): void {
    const should =
      this.data.enabled &&
      !this.data.reducedMotion &&
      !document.hidden &&
      this.inView &&
      this.data.flows.some((flow) => SPEED[flow.status] > 0);
    if (should) this.start();
    else this.stop();
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    // Uzoq tanaffusdan keyin impulslar «sakramasin».
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.clock += dt;
    /* ⚠️ Xarita qimirlayotganda chizish `render` hodisasida — bu yerda
       ikkinchi marta chizish bekorga ish. Tinch turganda ≈45 fps yetarli. */
    if (!this.map.isMoving() && now - this.lastDraw >= 21) {
      const t0 = performance.now();
      this.draw();
      this.cost = this.cost * 0.9 + (performance.now() - t0) * 0.1;
      if (this.cost > 7 && this.quality > 0) {
        this.quality -= 1;
        this.cost = 4;
      } else if (this.cost < 2 && this.quality < 2) {
        this.quality += 1;
        this.cost = 4;
      }
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /* ───────────────────────── Chizish ───────────────────────── */

  private rgb(color: string): string {
    let value = this.rgbCache.get(color);
    if (!value) {
      value = color.startsWith('rgb(') ? color.slice(4, -1) : hexToRgb(color);
      this.rgbCache.set(color, value);
    }
    return value;
  }

  private curves(): Curve[] {
    const { flows, hubs, detail } = this.data;
    const map = this.map;
    const district = detail === 'district';
    const margin = 60;
    const hubPx = new Map<string, { x: number; y: number; r: number }>();
    for (const hub of hubs) {
      const p = map.project([hub.lng, hub.lat]);
      hubPx.set(hub.id, { x: p.x, y: p.y, r: hub.radius });
    }

    const out: Curve[] = [];
    for (const flow of flows) {
      const hub = hubPx.get(flow.hubId);
      if (!hub) continue;
      const p = map.project([flow.lng, flow.lat]);
      const offset = district ? this.offsetOf(flow.id) : undefined;
      const x0 = p.x + (offset?.[0] ?? 0);
      const y0 = p.y + (offset?.[1] ?? 0);
      const dx = hub.x - x0;
      const dy = hub.y - y0;
      const len = Math.hypot(dx, dy);
      // Markazga juda yaqin — «oqim» nuqta bo'lib, belgi ostida yo'qoladi.
      if (len < hub.r + 10) continue;
      // Ekrandan butunlay tashqarida — chizilmaydi.
      if (
        Math.max(x0, hub.x) < -margin ||
        Math.min(x0, hub.x) > this.width + margin ||
        Math.max(y0, hub.y) < -margin ||
        Math.min(y0, hub.y) > this.height + margin
      ) {
        continue;
      }
      /* Egrilik — hammasi BIR tomonga (soat yo'nalishida): markaz atrofida
         yumshoq «girdob», tikanli kirpi emas. */
      const bend = Math.min(90, Math.max(6, len * 0.16));
      const nx = -dy / len;
      const ny = dx / len;
      const qx = (x0 + hub.x) / 2 + nx * bend;
      const qy = (y0 + hub.y) / 2 + ny * bend;
      /* Chiziq markaz belgisining CHETIDA tugaydi: egri chiziq `tEnd` da
         kesiladi (de Casteljau) — u belgi ostiga kirib ketmaydi. */
      const tEnd = Math.max(0.05, 1 - (hub.r + 3) / len);
      const s = 1 - tEnd;
      const cx = x0 + (qx - x0) * tEnd;
      const cy = y0 + (qy - y0) * tEnd;
      const x1 = s * s * x0 + 2 * s * tEnd * qx + tEnd * tEnd * hub.x;
      const y1 = s * s * y0 + 2 * s * tEnd * qy + tEnd * tEnd * hub.y;
      const chord = Math.hypot(x1 - x0, y1 - y0);
      const poly = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
      out.push({ flow, x0, y0, cx, cy, x1, y1, length: (chord + poly) / 2 });
    }
    return out;
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.lastDraw = performance.now();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    const { flows, detail, dark, enabled, reducedMotion } = this.data;
    if (!enabled || flows.length === 0) return;

    const district = detail === 'district';
    const curves = this.curves();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1) KABELLAR — rang bo'yicha guruhlab, bitta buyruq bilan.
    const groups = new Map<string, Curve[]>();
    for (const curve of curves) {
      const key =
        curve.flow.status === 'offline' ? '__offline' : curve.flow.color;
      const list = groups.get(key);
      if (list) list.push(curve);
      else groups.set(key, [curve]);
    }
    for (const [key, list] of groups) {
      ctx.beginPath();
      for (const c of list) {
        ctx.moveTo(c.x0, c.y0);
        ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1);
      }
      if (key === '__offline') {
        ctx.setLineDash(district ? [3, 5] : [2, 4]);
        ctx.strokeStyle = dark
          ? 'rgba(150,165,185,0.42)'
          : 'rgba(99,115,134,0.45)';
        ctx.lineWidth = district ? 1.2 : 0.8;
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const rgb = this.rgb(key);
      // Yumshoq «nur» — faqat tuman ko'rinishida (viloyatda shovqin bo'lardi).
      if (district) {
        ctx.strokeStyle = `rgba(${rgb},${dark ? 0.12 : 0.08})`;
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(${rgb},${
        district ? (dark ? 0.55 : 0.5) : dark ? 0.44 : 0.42
      })`;
      ctx.lineWidth = district ? 1.4 : 1.05;
      ctx.stroke();
    }

    if (reducedMotion) return;

    // 2) IMPULSLAR — markazga oqadigan yorug' nuqtalar.
    const head = district ? 2.6 : 1.9;
    const spacing = district ? 5.5 : 4.2;
    const tail = this.quality === 0 ? 1 : this.quality === 1 ? 2 : TAIL;
    /* Har rang × dum pog'onasi uchun bitta yo'l: 200 kotyol × 3 impuls ×
       5 nuqta — bir necha o'nlab chizish buyrug'i, minglab emas. */
    const buckets = new Map<string, Path2D[]>();
    const glows = new Map<string, Path2D>();
    const cores = new Path2D();

    for (const c of curves) {
      const speed = SPEED[c.flow.status];
      if (speed <= 0 || c.length < 8) continue;
      const count = Math.max(
        1,
        Math.min(4, Math.round(c.length / (district ? 120 : 90))),
      );
      const phase = stablePhase(c.flow.id);
      let paths = buckets.get(c.flow.color);
      if (!paths) {
        paths = Array.from({ length: TAIL + 1 }, () => new Path2D());
        buckets.set(c.flow.color, paths);
      }
      let glow = glows.get(c.flow.color);
      if (!glow) {
        glow = new Path2D();
        glows.set(c.flow.color, glow);
      }
      for (let k = 0; k < count; k += 1) {
        const prog =
          ((((this.clock * speed) / c.length + phase + k / count) % 1) + 1) %
          1;
        for (let j = tail; j >= 0; j -= 1) {
          const t = prog - (j * spacing) / c.length;
          if (t < 0) continue;
          const u = 1 - t;
          const x = u * u * c.x0 + 2 * u * t * c.cx + t * t * c.x1;
          const y = u * u * c.y0 + 2 * u * t * c.cy + t * t * c.y1;
          const r = head * (1 - j * 0.16);
          paths[j].moveTo(x + r, y);
          paths[j].arc(x, y, r, 0, Math.PI * 2);
          if (j === 0) {
            const g = head * 2.8;
            glow.moveTo(x + g, y);
            glow.arc(x, y, g, 0, Math.PI * 2);
            if (district) {
              const w = head * 0.42;
              cores.moveTo(x + w, y);
              cores.arc(x, y, w, 0, Math.PI * 2);
            }
          }
        }
      }
    }

    const alphas = [1, 0.62, 0.4, 0.24, 0.12];
    for (const [color, glow] of glows) {
      ctx.fillStyle = `rgba(${this.rgb(color)},${dark ? 0.24 : 0.16})`;
      ctx.fill(glow);
    }
    for (const [color, paths] of buckets) {
      const rgb = this.rgb(color);
      for (let j = paths.length - 1; j >= 0; j -= 1) {
        ctx.fillStyle = `rgba(${rgb},${alphas[j]})`;
        ctx.fill(paths[j]);
      }
    }
    if (district) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fill(cores);
    }
  }
}
