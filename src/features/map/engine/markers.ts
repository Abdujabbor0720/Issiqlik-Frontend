import type { BoilerPoint, DistrictStats } from '@/shared/api/types';
import {
  BOILER_STATUS,
  ROOM_CONDITION,
  STATUS_ORDER,
} from '@/shared/constants/status';
import {
  kotyolPinHtml,
  kotyolPinWidth,
  updateKotyolPin,
  type KotyolPinReading,
} from '@/shared/ui/KotyolBelgi';
import { boilerName } from '@/shared/utils/boiler';
import { formatRelativeUz } from '@/shared/utils/date';
import { formatNumber, formatTemperature } from '@/shared/utils/format';
import { esc, stablePhase } from './geometry';
import { thermalHex } from '@/shared/constants/thermal';

/**
 * XARITA USTIDAGI HTML ELEMENTLAR — tuman belgilari, kotyol pinlari,
 * puls va ko'rsatma kartalari.
 *
 * ⚠️⚠️ Bu yerda React ishlamaydi: MapLibre markeri oddiy DOM elementini
 * oladi. Bazadan kelgan HAR BIR qiymat — matn ham, son ham — `esc()` dan
 * o'tadi. Muassasa nomi qurilmadan keladi (`institution_name`, proshivka
 * `<` va `>` ni o'tkazadi): xom qo'yilsa — saqlangan XSS. Faqat
 * kodning o'zidagi doimiylar (holat rangi, SVG belgisi) xom qoladi.
 *
 * ⚠️ Nima uchun HTML, WebGL emas: bular SANOQLI (16 tuman, tumandagi
 * 10–40 kotyol) va ularga ilovaning O'Z shriftlari, klaviatura bilan
 * fokus (`<button>`) va CSS animatsiyasi kerak. Ko'p sonli nuqtalar
 * (viloyatdagi barcha kotyollar) esa WebGL qatlamida (`layers.ts`).
 */

const SNOWFLAKE =
  '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5 4.9 17.5"/></svg>';

/* ─────────────────────────── Tuman belgisi ─────────────────────────── */

/**
 * TUMAN BELGISI O'LCHAMI, px — kotyollar SONIGA qarab.
 *
 * ⚠️ 29 ta qozonxonali tuman 2 talisidan ko'zga ko'proq tashlanishi kerak:
 * hammasi bir xil bo'lsa, xarita faqat RANG orqali gapirardi va rangni
 * ajrata olmaydigan foydalanuvchi uchun u jim bo'lib qolardi.
 */
export function districtBadgeSize(total: number, compact: boolean): number {
  const base = total >= 20 ? 46 : total >= 10 ? 42 : total >= 1 ? 38 : 32;
  /* Telefonda (tor xarita) ~32% kichikroq — 16 tuman 330 px ga sig'sin. */
  return compact ? Math.round(base * 0.68) : base;
}

/**
 * HOLAT HALQASI — tumandagi kotyollar taqsimoti (faol / o'rta / ishlamayapti
 * / aloqa yo'q) doira bo'ylab.
 *
 * ⚠️ Bitta «ustun» rang EMAS: ilgari belgi tumandagi KO'PCHILIK holat
 * rangida bo'yalardi va 10 tadan 4 tasi ishlamayotgan tuman «yashil»
 * ko'rinardi. Halqa esa ulushni bir qarashda aytadi.
 *
 * ⚠️⚠️ Belgi BIR MARTA quriladi, keyin JOYIDA yangilanadi
 * (`updateDistrictBadge`). `innerHTML` bilan qayta qurilsa, har jonli
 * yangilanishda kirish animatsiyasi qaytadan boshlanib, xarita «miltillardi».
 * Joyida yangilanganda esa yoylar yangi ulushga SILLIQ suriladi (CSS
 * `transition`) — holat o'zgargani ko'zga tashlanadi, lekin shovqin yo'q.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

export function districtBadgeElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'iss-dbadge';
  const disc = document.createElement('button');
  disc.type = 'button';
  disc.className = 'iss-dbadge__disc';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'iss-ring');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(SVG_NS, 'circle');
  track.setAttribute('class', 'iss-ring__track');
  svg.appendChild(track);
  const group = document.createElementNS(SVG_NS, 'g');
  for (const status of STATUS_ORDER) {
    const arc = document.createElementNS(SVG_NS, 'circle');
    arc.setAttribute('class', 'iss-ring__arc');
    arc.setAttribute('stroke', BOILER_STATUS[status].hex);
    arc.dataset.status = status;
    group.appendChild(arc);
  }
  svg.appendChild(group);
  const num = document.createElement('span');
  num.className = 'iss-dbadge__num';
  disc.append(svg, num);
  const name = document.createElement('span');
  name.className = 'iss-dbadge__name';
  el.append(disc, name);
  return el;
}

export function updateDistrictBadge(
  el: HTMLElement,
  props: DistrictStats,
  size: number,
): void {
  const disc = el.querySelector<HTMLButtonElement>('.iss-dbadge__disc');
  const svg = el.querySelector<SVGSVGElement>('svg.iss-ring');
  const track = el.querySelector<SVGCircleElement>('.iss-ring__track');
  const group = svg?.querySelector('g');
  const num = el.querySelector<HTMLElement>('.iss-dbadge__num');
  const name = el.querySelector<HTMLElement>('.iss-dbadge__name');
  if (!disc || !svg || !track || !group || !num || !name) return;

  const working =
    props.total === 0
      ? 'qozonxona yo‘q'
      : `${props.workingPercent}% ishlayapti`;
  disc.style.width = `${size}px`;
  disc.style.height = `${size}px`;
  disc.setAttribute(
    'aria-label',
    `${props.name}: ${props.total} ta qozonxona, ${working}`,
  );

  const stroke = size >= 40 ? 4 : 3.4;
  const c0 = size / 2;
  const r = (size - stroke) / 2 - 0.5;
  const c = 2 * Math.PI * r;
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  for (const [k, v] of [
    ['cx', c0],
    ['cy', c0],
    ['r', r.toFixed(2)],
    ['stroke-width', stroke],
  ] as const) {
    track.setAttribute(k, String(v));
  }
  group.setAttribute('transform', `rotate(-90 ${c0} ${c0})`);

  const sum = STATUS_ORDER.reduce((acc, status) => acc + props[status], 0);
  const nonZero = STATUS_ORDER.filter((status) => props[status] > 0).length;
  const gap = nonZero > 1 ? Math.min(2.2, c * 0.02) : 0;
  let offset = 0;
  for (const arc of Array.from(group.children) as SVGCircleElement[]) {
    const status = arc.dataset.status as (typeof STATUS_ORDER)[number];
    const value = props[status] ?? 0;
    const len = sum > 0 ? (value / sum) * c : 0;
    const dash = value > 0 ? Math.max(0.6, len - gap) : 0;
    arc.setAttribute('cx', String(c0));
    arc.setAttribute('cy', String(c0));
    arc.setAttribute('r', r.toFixed(2));
    arc.setAttribute('stroke-width', String(stroke));
    arc.setAttribute(
      'stroke-dasharray',
      `${dash.toFixed(2)} ${(c - dash).toFixed(2)}`,
    );
    arc.setAttribute('stroke-dashoffset', (-offset).toFixed(2));
    offset += len;
  }

  num.textContent = formatNumber(props.total);
  num.style.fontSize = `${props.total >= 100 ? 10.5 : size >= 40 ? 14 : size >= 32 ? 12.5 : 10.5}px`;
  name.textContent = props.shortName;
}

/* ─────────────────────────── Kotyol pini ─────────────────────────── */

/**
 * Pin TUZILMASI imzosi — harorat KIRMAYDI: harorat har daqiqada o'zgaradi va
 * u faqat chip matnini yangilaydi (`updatePinTemperature`). Tuzilma qayta
 * qurilsa, «ishlamayapti» sonari va sichqoncha holati har safar uzilardi.
 */
export function pinSignature(point: BoilerPoint): string {
  return `${point.status}|${point.rooms?.cold ?? 0}|${point.organizationName ?? ''}|${point.lotNumber ?? ''}`;
}

function pinTemperatureText(point: BoilerPoint): string {
  return point.temperature === null
    ? '—'
    : `${point.temperature.toFixed(1).replace('.', ',')}°`;
}

function pinAriaLabel(point: BoilerPoint): string {
  return `${boilerName(point.organizationName, point.lotNumber)} — ${BOILER_STATUS[point.status].label}, ${
    point.temperature === null
      ? 'harorat yo‘q'
      : formatTemperature(point.temperature)
  }`;
}

function pinReading(point: BoilerPoint): KotyolPinReading {
  return {
    id: point.id,
    temperature: point.temperature,
    offline: point.status === 'offline',
  };
}

export function updatePinTemperature(
  el: HTMLElement,
  point: BoilerPoint,
): void {
  /* Termometr simobi eski darajadan yangisiga SILLIQ suriladi — pin qayta
     qurilmaydi, shuning uchun harorat o'zgargani ko'z oldida ko'rinadi. */
  updateKotyolPin(el, pinReading(point));
  const chip = el.querySelector<HTMLElement>('.iss-pin__temp');
  const text = pinTemperatureText(point);
  if (chip && chip.textContent !== text) chip.textContent = text;
  el.querySelector('.iss-pin__head')?.setAttribute(
    'aria-label',
    pinAriaLabel(point),
  );
}

/**
 * KOTYOL PINI — tuman ko'rinishida.
 *
 * Shakl: holat rangidagi yumaloq «plitka» + oq qozon belgisi + ostida
 * nuqtaga qaragan uchi. Yonida — harorat chipi. ⚠️ «Ishlamayapti» pinida
 * SONAR to'lqini: rahbar tumanni ochganda ko'z birinchi unga tushadi.
 *
 * ⚠️ Pin — `<button>`: klaviatura bilan Tab orqali yurib, Enter bilan
 * ochish mumkin. `<div>` bo'lsa, u ekran o'quvchi uchun umuman yo'q edi.
 */
export function boilerPinElement(
  point: BoilerPoint,
  compact: boolean,
): HTMLElement {
  const el = document.createElement('div');
  el.className = 'iss-pin';
  fillPin(el, point, compact);
  return el;
}

export function fillPin(
  el: HTMLElement,
  point: BoilerPoint,
  compact: boolean,
): void {
  const meta = BOILER_STATUS[point.status];
  const cold = Boolean(point.rooms && point.rooms.cold > 0);
  const alarm = point.status === 'inactive';
  /* Qozon BO'YI va yer ellipsi ENI — `pinMetrics` bilan AYNI (joylashuv,
     ko'rsatma siljishi va kabel boshi shu o'lchamlarga tayanadi). */
  const { height, width, body } = pinMetrics(compact);
  /* Bo'sh element — birinchi chiqish (belgi «to'ladi»); to'la element —
     holat o'zgarib QAYTA qurilmoqda: belgi darhol joyida turadi. */
  const intro = el.childElementCount === 0;
  el.dataset.status = point.status;
  el.classList.toggle('is-cold', cold);
  el.classList.toggle('is-alarm', alarm);
  el.style.setProperty('--st', meta.hex);
  el.style.setProperty('--h', `${height}px`);
  el.style.setProperty('--w', `${width}px`);
  el.style.setProperty('--bw', `${body}px`);
  el.style.setProperty(
    '--delay',
    `${(-stablePhase(point.id) * 2.6).toFixed(2)}s`,
  );

  const temp = pinTemperatureText(point);

  el.innerHTML = `<span class="iss-pin__halo" aria-hidden="true"></span>${
    alarm
      ? '<span class="iss-pin__sonar" aria-hidden="true"></span><span class="iss-pin__sonar is-late" aria-hidden="true"></span>'
      : ''
  }
    <button type="button" class="iss-pin__head" aria-label="${esc(pinAriaLabel(point))}">${kotyolPinHtml(
      height,
      pinReading(point),
      { intro, delay: stablePhase(point.id) * 0.35 },
    )}${
      cold
        ? `<span class="iss-pin__cold" title="Sovuq xona bor">${SNOWFLAKE}</span>`
        : ''
    }</button>
    <span class="iss-pin__temp" aria-hidden="true">${esc(temp)}</span>`;
}

/**
 * PIN O'LCHAMLARI — yagona joy: qozon bo'yi (`height`), siluet eni (`body`)
 * va yer ellipsi eni (`width`). Joylashuv (yelpig'ich), ko'rsatma siljishi va
 * chizish shu qiymatlardan foydalanadi — ikki joyda yozilsa, ajralib ketardi.
 */
export function pinMetrics(compact: boolean): {
  height: number;
  body: number;
  width: number;
} {
  const height = compact ? 46 : 60;
  const body = kotyolPinWidth(height);
  /* Juft en — pin markazi butun pikselda (yarim piksel rasmni xiralashtiradi). */
  return { height, body, width: 2 * Math.round((body * 1.35) / 2) };
}

/* ───────────────────────── Puls va to'lqin ───────────────────────── */

/**
 * VILOYAT ko'rinishida «ishlamayapti» kotyol atrofidagi SONAR.
 *
 * ⚠️ CSS animatsiyasi (faqat `transform`/`opacity`) — brauzer uni
 * kompozitorda bajaradi va xarita (WebGL) har kadrda QAYTA CHIZILMAYDI.
 * Canvas'da chizilsa, butun xarita sekundiga 60 marta qayta render
 * bo'lardi — kuchsiz ofis kompyuterida aynan shu qotirardi.
 */
export function sonarElement(point: BoilerPoint): HTMLElement {
  const el = document.createElement('span');
  el.className = 'iss-sonar';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--st', BOILER_STATUS[point.status].hex);
  el.style.setProperty(
    '--delay',
    `${(-stablePhase(point.id) * 2.8).toFixed(2)}s`,
  );
  el.innerHTML = '<i></i><i></i>';
  return el;
}

/**
 * JONLI O'ZGARISH TO'LQINI — kotyol holati shu daqiqada o'zgardi.
 * Bir marta tarqaladi va o'zi yo'qoladi: «hozir mana shu yerda nimadir
 * bo'ldi» degan signal, doimiy shovqin emas.
 */
export function rippleElement(hex: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'iss-ripple';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--st', hex);
  el.innerHTML = '<i></i><i></i><i></i>';
  return el;
}

export function neighbourElement(label: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'iss-neighbour';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = label;
  return el;
}

/* ─────────────────────────── Ko'rsatmalar ─────────────────────────── */

export { thermalHex };

function workingTone(percent: number, total: number): string {
  if (total === 0) return 'is-none';
  if (percent >= 80) return 'is-ok';
  if (percent >= 55) return 'is-warn';
  return 'is-bad';
}

/**
 * TUMAN KARTASI — sichqoncha tuman ustida.
 *
 * ⚠️ Fon HAR DOIM to'q (yorug' rejimda ham): karta xarita USTIDA suzadi
 * va oq bo'lsa, och tumanlar ustida chegarasi yo'qolib ketardi.
 */
export function districtCardHtml(props: DistrictStats): string {
  const parts = STATUS_ORDER.map((status) => ({
    status,
    value: props[status],
  }));
  const sum = parts.reduce((acc, part) => acc + part.value, 0);
  const bar =
    sum > 0
      ? parts
          .filter((part) => part.value > 0)
          .map(
            (part) =>
              `<i style="flex:${esc(part.value)};background:${BOILER_STATUS[part.status].hex}"></i>`,
          )
          .join('')
      : '';

  const rows = parts
    .map(
      (part) =>
        `<span class="iss-card__stat${part.value === 0 ? ' is-zero' : ''}"><b style="background:${BOILER_STATUS[part.status].hex}"></b>${esc(
          BOILER_STATUS[part.status].short,
        )}<em>${esc(formatNumber(part.value))}</em></span>`,
    )
    .join('');

  return `<div class="iss-card">
    <div class="iss-card__top">
      <div>
        <div class="iss-card__eyebrow">${props.kind === 'city' ? 'Shahar' : 'Tuman'}</div>
        <div class="iss-card__title">${esc(props.name)}</div>
      </div>
      <span class="iss-card__pct ${workingTone(props.workingPercent, props.total)}">${
        props.total === 0 ? '—' : `${esc(props.workingPercent)}%`
      }<small>ishlayapti</small></span>
    </div>
    <div class="iss-card__bar">${bar}</div>
    <div class="iss-card__grid">${rows}</div>
    <div class="iss-card__foot">
      <span><em>${esc(formatNumber(props.total))}</em> qozonxona</span>
      <span><em>${esc(formatNumber(props.boilerUnits))}</em> kotyol</span>
      <span><em style="color:${thermalHex(props.avgTemperature)}">${esc(
        formatTemperature(props.avgTemperature),
      )}</em> o‘rtacha</span>
    </div>
  </div>`;
}

/** KOTYOL KARTASI — sichqoncha kotyol (nuqta yoki pin) ustida. */
export function boilerCardHtml(point: BoilerPoint): string {
  const meta = BOILER_STATUS[point.status];
  const rooms = point.rooms;
  return `<div class="iss-card is-boiler">
    <div class="iss-card__top">
      <div style="min-width:0">
        <span class="iss-card__chip" style="--st:${meta.hex}"><b></b>${esc(meta.label)}</span>
        <div class="iss-card__title is-clamp">${esc(
          boilerName(point.organizationName, point.lotNumber),
        )}</div>
        <div class="iss-card__sub">${esc(point.districtName)}${
          point.lotNumber ? ` · ${esc(point.lotNumber)}` : ''
        }</div>
      </div>
      <span class="iss-card__temp" style="color:${thermalHex(point.temperature)}">${
        point.temperature === null
          ? '—'
          : `${esc(point.temperature.toFixed(1).replace('.', ','))}<small>°C</small>`
      }</span>
    </div>
    <div class="iss-card__foot">
      <span><em>${esc(formatNumber(point.boilerCount))}</em> kotyol</span>
      ${
        rooms
          ? `<span><em>${esc(formatTemperature(rooms.avg))}</em> xonalar</span>${
              rooms.cold > 0
                ? `<span class="is-cold"><em>${esc(rooms.cold)}</em> sovuq xona</span>`
                : ''
            }`
          : ''
      }
      <span>${esc(point.lastReadingAt ? formatRelativeUz(point.lastReadingAt) : 'signal yo‘q')}</span>
    </div>
    <div class="iss-card__hint">Bosing — xonalar va tafsilot</div>
  </div>`;
}

export const COLD_HEX = ROOM_CONDITION.cold.hex;
