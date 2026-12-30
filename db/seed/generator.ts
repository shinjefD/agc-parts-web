import { BASE_CATALOG, type CatalogBand } from "./base-catalog.ts";

export const DEMO_TARGET_SKUS = 4200;
export const DEMO_TARGET_CUSTOMERS = 500;
export const DEMO_PAYMENTS = ["Cash", "GCash", "Maya", "Bank transfer"] as const;
export const DEMO_MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export type PaymentMethod = (typeof DEMO_PAYMENTS)[number];
export type CustomerType = "walk-in" | "mechanic" | "reseller";
export type MovementKind =
  | "stock_in"
  | "adjustment"
  | "sale"
  | "edit_return"
  | "edit_sale"
  | "void_return";

export interface SeedProduct {
  sku: string;
  name: string;
  category: string;
  brand: string;
  models: string;
  cost: number;
  price: number;
  reorder: number;
  active: boolean;
  expectedOnHand: number;
}

export interface SeedCustomer {
  id: string;
  name: string;
  mobile: string;
  address: string;
  type: CustomerType;
  createdAt: Date;
}

export interface SeedSaleItem {
  receiptNo: string;
  lineNo: number;
  sku: string;
  name: string;
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  taxCode: "VAT" | "Exempt";
  taxAmount: number;
  unitCost: number;
}

export interface SeedSale {
  receiptNo: string;
  createdAt: Date;
  docDate: Date;
  username: string;
  customerId: string;
  docType: "Sales Receipt" | "Invoice";
  docNumber: string;
  dueDate: Date | null;
  terms: string;
  taxMode: "Non-VAT" | "VAT";
  discountType: "amount";
  discountValue: number;
  discount: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  balanceDue: number;
  paymentStatus: "Paid" | "Unpaid" | "Voided";
  paymentMethod: PaymentMethod | null;
  status: "Completed" | "Voided";
  voidedAt: Date | null;
  voidedBy: string | null;
  voidReason: string | null;
  items: SeedSaleItem[];
}

export interface SeedStockIn {
  id: string;
  createdAt: Date;
  sku: string;
  qty: number;
  unitCost: number;
  supplier: string;
  username: string;
}

export interface SeedStockAdjustment {
  id: string;
  createdAt: Date;
  sku: string;
  qtyChange: number;
  reason: string;
  username: string;
}

export interface SeedMovement {
  createdAt: Date;
  sku: string;
  qtyChange: number;
  kind: MovementKind;
  refId: string;
  username: string;
}

export interface SeedReceiptHistory {
  receiptNo: string;
  action: "edit" | "void";
  editedAt: Date;
  editedBy: string;
  reason: string;
  before: Record<string, unknown>;
}

export interface DemoDataset {
  products: SeedProduct[];
  customers: SeedCustomer[];
  sales: SeedSale[];
  saleItems: SeedSaleItem[];
  stockIns: SeedStockIn[];
  stockAdjustments: SeedStockAdjustment[];
  movements: SeedMovement[];
  receiptHistory: SeedReceiptHistory[];
  summary: {
    products: number;
    customers: number;
    sales: number;
    voidedSales: number;
    saleItems: number;
    stockIns: number;
    stockAdjustments: number;
    movements: number;
    invoices: number;
    overdueInvoices: number;
    vatDocuments: number;
    vatLines: number;
  };
}

type ProductPlan = {
  ending: number;
  sold: number;
  replenish: number;
  adjustment: number;
  active: boolean;
};

interface CatalogProduct extends SeedProduct {
  band: CatalogBand;
  ending: number;
  sold: number;
  replenish: number;
  adjustment: number;
}

interface Ticket {
  sku: string;
  name: string;
  unitPrice: number;
  qty: number;
}

interface ReceiptLine {
  sku: string;
  name: string;
  unitPrice: number;
  qty: number;
}

interface DemoReceipt {
  date: Date;
  lines: ReceiptLine[];
  subtotal: number;
  discount: number;
  total: number;
  userName: "owner" | "encoder";
  payment: PaymentMethod;
  status: "Completed" | "Voided";
  customerId: string;
  voidedAt?: Date;
  voidedBy?: string;
  voidReason?: string;
}

type WeightedCustomerPicker = (rng: () => number) => string;

const DAY_MS = 24 * 60 * 60 * 1000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundMoney(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return NaN;
  const sign = num < 0 ? -1 : 1;
  return Math.round((num + sign * 1e-9) * 100) / 100;
}

function manilaDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute, 0));
}

function addUtcDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function withManilaTime(dayDate: Date, hour: number, minute: number): Date {
  const shifted = new Date(dayDate.getTime() + DEMO_MANILA_OFFSET_MS);
  return manilaDate(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    hour,
    minute,
  );
}

function shuffle<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
}

function planForBand(band: CatalogBand, index: number): ProductPlan {
  const adjustment =
    band !== "off" && index % 17 === 0
      ? -1
      : band === "ok" && index % 29 === 0
        ? 1
        : 0;
  if (band === "off") {
    return { ending: 4, sold: 0, replenish: 0, adjustment: 0, active: false };
  }
  if (band === "out") {
    return {
      ending: 0,
      sold: 16 + (index % 5),
      replenish: 0,
      adjustment,
      active: true,
    };
  }
  if (band === "low") {
    return {
      ending: 2,
      sold: 12 + (index % 4),
      replenish: 8,
      adjustment,
      active: true,
    };
  }
  return {
    ending: 12 + (index % 6),
    sold: 6 + (index % 5),
    replenish: index % 4 === 0 ? 10 : 0,
    adjustment,
    active: true,
  };
}

type PartDef = [name: string, minCost: number, maxCost: number];
interface CatalogSpec {
  prefix: string;
  category: string;
  parts: PartDef[];
}

function buildCatalog_(): CatalogProduct[] {
  const target = DEMO_TARGET_SKUS;
  const seen = new Set<string>();
  const rng = mulberry32(20261224);

  const out: CatalogProduct[] = BASE_CATALOG.map((row, index) => {
    if (seen.has(row[0])) throw new Error(`Duplicate SKU ${row[0]}`);
    seen.add(row[0]);
    const plan = planForBand(row[8], index);
    if (row[5] <= 0 || row[6] < row[5]) {
      throw new Error(`Price problem on ${row[0]}`);
    }
    return {
      sku: row[0],
      name: row[1],
      category: row[2],
      brand: row[3],
      models: row[4],
      cost: row[5],
      price: row[6],
      reorder: row[7],
      band: row[8],
      ...plan,
      expectedOnHand: plan.ending,
    };
  });

  const specs: CatalogSpec[] = [
    {
      prefix: "BRK",
      category: "Brakes",
      parts: [
        ["Brake shoe set", 120, 260],
        ["Front disc pad", 150, 380],
        ["Rear disc pad", 140, 350],
        ["Brake disc rotor", 420, 980],
        ["Brake lever", 85, 210],
        ["Brake caliper kit", 390, 820],
        ["Master cylinder kit", 220, 520],
        ["Braided brake hose", 210, 460],
        ["Caliper pin kit", 75, 180],
        ["Brake return spring", 35, 95],
      ],
    },
    {
      prefix: "CAB",
      category: "Cables",
      parts: [
        ["Throttle cable", 55, 150],
        ["Clutch cable", 60, 165],
        ["Front brake cable", 55, 145],
        ["Rear brake cable", 60, 155],
        ["Speedometer cable", 55, 135],
        ["Choke cable", 50, 125],
        ["Seat lock cable", 45, 115],
        ["Cable adjuster bolt", 25, 65],
      ],
    },
    {
      prefix: "ELC",
      category: "Electrical",
      parts: [
        ["Spark plug", 45, 135],
        ["Iridium spark plug", 160, 340],
        ["CDI unit", 280, 720],
        ["Regulator rectifier", 340, 820],
        ["Stator coil assembly", 580, 1380],
        ["Ignition coil", 180, 430],
        ["Starter relay", 110, 280],
        ["Flasher relay", 50, 120],
        ["LED headlight bulb", 120, 390],
        ["Signal light assembly", 95, 260],
        ["Tail light assembly", 140, 360],
        ["Horn 12V", 75, 220],
        ["Wire harness clip set", 45, 110],
        ["Battery 12V 5Ah", 520, 980],
      ],
    },
    {
      prefix: "ENG",
      category: "Engine",
      parts: [
        ["Piston kit STD", 480, 980],
        ["Piston kit +0.50", 495, 1020],
        ["Piston ring set", 210, 480],
        ["Top overhaul gasket set", 140, 340],
        ["Full engine gasket set", 240, 560],
        ["Cylinder head gasket", 75, 190],
        ["Cam chain", 180, 420],
        ["Cam chain tensioner", 160, 380],
        ["Valve seal set", 65, 165],
        ["Intake valve", 120, 290],
        ["Exhaust valve", 130, 310],
        ["Clutch lining set", 190, 450],
        ["Clutch spring set", 95, 240],
        ["Oil seal kit", 110, 280],
        ["Rocker arm set", 260, 590],
        ["Carburetor repair kit", 120, 290],
      ],
    },
    {
      prefix: "FLT",
      category: "Filters",
      parts: [
        ["Air filter element", 70, 195],
        ["Air filter foam", 45, 125],
        ["Oil filter cartridge", 55, 160],
        ["CVT air filter", 55, 145],
        ["Inline fuel filter", 30, 85],
        ["Fuel pump strainer", 85, 210],
        ["Oil strainer screen", 35, 95],
      ],
    },
    {
      prefix: "OIL",
      category: "Oils",
      parts: [
        ["Engine oil 4T 10W-40 1L", 140, 290],
        ["Engine oil 4T 20W-50 1L", 135, 275],
        ["Fully synthetic oil 1L", 290, 540],
        ["Scooter oil 10W-30 800ml", 135, 260],
        ["Gear oil 120ml", 38, 85],
        ["Fork oil 150ml", 65, 145],
        ["Brake fluid DOT 3 150ml", 42, 95],
        ["Brake fluid DOT 4 250ml", 68, 150],
        ["Coolant premix 500ml", 85, 185],
        ["Chain lube spray", 75, 175],
      ],
    },
    {
      prefix: "DRV",
      category: "Drive",
      parts: [
        ["Front sprocket 14T", 110, 240],
        ["Front sprocket 15T", 115, 250],
        ["Rear sprocket 38T", 240, 490],
        ["Rear sprocket 42T", 260, 530],
        ["Drive chain 428H", 260, 580],
        ["Drive chain 428 O-ring", 480, 960],
        ["CVT drive belt", 220, 520],
        ["Variator pulley kit", 390, 880],
        ["Clutch bell housing", 420, 920],
        ["Roller weight set 10g", 80, 190],
        ["Roller weight set 12g", 80, 190],
        ["Torque drive spring", 120, 280],
        ["Chain master link", 35, 85],
      ],
    },
    {
      prefix: "SUS",
      category: "Suspension",
      parts: [
        ["Front fork oil seal", 70, 175],
        ["Front fork dust seal", 55, 140],
        ["Rear shock absorber", 580, 1480],
        ["Fork rubber boot pair", 65, 155],
        ["Steering cone race set", 150, 360],
        ["Swingarm bushing set", 55, 145],
        ["Center stand spring", 35, 95],
        ["Side stand spring", 30, 85],
        ["Handlebar riser bush", 35, 90],
      ],
    },
    {
      prefix: "BDY",
      category: "Body",
      parts: [
        ["Side mirror pair", 100, 260],
        ["Handle grip pair", 55, 155],
        ["Brake & clutch lever set", 125, 310],
        ["Seat cover ribbed", 140, 340],
        ["Front fender", 210, 520],
        ["Rear fender", 190, 460],
        ["Footrest rubber pair", 55, 145],
        ["Chain guard cover", 130, 320],
        ["Muffler heat shield", 145, 340],
        ["Fairing clip kit", 40, 110],
      ],
    },
    {
      prefix: "BRG",
      category: "Bearings",
      parts: [
        ["Wheel bearing 6201", 55, 130],
        ["Wheel bearing 6202", 60, 145],
        ["Wheel bearing 6301", 65, 155],
        ["Sprocket carrier bearing 6004", 110, 240],
        ["Crankshaft bearing 6305", 160, 360],
        ["Clutch bearing 6001", 55, 130],
        ["Headset ball bearing set", 95, 220],
        ["CVT torque bearing", 115, 260],
      ],
    },
  ];

  const brands = [
    "Razor",
    "StreetMax",
    "GripWell",
    "Voltline",
    "MotoPro",
    "Chainworks",
    "ClearFlow",
    "RideCo",
    "KuroParts",
    "VeloTech",
    "HarborPro",
    "ApexMoto",
    "BayanParts",
    "TagaKanto",
  ];
  const modelGroups = [
    "Honda TMX 125 Alpha, Honda XRM 125",
    "Honda TMX Supremo, Kawasaki Barako II 175",
    "Honda Wave 110, Honda Wave 125",
    "Honda RS 125 Fi, Honda XRM 125 Motard",
    "Honda Click 125i, Honda Click 160",
    "Honda ADV 160, Honda PCX 160",
    "Honda Beat Fi, Honda Airblade 160",
    "Yamaha Mio i 125, Yamaha Mio Gear",
    "Yamaha Mio Fazzio, Yamaha Mio Soul i 125",
    "Yamaha NMAX 155, Yamaha Aerox 155",
    "Yamaha Sniper 150, Yamaha Sniper 155",
    "Yamaha YTX 125, Yamaha Sight 115",
    "Suzuki Raider R150 Fi, Suzuki Raider J Crossover",
    "Suzuki Smash 115, Suzuki GD110",
    "Suzuki Burgman Street 125, Suzuki Skydrive Sport",
    "Kawasaki Barako II 175, Kawasaki Barako III",
    "Kawasaki CT100, Kawasaki CT125, Kawasaki CT150 Boxer",
    "Kawasaki Rouser NS125, Kawasaki KLX 150",
    "Rusi Macho 150, MotorStar Star-X 125",
    "SYM Bonus 110, Rusi Mojo 200",
    "Universal",
  ];
  const variants = [
    "Standard",
    "Heavy Duty",
    "OEM Spec",
    "Pro Series",
    "Reinforced",
    "Sealed",
    "Alloy",
    "Black",
    "Silver",
  ];

  const prefixSeq: Record<string, number> = {};
  for (const spec of specs) prefixSeq[spec.prefix] = 100;

  let idx = 0;
  while (out.length < target) {
    const spec = specs[idx % specs.length];
    const partDef = spec.parts[Math.floor(rng() * spec.parts.length)];
    const brand = brands[Math.floor(rng() * brands.length)];
    const models = modelGroups[Math.floor(rng() * modelGroups.length)];
    const variant = variants[Math.floor(rng() * variants.length)];
    const num = ++prefixSeq[spec.prefix];
    const sku = `${spec.prefix}-${String(num).padStart(4, "0")}`;
    if (seen.has(sku)) {
      idx++;
      continue;
    }
    seen.add(sku);

    let cost = partDef[1] + Math.floor(rng() * (partDef[2] - partDef[1]));
    cost = Math.round(cost / 5) * 5;
    if (cost < 20) cost = 20;
    const markup = 1.45 + rng() * 0.35;
    let price = Math.round((cost * markup) / 5) * 5;
    if (price <= cost) price = cost + 15;
    if (rng() < 0.12) price = Math.round((price + 0.5) * 100) / 100;

    const reorder = 2 + Math.floor(rng() * 5);
    const roll = rng();
    const band: CatalogBand =
      roll < 0.02
        ? "off"
        : roll < 0.05
          ? "out"
          : roll < 0.12
            ? "low"
            : "ok";

    const active = band !== "off";
    let adjustment = active && rng() < 0.03 ? (rng() < 0.6 ? -1 : 1) : 0;
    const ending =
      band === "off"
        ? 4
        : band === "out"
          ? 0
          : band === "low"
            ? 1 + Math.floor(rng() * Math.max(1, reorder - 1))
            : reorder + 5 + Math.floor(rng() * 14);
    let sold = 0;
    if (active) {
      const sellRoll = rng();
      if (sellRoll < 0.38) sold = 0;
      else if (sellRoll < 0.78) sold = 1;
      else if (sellRoll < 0.94) sold = 2;
      else sold = 3;
      if (band === "out" && sold === 0) sold = 1;
    }
    let replenish = 0;
    if (active && rng() < 0.12) {
      const maxReplenish = Math.max(0, ending + sold - adjustment - 1);
      if (maxReplenish >= 2) {
        replenish = Math.min(maxReplenish, 2 + Math.floor(rng() * 5));
      }
    }
    if (ending + sold - replenish - adjustment < 0) {
      adjustment = 0;
    }

    out.push({
      sku,
      name: `${partDef[0]} (${variant})`,
      category: spec.category,
      brand,
      models,
      cost,
      price,
      reorder,
      band,
      ending,
      sold,
      replenish,
      adjustment,
      active,
      expectedOnHand: ending,
    });
    idx++;
  }
  return out;
}

function buildDemoCustomers_(
  startDay: Date,
  endDay: Date,
  rng: () => number,
): SeedCustomer[] {
  const target = DEMO_TARGET_CUSTOMERS;
  const firstNames = [
    "Juan", "Jose", "Maria", "Carlo", "Mark", "Ben", "Rico", "Lito", "Jun",
    "Ramon", "Arnel", "Noel", "Dante", "Grace", "Joy", "Ana", "Pedro", "Rey",
    "Tony", "Marco", "Paolo", "Allan", "Ruel", "Erwin", "Miko",
  ];
  const lastNames = [
    "Sample", "Demo", "Teston", "Fictional", "Placeholder", "Mockup",
    "Example", "Prototype",
  ];
  const shopSuffixes = [
    "Moto Shop", "Vulcanizing", "Auto & Moto", "Garage", "Bike Fix", "Parts Hub",
  ];
  const barangays = [
    "Brgy. Demo North", "Brgy. Demo South", "Brgy. Sample East",
    "Brgy. Sample West", "Brgy. Test Central",
  ];
  const cities = ["Demo City", "Sample Town", "Testville", "Example City"];

  const rows: SeedCustomer[] = [
    {
      id: "WALK-IN",
      name: "Walk-in Customer",
      mobile: "N/A",
      address: "Counter Sale",
      type: "walk-in",
      createdAt: withManilaTime(startDay, 8, 0),
    },
  ];
  const spanDays = Math.max(
    1,
    Math.floor((endDay.getTime() - startDay.getTime()) / DAY_MS),
  );

  for (let i = 1; i <= target; i++) {
    const roll = rng();
    const type: CustomerType =
      roll < 0.55 ? "walk-in" : roll < 0.85 ? "mechanic" : "reseller";
    const first = firstNames[Math.floor(rng() * firstNames.length)];
    const last = lastNames[Math.floor(rng() * lastNames.length)];
    const name =
      type === "walk-in"
        ? `${first} ${last} #${i} (DEMO)`
        : `${first} ${shopSuffixes[Math.floor(rng() * shopSuffixes.length)]} #${i} (DEMO)`;
    const mobile = `0900-000-${String(i).padStart(4, "0")}`;
    const streetNum = 100 + (i % 899);
    const brgy = barangays[i % barangays.length];
    const city = cities[i % cities.length];
    const address = `${streetNum} Sample St., ${brgy}, ${city}`;
    const addedDay = addUtcDays(startDay, Math.floor(rng() * spanDays));
    rows.push({
      id: `CUST-${String(i).padStart(4, "0")}`,
      name,
      mobile,
      address,
      type,
      createdAt: withManilaTime(
        addedDay,
        8 + Math.floor(rng() * 9),
        Math.floor(rng() * 60),
      ),
    });
  }
  return rows;
}

function buildCustomerPicker_(customers: SeedCustomer[]): WeightedCustomerPicker {
  const nonWalkIn = customers.filter((c) => c.id !== "WALK-IN");
  const weighted: string[] = [];
  for (const c of nonWalkIn) {
    const copies = c.type === "reseller" ? 4 : c.type === "mechanic" ? 3 : 1;
    for (let i = 0; i < copies; i++) weighted.push(c.id);
  }
  return (rng) => {
    if (!weighted.length || rng() < 0.35) return "WALK-IN";
    return weighted[Math.floor(rng() * weighted.length)];
  };
}

function addTickets(list: Ticket[], product: CatalogProduct, qty: number): void {
  for (let i = 0; i < qty; i++) {
    list.push({
      sku: product.sku,
      name: product.name,
      unitPrice: product.price,
      qty: 1,
    });
  }
}

function weightedSaleDay(days: Date[], rng: () => number): Date {
  const weights = days.map((day) => {
    const localDay = new Date(day.getTime() + DEMO_MANILA_OFFSET_MS);
    const month = localDay.getUTCMonth() + 1;
    const dayOfMonth = localDay.getUTCDate();
    let weight =
      month === 10 ? 1.55 : month === 11 ? 2.15 : month === 12 ? 2.8 : 0.68;
    if ((dayOfMonth >= 14 && dayOfMonth <= 16) || dayOfMonth >= 28) {
      weight *= 1.18;
    }
    if (month === 12 && dayOfMonth >= 15) weight *= 1.2;
    return weight;
  });
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let target = rng() * totalWeight;
  for (let i = 0; i < days.length; i++) {
    target -= weights[i];
    if (target < 0) return days[i];
  }
  return days[days.length - 1];
}

function packReceipts_(
  tickets: Ticket[],
  days: Date[],
  rng: () => number,
  customerPicker: WeightedCustomerPicker,
): DemoReceipt[] {
  if (!tickets.length) return [];
  if (!days.length) throw new Error("No days left for sales.");
  const shuffled = tickets.slice();
  shuffle(shuffled, rng);
  const receipts: DemoReceipt[] = [];
  let index = 0;
  while (index < shuffled.length) {
    const size = 1 + Math.floor(rng() * 3);
    const slice = shuffled.slice(index, Math.min(index + size, shuffled.length));
    index += slice.length;

    const merged = new Map<string, ReceiptLine>();
    const order: string[] = [];
    for (const ticket of slice) {
      const existing = merged.get(ticket.sku);
      if (!existing) {
        merged.set(ticket.sku, {
          sku: ticket.sku,
          name: ticket.name,
          unitPrice: ticket.unitPrice,
          qty: 0,
        });
        order.push(ticket.sku);
      }
      merged.get(ticket.sku)!.qty += ticket.qty;
    }
    const lines = order.map((sku) => merged.get(sku)!);
    const subtotal = round2(
      lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0),
    );
    let discount = 0;
    if (rng() < 0.18) {
      const choice = [10, 20, 50][Math.floor(rng() * 3)];
      if (choice < subtotal) discount = choice;
    }
    const day = weightedSaleDay(days, rng);
    receipts.push({
      date: withManilaTime(
        day,
        9 + Math.floor(rng() * 9),
        Math.floor(rng() * 60),
      ),
      lines,
      subtotal,
      discount,
      total: round2(subtotal - discount),
      userName: rng() < 0.22 ? "owner" : "encoder",
      payment: DEMO_PAYMENTS[Math.floor(rng() * DEMO_PAYMENTS.length)],
      status: "Completed",
      customerId: customerPicker(rng),
    });
  }
  return receipts;
}

function voidedReceipts_(
  products: CatalogProduct[],
  day: Date,
  customerPicker: WeightedCustomerPicker,
  rng: () => number,
): DemoReceipt[] {
  return products
    .filter((product) => product.band === "ok")
    .slice(0, 6)
    .map((product, index) => {
      const date = withManilaTime(day, 15, 10 + index);
      return {
        date,
        lines: [
          {
            sku: product.sku,
            name: product.name,
            unitPrice: product.price,
            qty: 1,
          },
        ],
        subtotal: product.price,
        discount: 0,
        total: product.price,
        userName: "encoder" as const,
        payment: "Cash" as const,
        status: "Voided" as const,
        voidedAt: new Date(date.getTime() + 20 * 60 * 1000),
        voidedBy: "owner",
        voidReason: "Wrong item encoded",
        customerId: customerPicker(rng),
      };
    });
}

function supplierFor(category: string, delivery: number): string {
  const suppliers = ["North Depot", "Harbor Moto Supply", "Barrio Parts Co."];
  let hash = delivery;
  for (let i = 0; i < category.length; i++) hash += category.charCodeAt(i);
  return suppliers[hash % suppliers.length];
}

function saleBeforeVoid(sale: SeedSale): Record<string, unknown> {
  const paymentStatus =
    sale.docType === "Invoice" ? (sale.total > 0 ? "Unpaid" : "Paid") : "Paid";
  return {
    sale: {
      receiptNo: sale.receiptNo,
      createdAt: sale.createdAt.toISOString(),
      docDate: sale.docDate.toISOString(),
      username: sale.username,
      customerId: sale.customerId,
      docType: sale.docType,
      docNumber: sale.docNumber,
      dueDate: sale.dueDate ? sale.dueDate.toISOString() : null,
      terms: sale.terms,
      taxMode: sale.taxMode,
      discountType: sale.discountType,
      discountValue: sale.discountValue,
      discount: sale.discount,
      subtotal: sale.subtotal,
      taxAmount: sale.taxAmount,
      total: sale.total,
      balanceDue: sale.balanceDue,
      paymentStatus,
      paymentMethod: sale.paymentMethod,
      status: "Completed",
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    },
    items: sale.items.map((item) => ({
      receiptNo: item.receiptNo,
      lineNo: item.lineNo,
      sku: item.sku,
      name: item.name,
      description: item.description,
      qty: item.qty,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      taxCode: item.taxCode,
      taxAmount: item.taxAmount,
      unitCost: item.unitCost,
    })),
  };
}

export function buildDemoDataset(now: Date): DemoDataset {
  const products = buildCatalog_();
  const shifted = new Date(now.getTime() + DEMO_MANILA_OFFSET_MS);
  const endDay = addUtcDays(
    manilaDate(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth() + 1,
      shifted.getUTCDate(),
      9,
      0,
    ),
    -1,
  );
  const startDay = addUtcDays(endDay, -181);
  const days: Date[] = [];
  for (let i = 0; i <= 181; i++) days.push(addUtcDays(startDay, i));

  const rng = mulberry32(20260924);
  const customers = buildDemoCustomers_(startDay, endDay, rng);
  const customerPicker = buildCustomerPicker_(customers);
  const customerTypeById = new Map(customers.map((c) => [c.id, c.type]));
  const replenishIndex = 96;
  const earlyTickets: Ticket[] = [];
  const lateTickets: Ticket[] = [];
  const flexibleTickets: Ticket[] = [];
  const stockInPlans: Array<{
    sku: string;
    qty: number;
    unitCost: number;
    when: Date;
    hour: number;
    minute: number;
    supplier: string;
  }> = [];
  const adjustmentPlans: Array<{
    sku: string;
    qtyChange: number;
    when: Date;
    hour: number;
    minute: number;
    reason: string;
  }> = [];

  for (const product of products) {
    const opening =
      product.ending + product.sold - product.replenish - product.adjustment;
    if (opening < 0 || product.replenish > product.ending + product.sold) {
      throw new Error(`Stock plan is inconsistent for ${product.sku}`);
    }
    const soldBefore = Math.min(product.sold, opening + product.adjustment);
    if (product.replenish > 0) {
      addTickets(earlyTickets, product, soldBefore);
      addTickets(lateTickets, product, product.sold - soldBefore);
    } else {
      addTickets(flexibleTickets, product, product.sold);
    }
    if (opening > 0) {
      stockInPlans.push({
        sku: product.sku,
        qty: opening,
        unitCost: product.cost,
        when: days[0],
        hour: 8,
        minute: 0,
        supplier: supplierFor(product.category, 0),
      });
    }
    if (product.replenish > 0) {
      stockInPlans.push({
        sku: product.sku,
        qty: product.replenish,
        unitCost: product.cost,
        when: days[replenishIndex],
        hour: 7,
        minute: 30,
        supplier: supplierFor(product.category, 1),
      });
    }
    if (product.adjustment) {
      adjustmentPlans.push({
        sku: product.sku,
        qtyChange: product.adjustment,
        when: days[0],
        hour: 8,
        minute: 30,
        reason:
          product.adjustment < 0
            ? "Damaged packaging"
            : "Cycle count correction",
      });
    }
  }

  const receipts = packReceipts_(
    earlyTickets,
    days.slice(0, replenishIndex),
    rng,
    customerPicker,
  )
    .concat(
      packReceipts_(
        lateTickets,
        days.slice(replenishIndex),
        rng,
        customerPicker,
      ),
    )
    .concat(packReceipts_(flexibleTickets, days, rng, customerPicker))
    .concat(voidedReceipts_(products, days[60], customerPicker, rng));
  receipts.sort((a, b) => a.date.getTime() - b.date.getTime());

  const costBySku = new Map(products.map((product) => [product.sku, product.cost]));
  const sales: SeedSale[] = [];
  const saleItems: SeedSaleItem[] = [];
  const receiptHistory: SeedReceiptHistory[] = [];
  let invoiceCount = 0;
  let voidOrdinal = 0;

  receipts.forEach((receipt, index) => {
    const receiptNo = `AGC-${1001 + index}`;
    const isVoided = receipt.status === "Voided";
    let isInvoice: boolean;
    if (isVoided) {
      isInvoice = voidOrdinal % 3 === 1;
      voidOrdinal++;
    } else {
      isInvoice = index % 37 === 12;
    }
    const isVat = index % 8 === 3;
    const customerType = customerTypeById.get(receipt.customerId) ?? "walk-in";

    let terms = "";
    let dueDate: Date | null = null;
    if (isInvoice) {
      const invoiceSeq = invoiceCount++;
      if (invoiceSeq % 11 === 10) {
        terms = "Custom";
        dueDate = new Date(receipt.date.getTime() + 14 * DAY_MS);
      } else if (customerType === "reseller") {
        terms = "Net 30";
        dueDate = new Date(receipt.date.getTime() + 30 * DAY_MS);
      } else if (customerType === "mechanic") {
        terms = "Net 15";
        dueDate = new Date(receipt.date.getTime() + 15 * DAY_MS);
      } else {
        terms = "Due on receipt";
        dueDate = new Date(receipt.date.getTime());
      }
    }

    const items: SeedSaleItem[] = receipt.lines.map((line, lineIndex) => {
      const lineNo = lineIndex + 1;
      const lineTotal = round2(line.qty * line.unitPrice);
      const taxCode: "VAT" | "Exempt" =
        isVat && lineNo % 4 !== 0 ? "VAT" : "Exempt";
      const taxAmount =
        isVat && taxCode === "VAT" ? roundMoney(lineTotal * 0.12) : 0;
      return {
        receiptNo,
        lineNo,
        sku: line.sku,
        name: line.name,
        description: line.name,
        qty: line.qty,
        unitPrice: line.unitPrice,
        lineTotal,
        taxCode,
        taxAmount,
        unitCost: costBySku.get(line.sku) ?? 0,
      };
    });
    const taxAmount = roundMoney(
      items.reduce((sum, item) => sum + item.taxAmount, 0),
    );
    const total = roundMoney(receipt.subtotal - receipt.discount + taxAmount);
    const basePaymentStatus =
      isInvoice && total > 0 ? "Unpaid" : "Paid";

    const sale: SeedSale = {
      receiptNo,
      createdAt: receipt.date,
      docDate: receipt.date,
      username: receipt.userName,
      customerId: receipt.customerId,
      docType: isInvoice ? "Invoice" : "Sales Receipt",
      docNumber: receiptNo,
      dueDate,
      terms,
      taxMode: isVat ? "VAT" : "Non-VAT",
      discountType: "amount",
      discountValue: receipt.discount,
      discount: receipt.discount,
      subtotal: receipt.subtotal,
      taxAmount,
      total,
      balanceDue: isInvoice ? total : 0,
      paymentStatus: isVoided ? "Voided" : basePaymentStatus,
      paymentMethod: isInvoice ? null : receipt.payment,
      status: isVoided ? "Voided" : "Completed",
      voidedAt: isVoided ? receipt.voidedAt ?? null : null,
      voidedBy: isVoided ? receipt.voidedBy ?? null : null,
      voidReason: isVoided ? receipt.voidReason ?? null : null,
      items,
    };
    sales.push(sale);
    saleItems.push(...items);
    if (isVoided) {
      receiptHistory.push({
        receiptNo,
        action: "void",
        editedAt: receipt.voidedAt!,
        editedBy: receipt.voidedBy!,
        reason: `VOID: ${receipt.voidReason!}`,
        before: saleBeforeVoid(sale),
      });
    }
  });

  stockInPlans.sort((a, b) => {
    return (
      a.when.getTime() - b.when.getTime() ||
      a.sku.localeCompare(b.sku, "en")
    );
  });
  const stockIns: SeedStockIn[] = stockInPlans.map((row, index) => ({
    id: `IN-${1001 + index}`,
    createdAt: withManilaTime(row.when, row.hour, row.minute),
    sku: row.sku,
    qty: row.qty,
    unitCost: row.unitCost,
    supplier: row.supplier,
    username: "owner",
  }));
  const stockAdjustments: SeedStockAdjustment[] = adjustmentPlans.map(
    (row, index) => ({
      id: `ADJ-${1001 + index}`,
      createdAt: withManilaTime(row.when, row.hour, row.minute),
      sku: row.sku,
      qtyChange: row.qtyChange,
      reason: row.reason,
      username: "owner",
    }),
  );

  const movements: SeedMovement[] = [];
  for (const row of stockIns) {
    movements.push({
      createdAt: row.createdAt,
      sku: row.sku,
      qtyChange: row.qty,
      kind: "stock_in",
      refId: row.id,
      username: row.username,
    });
  }
  for (const row of stockAdjustments) {
    movements.push({
      createdAt: row.createdAt,
      sku: row.sku,
      qtyChange: row.qtyChange,
      kind: "adjustment",
      refId: row.id,
      username: row.username,
    });
  }
  for (const sale of sales) {
    for (const item of sale.items) {
      movements.push({
        createdAt: sale.docDate,
        sku: item.sku,
        qtyChange: -item.qty,
        kind: "sale",
        refId: sale.receiptNo,
        username: sale.username,
      });
    }
    if (sale.status === "Voided") {
      if (!sale.voidedAt || !sale.voidedBy) {
        throw new Error(`Voided sale ${sale.receiptNo} is missing void metadata`);
      }
      for (const item of sale.items) {
        movements.push({
          createdAt: sale.voidedAt,
          sku: item.sku,
          qtyChange: item.qty,
          kind: "void_return",
          refId: sale.receiptNo,
          username: sale.voidedBy,
        });
      }
    }
  }
  movements.sort((a, b) => {
    return (
      a.createdAt.getTime() - b.createdAt.getTime() ||
      b.qtyChange - a.qtyChange ||
      a.sku.localeCompare(b.sku, "en") ||
      a.kind.localeCompare(b.kind, "en")
    );
  });

  const running = new Map(products.map((product) => [product.sku, 0]));
  for (const movement of movements) {
    const next = (running.get(movement.sku) ?? 0) + movement.qtyChange;
    if (next < 0) {
      throw new Error(
        `Stock went negative for ${movement.sku} at ${movement.createdAt.toISOString()} (${movement.kind})`,
      );
    }
    running.set(movement.sku, next);
  }
  for (const product of products) {
    if (running.get(product.sku) !== product.expectedOnHand) {
      throw new Error(
        `Ending stock mismatch for ${product.sku}: got ${running.get(product.sku)}, expected ${product.expectedOnHand}`,
      );
    }
  }

  const invoices = sales.filter(
    (sale) => sale.docType === "Invoice" && sale.status === "Completed",
  );
  const todayManila = new Date(now.getTime() + DEMO_MANILA_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
  const overdueInvoices = invoices.filter((sale) => {
    if (sale.paymentStatus !== "Unpaid" || !sale.dueDate) return false;
    const dueKey = new Date(sale.dueDate.getTime() + DEMO_MANILA_OFFSET_MS)
      .toISOString()
      .slice(0, 10);
    return dueKey < todayManila;
  }).length;

  return {
    products,
    customers,
    sales,
    saleItems,
    stockIns,
    stockAdjustments,
    movements,
    receiptHistory,
    summary: {
      products: products.length,
      customers: customers.length,
      sales: sales.length,
      voidedSales: sales.filter((sale) => sale.status === "Voided").length,
      saleItems: saleItems.length,
      stockIns: stockIns.length,
      stockAdjustments: stockAdjustments.length,
      movements: movements.length,
      invoices: invoices.length,
      overdueInvoices,
      vatDocuments: sales.filter((sale) => sale.taxMode === "VAT").length,
      vatLines: saleItems.filter((item) => item.taxCode === "VAT").length,
    },
  };
}
