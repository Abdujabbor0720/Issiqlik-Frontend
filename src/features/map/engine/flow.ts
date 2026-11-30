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
 * ⚠️ USLUB — «optik tola»: kabel bo'ylab dumi ingichkalashib so'nadigan
 * yorug' CHIZIQ-impuls yuradi va markazga «singib» ketadi. Yaltiroq nuqtalar,
 * nur halqalari va oq yadrolar YO'Q — ular (eski versiyada) bolalarcha
 * «munchoq» bo'lib ko'rinardi (foydalanuvchi e'tirozi, 2026-11-30).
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
  active: 40,
  medium: 28,
  inactive: 15,
  offline: 0,
};

type Curve = {
  flow: FlowItem;
  /** Kotyolning HAQIQIY ekran nuqtasi (pin surilgan bo'lsa, x0/y0 dan farq qiladi). */
  tx: number;
  ty: number;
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
      const bend = Math.min(60, Math.max(4, len * 0.1));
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
      out.push({
        flow,
        tx: p.x,
        ty: p.y,
        x0,
        y0,
        cx,
        cy,
        x1,
        y1,
        length: (chord + poly) / 2,
      });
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

    /*
     * 0) HAQIQIY JOY — pin yonma-yon qozonlar tufayli ekranda surilgan
     * bo'lsa, kotyolning aniq nuqtasida kichik nuqta va undan pinga ingichka
     * bog'lovchi. Usiz surilgan qozon boshqa joyda turgandek ko'rinardi.
     */
    if (district) {
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = dark ? 'rgba(220,230,245,0.55)' : 'rgba(30,45,70,0.5)';
      ctx.beginPath();
      const dots: Curve[] = [];
      for (const c of curves) {
        if (Math.hypot(c.x0 - c.tx, c.y0 - c.ty) < 2) continue;
        ctx.moveTo(c.tx, c.ty);
        ctx.lineTo(c.x0, c.y0);
        dots.push(c);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      for (const c of dots) {
        ctx.beginPath();
        ctx.arc(c.tx, c.ty, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = c.flow.color;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = dark ? 'rgba(6,11,19,0.95)' : '#ffffff';
        ctx.stroke();
      }
    }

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
      ctx.strokeStyle = `rgba(${rgb},${
        district ? (dark ? 0.42 : 0.4) : dark ? 0.34 : 0.32
      })`;
      ctx.lineWidth = district ? 1.2 : 0.9;
      ctx.stroke();
    }

    if (reducedMotion) return;

    /*
     * 2) IMPULSLAR — dumi ingichkalashib so'nadigan yorug' chiziq. Impuls
     * `segs` bo'lakka bo'linadi: dumdan boshga qarab shaffoflik va qalinlik
     * ortadi. Har rang × bo'lak uchun BITTA yo'l — 200 kabelda ham bir necha
     * o'nlab chizish buyrug'i. Bosh markazga yetganda to'xtaydi, dum esa
     * yetib kelib, impuls markazga «singib» ketadi.
     */
    const streak = district ? 34 : 20;
    const segs = this.quality === 0 ? 4 : this.quality === 1 ? 6 : 9;
    const buckets = new Map<string, Path2D[]>();
    const point = (c: Curve, s: number): [number, number] => {
      const t = Math.max(0, Math.min(1, s / c.length));
      const u = 1 - t;
      return [
        u * u * c.x0 + 2 * u * t * c.cx + t * t * c.x1,
        u * u * c.y0 + 2 * u * t * c.cy + t * t * c.y1,
      ];
    };

    for (const c of curves) {
      const speed = SPEED[c.flow.status];
      if (speed <= 0 || c.length < 12) continue;
      const count = c.length > (district ? 260 : 180) ? 2 : 1;
      const phase = stablePhase(c.flow.id);
      // Yo'l = kabel + impuls uzunligi: bosh to'xtagach dum ham yetib keladi.
      const travel = c.length + streak;
      let paths = buckets.get(c.flow.color);
      if (!paths) {
        paths = Array.from({ length: segs }, () => new Path2D());
        buckets.set(c.flow.color, paths);
      }
      for (let k = 0; k < count; k += 1) {
        const prog =
          ((((this.clock * speed) / travel + phase + k / count) % 1) + 1) % 1;
        const raw = prog * travel;
        const headS = Math.min(c.length, raw);
        const tailS = Math.max(0, raw - streak);
        if (headS - tailS < 1) continue;
        for (let i = 0; i < segs; i += 1) {
          const a = tailS + ((headS - tailS) * i) / segs;
          const b = tailS + ((headS - tailS) * (i + 1)) / segs;
          const [ax, ay] = point(c, a);
          const [bx, by] = point(c, b);
          paths[i].moveTo(ax, ay);
          paths[i].lineTo(bx, by);
        }
      }
    }

    ctx.lineCap = 'round';
    const w0 = district ? 0.7 : 0.5;
    const w1 = district ? 2.6 : 1.7;
    for (const [color, paths] of buckets) {
      const rgb = this.rgb(color);
      /* Bosh — rangning yorug'roq tusi (oqqa 35% aralash): «yorug'lik»
         hissi, lekin rang (holat) yo'qolmaydi. */
      const [r, g, b] = rgb.split(',').map(Number);
      const lit = `${Math.round(r + (255 - r) * 0.35)},${Math.round(
        g + (255 - g) * 0.35,
      )},${Math.round(b + (255 - b) * 0.35)}`;
      for (let i = 0; i < paths.length; i += 1) {
        const k = (i + 1) / paths.length;
        ctx.strokeStyle = `rgba(${i === paths.length - 1 ? lit : rgb},${(
          k ** 1.5
        ).toFixed(3)})`;
        ctx.lineWidth = w0 + (w1 - w0) * k;
        ctx.stroke(paths[i]);
      }
    }
  }
}
