import "./_env";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { SHOP_THEMES, TREE, productKinds, shopTheme, type IconName } from "./_catalog";
import { slugify } from "../src/lib/slug";

/**
 * Draws every picture the shop uses (no stock photos, no network):
 *   public/products/<product-type>.webp and <product-type>-b.webp   (~105 item types x 2 views)
 *   public/vendors/shop-1..50.webp                                  (one storefront per seeded shop)
 *   public/vendors/default.webp, public/products/placeholder.webp, public/categories/<slug>.webp
 * Usage: npm run images
 */
const ROOT = path.resolve("public");

/* ------------------------------- colour helpers ------------------------------- */
function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return "#" + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
}
type Pal = ReturnType<typeof palette>;
function palette(h: number) {
  return {
    bg1: hsl(h, 78, 96), bg2: hsl(h + 16, 70, 86), pale: hsl(h, 70, 90), light: hsl(h, 75, 72),
    main: hsl(h, 62, 50), dark: hsl(h, 58, 30), warm: hsl(h + 165, 78, 58), warm2: hsl(h + 200, 70, 70),
    ink: "#1f2937", white: "#ffffff", wood: "#e0b878", woodDark: "#b9894a",
  };
}
function rng(seed: string) {
  let s = 2166136261;
  for (const ch of seed) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)), ((s >>> 0) % 10000) / 10000);
}

/* ---------------------------------- icons ---------------------------------- */
// Each icon is drawn around (400, 285) inside roughly x 170..630, y 120..480.
const ICONS: Record<IconName, (c: Pal) => string> = {
  headphones: (c) => `
    <path d="M262 340 C262 140 538 140 538 340" fill="none" stroke="${c.dark}" stroke-width="32" stroke-linecap="round"/>
    <path d="M280 330 C280 175 520 175 520 330" fill="none" stroke="${c.light}" stroke-width="7" opacity=".55" stroke-linecap="round"/>
    <rect x="212" y="300" width="92" height="160" rx="38" fill="${c.main}"/><rect x="232" y="326" width="44" height="108" rx="22" fill="${c.dark}"/>
    <rect x="224" y="316" width="14" height="80" rx="7" fill="${c.light}" opacity=".7"/>
    <rect x="496" y="300" width="92" height="160" rx="38" fill="${c.main}"/><rect x="524" y="326" width="44" height="108" rx="22" fill="${c.dark}"/>
    <rect x="508" y="316" width="14" height="80" rx="7" fill="${c.light}" opacity=".7"/>`,
  speaker: (c) => `
    <rect x="280" y="120" width="240" height="350" rx="42" fill="${c.main}"/>
    <rect x="296" y="136" width="208" height="318" rx="32" fill="${c.dark}"/>
    <circle cx="400" cy="210" r="38" fill="${c.main}"/><circle cx="400" cy="210" r="22" fill="${c.light}"/><circle cx="400" cy="210" r="9" fill="${c.dark}"/>
    <circle cx="400" cy="352" r="82" fill="${c.main}"/><circle cx="400" cy="352" r="62" fill="${c.dark}"/><circle cx="400" cy="352" r="38" fill="${c.light}" opacity=".85"/><circle cx="400" cy="352" r="16" fill="${c.main}"/>
    <rect x="352" y="146" width="96" height="8" rx="4" fill="${c.light}" opacity=".5"/>`,
  laptop: (c) => `
    <rect x="236" y="136" width="328" height="226" rx="18" fill="${c.dark}"/>
    <rect x="254" y="154" width="292" height="190" rx="8" fill="url(#screen)"/>
    <rect x="276" y="178" width="120" height="14" rx="7" fill="${c.white}" opacity=".85"/>
    <rect x="276" y="204" width="200" height="10" rx="5" fill="${c.white}" opacity=".55"/>
    <rect x="276" y="228" width="84" height="74" rx="10" fill="${c.warm}"/><rect x="372" y="228" width="84" height="74" rx="10" fill="${c.white}" opacity=".8"/><rect x="468" y="228" width="58" height="74" rx="10" fill="${c.dark}" opacity=".55"/>
    <path d="M184 376 H616 L640 424 Q642 442 622 442 H178 Q158 442 160 424 Z" fill="${c.main}"/>
    <rect x="346" y="388" width="108" height="12" rx="6" fill="${c.dark}" opacity=".4"/>`,
  mouse: (c) => `
    <path d="M400 130 C505 130 525 240 525 330 C525 435 470 480 400 480 C330 480 275 435 275 330 C275 240 295 130 400 130 Z" fill="${c.main}"/>
    <path d="M400 130 C300 130 275 240 275 330 C275 400 305 450 360 470 C335 410 345 250 400 130 Z" fill="${c.light}" opacity=".35"/>
    <path d="M400 130 V312" stroke="${c.dark}" stroke-width="7" opacity=".6"/><path d="M280 312 H520" stroke="${c.dark}" stroke-width="7" opacity=".6"/>
    <rect x="382" y="176" width="36" height="72" rx="18" fill="${c.dark}"/><rect x="391" y="190" width="18" height="26" rx="9" fill="${c.warm}"/>`,
  phone: (c) => `
    <rect x="290" y="112" width="220" height="378" rx="40" fill="${c.dark}"/>
    <rect x="304" y="142" width="192" height="316" rx="14" fill="url(#screen)"/>
    <rect x="352" y="124" width="96" height="10" rx="5" fill="${c.main}" opacity=".7"/>
    <circle cx="352" cy="214" r="34" fill="${c.white}" opacity=".85"/><circle cx="448" cy="214" r="34" fill="${c.warm}"/>
    <circle cx="352" cy="304" r="34" fill="${c.dark}" opacity=".6"/><circle cx="448" cy="304" r="34" fill="${c.white}" opacity=".85"/>
    <rect x="324" y="372" width="152" height="16" rx="8" fill="${c.white}" opacity=".8"/><rect x="324" y="400" width="110" height="12" rx="6" fill="${c.white}" opacity=".55"/>
    <rect x="368" y="470" width="64" height="7" rx="3.5" fill="${c.light}"/>`,
  books: (c) => {
    const book = (x: number, y: number, w: number, fill: string, accent: string) => `
      <rect x="${x}" y="${y}" width="${w}" height="64" rx="9" fill="${fill}"/>
      <rect x="${x + 26}" y="${y + 10}" width="${w - 38}" height="44" rx="5" fill="${c.white}"/>
      <path d="M${x + 36} ${y + 22} H${x + w - 24} M${x + 36} ${y + 34} H${x + w - 24} M${x + 36} ${y + 46} H${x + w - 24}" stroke="${c.pale}" stroke-width="3"/>
      <rect x="${x + 8}" y="${y}" width="9" height="64" fill="${accent}" opacity=".9"/>`;
    return `${book(218, 392, 364, c.dark, c.warm)}${book(250, 324, 316, c.main, c.white)}${book(228, 256, 340, c.warm, c.dark)}
      <path d="M420 256 v78 l16 -14 l16 14 v-78 z" fill="${c.dark}" opacity=".9"/>
      <rect x="320" y="150" width="150" height="100" rx="8" fill="${c.light}" transform="rotate(-8 395 200)"/><rect x="332" y="162" width="126" height="10" rx="5" fill="${c.white}" transform="rotate(-8 395 200)" opacity=".85"/>`;
  },
  openbook: (c) => `
    <path d="M190 190 V460 C270 436 340 440 400 478 C460 440 530 436 610 460 V190 Z" fill="${c.dark}"/>
    <path d="M208 170 C280 146 345 152 400 190 V452 C345 420 280 416 208 440 Z" fill="${c.white}"/>
    <path d="M592 170 C520 146 455 152 400 190 V452 C455 420 520 416 592 440 Z" fill="${c.pale}"/>
    <path d="M240 214 C280 202 322 206 366 226 M240 250 C280 238 322 242 366 262 M240 286 C280 274 322 278 366 298 M240 322 C280 310 322 314 366 334" fill="none" stroke="${c.light}" stroke-width="7" stroke-linecap="round"/>
    <path d="M434 226 C478 206 520 202 560 214 M434 262 C478 242 520 238 560 250 M434 298 C478 278 520 274 560 286" fill="none" stroke="${c.light}" stroke-width="7" stroke-linecap="round"/>
    <path d="M520 140 v120 l22 -20 l22 20 v-120 z" fill="${c.warm}"/>`,
  notebook: (c) => `
    <rect x="262" y="120" width="290" height="366" rx="22" fill="${c.dark}" transform="rotate(5 400 300)"/>
    <rect x="248" y="110" width="290" height="366" rx="22" fill="${c.main}"/>
    <rect x="248" y="110" width="52" height="366" rx="22" fill="${c.dark}" opacity=".35"/>
    ${[150, 200, 250, 300, 350, 400, 446].map((y) => `<circle cx="248" cy="${y - 10}" r="13" fill="${c.white}"/><rect x="236" y="${y - 14}" width="30" height="9" rx="4.5" fill="${c.ink}" opacity=".55"/>`).join("")}
    <rect x="332" y="190" width="170" height="118" rx="14" fill="${c.white}"/>
    <rect x="352" y="214" width="120" height="14" rx="7" fill="${c.main}"/><rect x="352" y="242" width="92" height="10" rx="5" fill="${c.light}"/><rect x="352" y="264" width="108" height="10" rx="5" fill="${c.light}"/>
    <circle cx="470" cy="400" r="26" fill="${c.warm}"/>`,
  pen: (c) => `
    <g transform="rotate(-38 400 300)">
      <rect x="205" y="262" width="330" height="56" rx="28" fill="${c.main}"/><rect x="205" y="262" width="104" height="56" rx="28" fill="${c.dark}"/>
      <rect x="300" y="262" width="14" height="56" fill="${c.warm}"/><rect x="330" y="274" width="170" height="10" rx="5" fill="${c.light}" opacity=".7"/>
      <path d="M535 262 L612 290 L535 318 Z" fill="${c.pale}"/><path d="M590 283 L612 290 L590 297 Z" fill="${c.ink}"/>
      <rect x="236" y="276" width="14" height="86" rx="7" fill="${c.warm}" transform="rotate(0)"/>
    </g>
    <g transform="rotate(22 400 330)">
      <rect x="250" y="338" width="290" height="46" rx="6" fill="${c.warm}"/><rect x="250" y="338" width="290" height="14" fill="${c.white}" opacity=".35"/>
      <rect x="226" y="338" width="30" height="46" rx="6" fill="${c.main}"/><rect x="256" y="338" width="10" height="46" fill="${c.ink}" opacity=".4"/>
      <path d="M540 338 L606 361 L540 384 Z" fill="${c.wood}"/><path d="M588 355 L606 361 L588 367 Z" fill="${c.ink}"/>
    </g>`,
  palette: (c) => `
    <path d="M400 130 C240 130 170 260 205 370 C235 462 335 452 356 408 C372 374 408 384 418 420 C440 480 540 480 592 410 C666 310 616 130 400 130 Z" fill="${c.white}"/>
    <path d="M400 130 C240 130 170 260 205 370 C235 462 335 452 356 408 C372 374 408 384 418 420 C440 480 540 480 592 410 C666 310 616 130 400 130 Z" fill="none" stroke="${c.dark}" stroke-width="10" stroke-linejoin="round"/>
    <circle cx="300" cy="400" r="30" fill="${c.bg2}" stroke="${c.dark}" stroke-width="8"/>
    <circle cx="290" cy="230" r="40" fill="${c.warm}"/><circle cx="385" cy="196" r="40" fill="${c.main}"/><circle cx="484" cy="226" r="40" fill="${c.light}"/><circle cx="534" cy="318" r="40" fill="${c.dark}"/><circle cx="240" cy="322" r="30" fill="${c.warm2}"/>
    <g transform="rotate(35 450 380)"><rect x="440" y="300" width="22" height="170" rx="8" fill="${c.wood}"/><rect x="436" y="280" width="30" height="40" rx="6" fill="${c.dark}"/><path d="M440 280 C440 236 462 236 462 280 Z" fill="${c.warm}"/></g>`,
  kettle: (c) => `
    <path d="M288 250 H512 C556 330 550 420 504 456 H296 C250 420 244 330 288 250 Z" fill="${c.main}"/>
    <path d="M300 262 C268 332 276 410 308 440 C296 400 300 320 330 262 Z" fill="${c.light}" opacity=".45"/>
    <rect x="298" y="208" width="204" height="46" rx="18" fill="${c.dark}"/><circle cx="400" cy="196" r="20" fill="${c.light}"/>
    <path d="M512 306 L592 250 L612 276 L536 344 Z" fill="${c.main}"/><path d="M592 250 L612 276 L598 288 L578 262 Z" fill="${c.dark}"/>
    <path d="M292 292 C178 288 178 420 298 416" fill="none" stroke="${c.dark}" stroke-width="26" stroke-linecap="round"/>
    <rect x="268" y="456" width="264" height="30" rx="12" fill="${c.dark}"/>
    <rect x="320" y="330" width="120" height="14" rx="7" fill="${c.white}" opacity=".55"/><circle cx="470" cy="337" r="8" fill="${c.warm}"/>`,
  bed: (c) => `
    <rect x="176" y="170" width="448" height="220" rx="24" fill="${c.dark}"/>
    <rect x="196" y="190" width="408" height="150" rx="14" fill="${c.main}" opacity=".55"/>
    <rect x="160" y="326" width="480" height="110" rx="20" fill="${c.white}"/>
    <rect x="236" y="276" width="170" height="70" rx="34" fill="${c.pale}"/><rect x="236" y="276" width="170" height="26" rx="13" fill="${c.white}" opacity=".7"/>
    <rect x="418" y="286" width="150" height="60" rx="30" fill="${c.light}"/>
    <rect x="160" y="366" width="480" height="92" rx="22" fill="${c.main}"/>
    <rect x="160" y="366" width="480" height="26" rx="13" fill="${c.light}"/>
    ${[260, 340, 420, 500, 580].map((x) => `<rect x="${x}" y="392" width="22" height="60" rx="11" fill="${c.dark}" opacity=".18"/>`).join("")}
    <rect x="186" y="446" width="30" height="42" rx="8" fill="${c.dark}"/><rect x="584" y="446" width="30" height="42" rx="8" fill="${c.dark}"/>`,
  box: (c) => `
    <polygon points="230,258 330,206 590,206 490,258" fill="${c.light}"/>
    <polygon points="490,258 590,206 590,410 490,462" fill="${c.dark}"/>
    <rect x="230" y="258" width="260" height="204" fill="${c.main}"/>
    <polygon points="230,258 330,206 360,206 260,258" fill="${c.white}" opacity=".25"/>
    <rect x="236" y="262" width="248" height="22" fill="${c.dark}" opacity=".3"/>
    <rect x="290" y="326" width="140" height="78" rx="10" fill="${c.white}"/><rect x="312" y="344" width="96" height="12" rx="6" fill="${c.light}"/><rect x="312" y="368" width="64" height="10" rx="5" fill="${c.pale}"/>
    <rect x="334" y="296" width="52" height="14" rx="7" fill="${c.dark}"/>
    <polygon points="360,258 420,258 520,206 460,206" fill="${c.warm}" opacity=".85"/>`,
  bat: (c) => `
    <g transform="rotate(-38 400 300)">
      <rect x="352" y="112" width="96" height="262" rx="44" fill="${c.wood}"/><rect x="396" y="132" width="9" height="212" rx="4" fill="${c.woodDark}" opacity=".7"/>
      <rect x="361" y="150" width="14" height="190" rx="7" fill="${c.white}" opacity=".35"/>
      <rect x="383" y="366" width="34" height="112" rx="12" fill="${c.dark}"/>
      ${[384, 400, 416, 432, 448].map((y) => `<rect x="383" y="${y}" width="34" height="6" fill="${c.light}" opacity=".6"/>`).join("")}
      <rect x="378" y="352" width="44" height="18" rx="9" fill="${c.warm}"/>
    </g>
    <circle cx="534" cy="410" r="62" fill="${c.warm}"/><circle cx="534" cy="410" r="62" fill="none" stroke="${c.dark}" stroke-width="5" opacity=".35"/>
    <path d="M492 370 C520 392 520 430 494 454 M576 366 C548 392 548 432 576 458" fill="none" stroke="${c.white}" stroke-width="6" stroke-dasharray="4 9" stroke-linecap="round"/>`,
  football: (c) => {
    const pent = (cx: number, cy: number, r: number, rot: number) =>
      [0, 1, 2, 3, 4].map((i) => `${(cx + r * Math.cos(((rot + 72 * i) * Math.PI) / 180)).toFixed(1)},${(cy + r * Math.sin(((rot + 72 * i) * Math.PI) / 180)).toFixed(1)}`).join(" ");
    const outer = [0, 1, 2, 3, 4].map((i) => {
      const a = ((-90 + 72 * i + 36) * Math.PI) / 180;
      return `<polygon points="${pent(400 + 158 * Math.cos(a), 292 + 158 * Math.sin(a), 56, -90 + 72 * i + 36 + 180)}" fill="${c.ink}"/>`;
    }).join("");
    const spokes = [0, 1, 2, 3, 4].map((i) => {
      const a = ((-90 + 72 * i) * Math.PI) / 180;
      return `<path d="M${(400 + 62 * Math.cos(a)).toFixed(1)} ${(292 + 62 * Math.sin(a)).toFixed(1)} L${(400 + 118 * Math.cos(a)).toFixed(1)} ${(292 + 118 * Math.sin(a)).toFixed(1)}" stroke="${c.ink}" stroke-width="7" stroke-linecap="round"/>`;
    }).join("");
    return `<clipPath id="ball"><circle cx="400" cy="292" r="168"/></clipPath>
      <circle cx="400" cy="292" r="168" fill="url(#ballShade)"/>
      <g clip-path="url(#ball)">${outer}<polygon points="${pent(400, 292, 64, -90)}" fill="${c.ink}"/>${spokes}</g>
      <circle cx="400" cy="292" r="168" fill="none" stroke="${c.dark}" stroke-width="8"/>
      <ellipse cx="340" cy="190" rx="52" ry="26" fill="${c.white}" opacity=".5" transform="rotate(-30 340 190)"/>`;
  },
  dumbbell: (c) => `
    <rect x="236" y="268" width="328" height="32" rx="16" fill="${c.ink}" opacity=".85"/>
    <rect x="276" y="268" width="248" height="10" rx="5" fill="${c.white}" opacity=".3"/>
    <rect x="256" y="210" width="46" height="148" rx="16" fill="${c.main}"/><rect x="214" y="234" width="44" height="100" rx="14" fill="${c.dark}"/><rect x="190" y="256" width="26" height="56" rx="10" fill="${c.ink}" opacity=".85"/>
    <rect x="498" y="210" width="46" height="148" rx="16" fill="${c.main}"/><rect x="542" y="234" width="44" height="100" rx="14" fill="${c.dark}"/><rect x="584" y="256" width="26" height="56" rx="10" fill="${c.ink}" opacity=".85"/>
    <rect x="266" y="222" width="10" height="100" rx="5" fill="${c.light}" opacity=".6"/><rect x="508" y="222" width="10" height="100" rx="5" fill="${c.light}" opacity=".6"/>
    <circle cx="400" cy="420" r="38" fill="${c.warm}"/><rect x="368" y="404" width="64" height="32" rx="8" fill="${c.white}" opacity=".35"/>`,
  backpack: (c) => `
    <path d="M358 218 C358 150 442 150 442 218" fill="none" stroke="${c.dark}" stroke-width="20" stroke-linecap="round"/>
    <rect x="240" y="298" width="26" height="140" rx="13" fill="${c.dark}"/><rect x="534" y="298" width="26" height="140" rx="13" fill="${c.dark}"/>
    <rect x="262" y="196" width="276" height="290" rx="80" fill="${c.main}"/>
    <path d="M280 300 C350 270 450 270 520 300" fill="none" stroke="${c.light}" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 12"/>
    <rect x="304" y="352" width="192" height="118" rx="34" fill="${c.dark}"/>
    <path d="M318 378 H482" stroke="${c.light}" stroke-width="7" stroke-linecap="round"/>
    <rect x="388" y="386" width="24" height="30" rx="7" fill="${c.warm}"/>
    <rect x="290" y="226" width="38" height="14" rx="7" fill="${c.white}" opacity=".5"/>`,
  shirt: (c) => `
    <path d="M308 138 L206 186 L148 294 L236 338 L272 292 V462 H528 V292 L564 338 L652 294 L594 186 L492 138 C470 218 330 218 308 138 Z" fill="${c.main}"/>
    <path d="M308 138 C330 218 470 218 492 138" fill="none" stroke="${c.dark}" stroke-width="16" stroke-linecap="round"/>
    <path d="M148 294 L236 338" stroke="${c.dark}" stroke-width="14" stroke-linecap="round"/><path d="M652 294 L564 338" stroke="${c.dark}" stroke-width="14" stroke-linecap="round"/>
    <path d="M272 292 V462" stroke="${c.light}" stroke-width="6" opacity=".4"/>
    <circle cx="400" cy="340" r="52" fill="${c.white}" opacity=".9"/><path d="M376 340 L394 358 L428 320" fill="none" stroke="${c.main}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`,
  shoe: (c) => `
    <path d="M182 410 V304 C182 270 206 254 240 262 L300 276 C338 282 362 252 384 222 L424 244 C446 302 524 330 606 362 C640 376 652 398 646 412 Z" fill="${c.main}"/>
    <path d="M182 304 C182 270 206 254 240 262 L300 276 L300 410 H182 Z" fill="${c.dark}" opacity=".35"/>
    <path d="M462 318 C520 340 580 354 628 372 C644 380 650 394 646 412 H520 Z" fill="${c.light}"/>
    <path d="M330 292 L380 262 M356 312 L406 282 M382 332 L432 302" stroke="${c.white}" stroke-width="12" stroke-linecap="round"/>
    <path d="M384 222 L424 244 L402 276 L366 258 Z" fill="${c.dark}"/>
    <path d="M214 340 Q290 372 360 330 Q300 396 214 392 Z" fill="${c.warm}"/>
    <rect x="164" y="404" width="496" height="52" rx="26" fill="${c.white}"/><rect x="164" y="436" width="496" height="20" rx="10" fill="${c.pale}"/>
    ${[230, 290, 350, 410, 470, 530, 590].map((x) => `<rect x="${x}" y="446" width="26" height="10" rx="5" fill="${c.dark}" opacity=".35"/>`).join("")}`,
  tote: (c) => `
    <path d="M318 230 C318 110 482 110 482 230" fill="none" stroke="${c.dark}" stroke-width="22" stroke-linecap="round"/>
    <path d="M246 226 H554 L584 476 H216 Z" fill="${c.main}"/>
    <path d="M246 226 H554 L558 266 H242 Z" fill="${c.dark}"/>
    <path d="M254 290 L232 460 H300 L316 290 Z" fill="${c.light}" opacity=".3"/>
    <rect x="318" y="326" width="164" height="108" rx="14" fill="${c.white}"/><circle cx="400" cy="372" r="22" fill="${c.warm}"/><rect x="348" y="406" width="104" height="10" rx="5" fill="${c.light}"/>`,
};

/* ---------------------------------- scenes ---------------------------------- */
const DEFS = (c: Pal) => `
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg1}"/><stop offset="1" stop-color="${c.bg2}"/></linearGradient>
  <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.light}"/><stop offset="1" stop-color="${c.main}"/></linearGradient>
  <radialGradient id="ballShade" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${c.pale}"/></radialGradient>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="${c.dark}" flood-opacity=".28"/></filter>`;

function productScene(icon: IconName, hue: number, seed: string, variant: "a" | "b"): string {
  const r = rng(seed + variant);
  const c = palette(variant === "a" ? hue : hue + 38);
  const dots = Array.from({ length: 7 }, () => `<circle cx="${Math.round(r() * 800)}" cy="${Math.round(r() * 600)}" r="${Math.round(10 + r() * 38)}" fill="${r() > 0.5 ? c.light : c.warm2}" opacity="${(0.12 + r() * 0.2).toFixed(2)}"/>`).join("");
  const deco =
    variant === "a"
      ? `<circle cx="${620 + Math.round(r() * 80)}" cy="${90 + Math.round(r() * 40)}" r="210" fill="${c.white}" opacity=".45"/><circle cx="${90 + Math.round(r() * 60)}" cy="520" r="150" fill="${c.light}" opacity=".18"/>${dots}`
      : `<rect x="150" y="70" width="500" height="460" rx="64" fill="${c.white}" opacity=".55"/><path d="M0 470 Q200 410 400 450 T800 440 V600 H0 Z" fill="${c.light}" opacity=".35"/>${dots}`;
  const zoom = "translate(400 290) scale(1.14) translate(-400 -290)";
  const tilt = variant === "b" ? ` rotate(${r() > 0.5 ? 5 : -5} 400 300) scale(.94)` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><defs>${DEFS(c)}</defs>
    <rect width="800" height="600" fill="url(#bg)"/>${deco}
    <ellipse cx="400" cy="${variant === "a" ? 500 : 496}" rx="${variant === "a" ? 220 : 190}" ry="26" fill="${c.dark}" opacity=".16"/>
    <g filter="url(#sh)" transform="${(zoom + tilt).trim()}">${ICONS[icon](c)}</g></svg>`;
}

function shopScene(index0: number): string {
  const theme = shopTheme(index0);
  const r = rng(`shop-${index0}`);
  const hue = theme.hue + (Math.floor(index0 / SHOP_THEMES.length) * 23 - 30) + Math.round(r() * 8);
  const c = palette(hue);
  const stripes = 10;
  const awning = Array.from({ length: stripes }, (_, i) => {
    const fill = i % 2 ? c.white : c.main;
    return `<rect x="${100 + i * 60}" y="168" width="60" height="62" fill="${fill}"/><circle cx="${130 + i * 60}" cy="230" r="30" fill="${fill}"/>`;
  }).join("");
  const sunStyle = r() > 0.5;
  const plantHue = 120 + Math.round(r() * 40);
  const signDots = Array.from({ length: 3 }, (_, i) => `<circle cx="${352 + i * 48}" cy="146" r="8" fill="${i === 1 ? c.warm : c.main}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><defs>${DEFS(c)}
      <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${c.pale}"/></linearGradient></defs>
    <rect width="800" height="600" fill="url(#bg)"/>
    ${sunStyle ? `<circle cx="${140 + Math.round(r() * 520)}" cy="86" r="46" fill="${c.warm}" opacity=".5"/>` : `<ellipse cx="640" cy="80" rx="90" ry="26" fill="#fff" opacity=".75"/><ellipse cx="170" cy="110" rx="70" ry="20" fill="#fff" opacity=".6"/>`}
    <rect x="0" y="498" width="800" height="102" fill="${c.dark}" opacity=".16"/><rect x="0" y="498" width="800" height="8" fill="${c.dark}" opacity=".15"/>
    <rect x="110" y="150" width="580" height="350" rx="6" fill="${c.white}"/><rect x="110" y="150" width="580" height="350" rx="6" fill="${c.pale}" opacity=".5"/>
    <rect x="86" y="114" width="628" height="44" rx="8" fill="${c.dark}"/>
    <rect x="300" y="122" width="200" height="48" rx="10" fill="${c.white}" stroke="${c.main}" stroke-width="4"/>${signDots}
    <g filter="url(#sh)">${awning}</g>
    <rect x="100" y="228" width="600" height="6" fill="${c.dark}" opacity=".12"/>
    <rect x="146" y="276" width="342" height="190" rx="12" fill="${c.dark}"/>
    <rect x="156" y="286" width="322" height="170" rx="8" fill="url(#glass)"/>
    <g transform="translate(317 384) scale(.4) translate(-400 -285)">${ICONS[theme.icon](c)}</g>
    <rect x="156" y="436" width="322" height="20" fill="${c.dark}" opacity=".35"/>
    <path d="M176 300 L236 300 L206 330 Z" fill="#fff" opacity=".65"/>
    <rect x="522" y="276" width="124" height="224" rx="8" fill="${c.dark}"/><rect x="536" y="292" width="96" height="120" rx="6" fill="url(#glass)"/>
    <circle cx="628" cy="420" r="7" fill="${c.warm}"/><rect x="552" y="440" width="64" height="26" rx="6" fill="${c.warm}"/><rect x="562" y="448" width="44" height="6" rx="3" fill="#fff"/>
    <ellipse cx="86" cy="486" rx="30" ry="9" fill="${c.dark}" opacity=".3"/><rect x="62" y="454" width="48" height="36" rx="6" fill="${c.warm}"/>
    <ellipse cx="86" cy="420" rx="22" ry="40" fill="${hsl(plantHue, 55, 42)}"/><ellipse cx="62" cy="434" rx="14" ry="30" fill="${hsl(plantHue, 55, 52)}" transform="rotate(-20 62 434)"/>
    <ellipse cx="716" cy="486" rx="30" ry="9" fill="${c.dark}" opacity=".3"/><rect x="692" y="454" width="48" height="36" rx="6" fill="${c.main}"/>
    <ellipse cx="716" cy="420" rx="22" ry="40" fill="${hsl(plantHue + 15, 55, 40)}"/><ellipse cx="740" cy="434" rx="14" ry="30" fill="${hsl(plantHue + 15, 55, 50)}" transform="rotate(20 740 434)"/>
  </svg>`;
}

function genericShop(): string {
  return shopScene(5).replace(/<g transform="translate\(317 384\)[\s\S]*?<\/g>/, "");
}

async function save(dir: string, file: string, svg: string, w = 800, h = 600) {
  await mkdir(path.join(ROOT, dir), { recursive: true });
  await sharp(Buffer.from(svg)).resize(w, h).webp({ quality: 84, effort: 5 }).toFile(path.join(ROOT, dir, file));
}

async function main() {
  const t0 = Date.now();
  const kinds = productKinds();
  const jobs: Promise<void>[] = [];
  for (const k of kinds) {
    jobs.push(save("products", `${k.slug}.webp`, productScene(k.icon, k.hue, k.slug, "a")));
    jobs.push(save("products", `${k.slug}-b.webp`, productScene(k.icon, k.hue, k.slug, "b")));
  }
  for (let i = 0; i < 50; i++) jobs.push(save("vendors", `shop-${i + 1}.webp`, shopScene(i)));
  jobs.push(save("vendors", "default.webp", genericShop()));
  jobs.push(save("products", "placeholder.webp", productScene("box", 210, "placeholder", "a")));
  const catIcons: Record<string, [IconName, number]> = {
    electronics: ["headphones", 215], books: ["books", 28], fashion: ["backpack", 330], stationery: ["notebook", 265], "hostel-essentials": ["kettle", 175], sports: ["football", 140],
  };
  for (const top of TREE) {
    const slug = slugify(top.name);
    const [icon, hue] = catIcons[slug];
    jobs.push(save("categories", `${slug}.webp`, productScene(icon, hue, `cat-${slug}`, "a"), 600, 450));
  }
  await Promise.all(jobs);
  await writeFile(path.join(ROOT, "products", ".generated"), `generated ${new Date().toISOString()} (${kinds.length} product types)\n`);
  console.log(`✔ ${jobs.length} images in ${((Date.now() - t0) / 1000).toFixed(1)}s (${kinds.length} product types x 2 views, 50 shops, 6 categories)`);
}
main();
