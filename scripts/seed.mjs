// Infinity Link seed — Tanzania launch data (spec §2, §7, §9, §14)
// Matches prisma/schema.prisma exactly. Money is Decimal major units ("118000.00").
// Run: npm run db:seed   (idempotent — safe to run repeatedly)
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
const hash = (pw) => bcrypt.hashSync(pw, 10);
const d = (n) => Number(n).toFixed(2);

async function main() {
  console.log("Seeding Infinity Link ...");

  // ---------- global: currency, countries, regions, cities ----------
  await db.currency.upsert({ where: { code: "TZS" }, create: { code: "TZS", symbol: "TZS" }, update: {} });
  for (const c of [
    { code: "TZ", name: "Tanzania", dialCode: "+255" },
    { code: "KE", name: "Kenya", dialCode: "+254" },
    { code: "UG", name: "Uganda", dialCode: "+256" },
    { code: "RW", name: "Rwanda", dialCode: "+250" },
  ]) {
    await db.country.upsert({ where: { code: c.code }, create: c, update: {} });
  }
  const regionData = [
    { name: "Dar es Salaam", cities: ["Ilala", "Kinondoni", "Temeke", "Kigamboni", "Ubungo"] },
    { name: "Mwanza", cities: ["Nyamagana", "Ilemela"] },
    { name: "Arusha", cities: ["Arusha City", "Meru"] },
    { name: "Dodoma", cities: ["Dodoma City"] },
    { name: "Mbeya", cities: ["Mbeya City"] },
    { name: "Pwani", cities: ["Kibaha", "Bagamoyo", "Mkuranga"] },
  ];
  const regions = {};
  for (const r of regionData) {
    const existing = await db.region.findFirst({ where: { countryCode: "TZ", name: r.name } });
    const reg = existing ?? (await db.region.create({ data: { countryCode: "TZ", name: r.name } }));
    regions[r.name] = reg;
    for (const city of r.cities) {
      const has = await db.city.findFirst({ where: { regionId: reg.id, name: city } });
      if (!has) await db.city.create({ data: { regionId: reg.id, name: city } });
    }
  }

  // ---------- roles (permissions live on Role.permissions string[]) ----------
  const roleDefs = {
    CUSTOMER: ["shop.order", "booking.request", "review.write"],
    VENDOR: ["product.manage", "order.fulfill", "withdrawal.request"],
    PROFESSIONAL: ["service.publish", "booking.manage", "quote.submit", "withdrawal.request"],
    SUPER_ADMIN: [
      "finance.view", "finance.approve_withdrawal", "finance.post_ledger", "vendor.approve",
      "professional.approve", "product.moderate", "user.manage", "commission.manage", "dispute.resolve",
    ],
    FINANCE_ADMIN: ["finance.view", "finance.approve_withdrawal", "finance.post_ledger"],
    SUPPORT_ADMIN: ["user.manage", "dispute.resolve"],
    MODERATOR: ["vendor.approve", "professional.approve", "product.moderate"],
  };
  for (const [name, permissions] of Object.entries(roleDefs)) {
    await db.role.upsert({ where: { name }, create: { name, permissions }, update: { permissions } });
  }
  const roleRows = {};
  for (const name of Object.keys(roleDefs)) {
    roleRows[name] = await db.role.findUnique({ where: { name } });
  }

  // ---------- financial accounts (double-entry chart of accounts) ----------
  const accountDefs = [
    ["PAYMENT_CLEARING", "Payment Clearing", "Holds funds received from gateways until settlement"],
    ["PLATFORM_COMMISSION", "Platform Commission Revenue", "Commission earned (10% products / 15% services)"],
    ["VENDOR_PAYABLE", "Vendor Payable", "Net amounts owed to vendors"],
    ["PROFESSIONAL_PAYABLE", "Professional Payable", "Net amounts owed to professionals"],
    ["REFUND_CLEARING", "Refund Clearing", "Funds earmarked for customer refunds"],
    ["PAYMENT_FEES", "Payment Processing Fees", "Gateway fees and platform-funded discounts"],
  ];
  for (const [code, name, description] of accountDefs) {
    await db.financialAccount.upsert({ where: { code }, create: { code, name, description }, update: {} });
  }

  // ---------- platform settings ----------
  const settings = [
    ["commission_product_rate", "0.1000"],
    ["commission_service_rate", "0.1500"],
    ["min_withdrawal_minor", 50000],
    ["platform_name", "Infinity Link"],
    ["platform_contact_phone", "+255 700 000 000"],
  ];
  for (const [key, value] of settings) {
    await db.platformSetting.upsert({ where: { key }, create: { key, value }, update: {} });
  }

  // ---------- delivery zones ----------
  for (const z of [
    { name: "Dar es Salaam", region: "Dar es Salaam", fee: "5000.00" },
    { name: "Arusha", region: "Arusha", fee: "8000.00" },
    { name: "Mwanza", region: "Mwanza", fee: "8000.00" },
    { name: "Dodoma", region: "Dodoma", fee: "9000.00" },
    { name: "Pwani", region: "Pwani", fee: "8000.00" },
    { name: "Other regions", region: "Other", fee: "15000.00" },
  ]) {
    const has = await db.deliveryZone.findFirst({ where: { name: z.name } });
    if (!has) await db.deliveryZone.create({ data: z });
  }

  // ---------- coupons ----------
  await db.coupon.upsert({ where: { code: "SAVE10" }, create: { code: "SAVE10", type: "PERCENT", value: "10.00", active: true }, update: {} });
  await db.coupon.upsert({ where: { code: "WELCOME5000" }, create: { code: "WELCOME5000", type: "FIXED", value: "5000.00", active: true }, update: {} });

  // ---------- users ----------
  const mkUser = async (email, name, phone, password, roleNames) => {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) return existing;
    return db.user.create({
      data: {
        email,
        name,
        phone,
        passwordHash: hash(password),
        emailVerified: true,
        roles: { create: roleNames.map((rn) => ({ roleId: roleRows[rn].id })) },
      },
    });
  };

  const admin = await mkUser("admin@infinitylink.co.tz", "Infinity Link Super Admin", "+255700000001", "Admin#2026", ["CUSTOMER", "SUPER_ADMIN"]);
  await mkUser("finance@infinitylink.co.tz", "Asha Finance", "+255700000002", "Finance#2026", ["FINANCE_ADMIN"]);
  await mkUser("support@infinitylink.co.tz", "Godfrey Support", "+255700000003", "Support#2026", ["SUPPORT_ADMIN"]);
  await mkUser("moderator@infinitylink.co.tz", "Halima Moderator", "+255700000004", "Moderator#2026", ["MODERATOR"]);
  const customer = await mkUser("juma@example.com", "Juma Hassan", "+255712345678", "Customer#2026", ["CUSTOMER"]);
  const customer2 = await mkUser("fatma@example.com", "Fatma Alwy", "+255754111222", "Customer#2026", ["CUSTOMER"]);

  // ---------- commission rules (spec §14 — global defaults) ----------
  const globalProduct = await db.commissionRule.findFirst({ where: { scope: "GLOBAL", refId: "PRODUCT", active: true } });
  if (!globalProduct) {
    await db.commissionRule.create({ data: { scope: "GLOBAL", refId: "PRODUCT", rate: "0.1000", active: true } });
    await db.commissionRule.create({ data: { scope: "GLOBAL", refId: "SERVICE", rate: "0.1500", active: true } });
  }

  // ---------- vendors & shops ----------
  function placeholder(label, sub) {
    // deterministic inline SVG data URI (no external hotlinks)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B1F3A"/><stop offset="1" stop-color="#14B8A6"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="50%" y="48%" text-anchor="middle" font-family="Arial" font-size="44" font-weight="bold" fill="#ffffff">${label}</text>${sub ? `<text x="50%" y="58%" text-anchor="middle" font-family="Arial" font-size="20" fill="#e2e8f0">${sub}</text>` : ""}</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  }
  function avatar(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0B1F3A"/><text x="50%" y="55%" text-anchor="middle" font-family="Arial" font-size="72" font-weight="bold" fill="#14B8A6">${label}</text></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  }

  async function mkVendor(email, ownerName, phone, businessName, slug, category, city, desc, verified, featured) {
    const existing = await db.vendorProfile.findUnique({ where: { slug } });
    if (existing) return existing;
    const user = await mkUser(email, ownerName, phone, "Vendor#2026", ["CUSTOMER", "VENDOR"]);
    return db.vendorProfile.create({
      data: {
        userId: user.id,
        businessName,
        slug,
        category,
        description: desc,
        region: "Dar es Salaam",
        city,
        address: `${city}, Dar es Salaam, Tanzania`,
        logoUrl: avatar(businessName.slice(0, 2).toUpperCase()),
        coverUrl: placeholder(businessName, category),
        status: "APPROVED",
        verified,
        featured,
        shop: {
          create: {
            name: businessName,
            slug,
            description: desc,
            status: "ACTIVE",
            deliveryMethods: ["VENDOR_MANAGED"],
          },
        },
      },
    });
  }

  const v1 = await mkVendor(
    "dala@kigamboniglass.co.tz", "Dala Mwanri", "+255713111001",
    "Kigamboni Glass & Aluminium Ltd", "kigamboni-glass", "GLASS", "Kigamboni",
    "Specialists in clear, tempered and laminated glass cut to size. Aluminium frames and shower cubicles supplied and installed across Dar es Salaam.",
    true, true,
  );
  const v2 = await mkVendor(
    "juma@mwengealuminium.co.tz", "Juma Mtwembe", "+255713111002",
    "Mwenge Aluminium Mart", "mwenge-aluminium", "ALUMINIUM", "Mwenge",
    "Quality aluminium profiles, sliding windows and doors. Custom fabrication with fast turnaround in Mwenge, Dar es Salaam.",
    true, true,
  );
  const v3 = await mkVendor(
    "salma@alcobondtz.co.tz", "Salma Bakari", "+255713111003",
    "Alcobond Tanzania Ltd", "alcobond-tz", "ALCOBOND", "Mbagala",
    "Authorised Alcobond ACP distributor: flat and groove panels, trims and accessories for cladding projects nationwide.",
    true, true,
  );
  // pending vendor for the approvals queue demo
  if (!(await db.vendorProfile.findUnique({ where: { slug: "sinza-new-glass" } }))) {
    const pendingUser = await mkUser("neema@newglass.co.tz", "Neema Mganga", "+255713111004", "Vendor#2026", ["CUSTOMER"]);
    await db.vendorProfile.create({
      data: {
        userId: pendingUser.id,
        businessName: "Sinza New Glass Traders",
        slug: "sinza-new-glass",
        category: "GLASS",
        region: "Dar es Salaam",
        city: "Sinza",
        status: "PENDING_APPROVAL",
        shop: { create: { name: "Sinza New Glass Traders", slug: "sinza-new-glass", status: "ACTIVE", deliveryMethods: ["VENDOR_MANAGED"] } },
      },
    });
  }

  // ---------- product categories (spec §7) ----------
  const catDefs = [
    ["GLASS", "Glass", [
      ["clear-glass", "Clear Glass"], ["tempered-glass", "Tempered Glass"], ["laminated-glass", "Laminated Glass"],
      ["tinted-glass", "Tinted Glass"], ["reflective-glass", "Reflective Glass"], ["decorative-glass", "Decorative Glass"],
    ]],
    ["ALUMINIUM", "Aluminium", [
      ["aluminium-profiles", "Aluminium Profiles"], ["aluminium-windows", "Aluminium Windows"],
      ["aluminium-doors", "Aluminium Doors"], ["aluminium-accessories", "Aluminium Accessories"],
    ]],
    ["ALCOBOND", "Alcobond", [
      ["alcobond-flat", "Flat Panels"], ["alcobond-groove", "Groove Panels"],
      ["alcobond-acp", "Aluminium Composite Panels"], ["alcobond-accessories", "Accessories"],
    ]],
    ["SYSTEMS", "Systems", [
      ["frameless-glass", "Frameless Glass"], ["shower-cubicles", "Shower Cubicles"],
      ["glass-partitions", "Glass Partitions"], ["balustrades", "Balustrades"], ["glass-railings", "Glass Railings"],
    ]],
    ["OTHER", "Other", [
      ["construction-materials", "Construction Materials"], ["tools-equipment", "Tools and Equipment"],
      ["interior-products", "Interior Products"], ["general-building", "General Building Materials"],
    ]],
  ];
  const productCats = {};
  for (const [slug, name, subs] of catDefs) {
    const parent = await db.productCategory.upsert({ where: { slug }, create: { slug, name, icon: "category" }, update: {} });
    productCats[slug] = parent;
    for (const [sub, subName] of subs) {
      productCats[sub] = await db.productCategory.upsert({
        where: { slug: sub },
        create: { slug: sub, name: subName, parentId: parent.id },
        update: {},
      });
    }
  }

  // ---------- products ----------
  const mkProduct = async (vendor, catSlug, slug, title, price, opts = {}) => {
    return db.product.upsert({
      where: { slug },
      create: {
        vendorProfileId: vendor.id,
        categoryId: productCats[catSlug].id,
        title,
        slug,
        description: opts.desc ?? `${title} — quality product from ${vendor.businessName}. Delivery across Dar es Salaam and regions.`,
        sku: opts.sku ?? null,
        price: d(price),
        compareAtPrice: opts.compareAt ? d(opts.compareAt) : null,
        status: opts.status ?? "PUBLISHED",
        featured: opts.featured ?? false,
        specs: opts.specs ?? undefined,
        images: { create: { url: placeholder(title, vendor.businessName), alt: title, sortOrder: 0 } },
        inventory: { create: { quantity: opts.stock ?? 50, lowStockThreshold: 5 } },
      },
      update: {},
    });
  };

  const P = {};
  P.tg6 = await mkProduct(v1, "tempered-glass", "tempered-glass-6mm-2140x3300", "Tempered Glass 6mm — 2140×3300", 118000, { sku: "KG-TG6-2140", stock: 120, featured: true, compareAt: 135000, specs: { Thickness: "6mm", Size: "2140 × 3300 mm", Standard: "EN 12150", Edge: "Polished" } });
  P.tg8 = await mkProduct(v1, "tempered-glass", "tempered-glass-8mm-2140x3300", "Tempered Glass 8mm — 2140×3300", 168000, { sku: "KG-TG8-2140", stock: 80, specs: { Thickness: "8mm", Size: "2140 × 3300 mm" } });
  P.tg10 = await mkProduct(v1, "tempered-glass", "tempered-glass-10mm-frameless", "Tempered Glass 10mm — Frameless Systems", 245000, { sku: "KG-TG10-FR", stock: 45, featured: true, specs: { Thickness: "10mm", Use: "Frameless glass / balustrades" } });
  P.clear = await mkProduct(v1, "clear-glass", "clear-float-glass-4mm-cut-to-size", "Clear Float Glass 4mm — Cut to Size", 42000, { sku: "KG-CF4", stock: 200, specs: { Thickness: "4mm", "Cut service": "Included" } });
  P.lam = await mkProduct(v1, "laminated-glass", "laminated-safety-glass-638", "Laminated Safety Glass 6.38mm", 152000, { sku: "KG-LSG638", stock: 60, specs: { Structure: "3mm + 0.38 PVB + 3mm", Use: "Shopfronts, floors" } });
  P.shower = await mkProduct(v1, "shower-cubicles", "shower-cubicle-kit-frameless-900", "Shower Cubicle Kit — Frameless 900×900", 890000, { sku: "KG-SC900", stock: 25, featured: true, specs: { Size: "900 × 900 mm", Hardware: "Stainless steel", Tempered: "8mm" } });
  P.baluster = await mkProduct(v1, "balustrades", "balustrade-system-stainless-glass", "Balustrade System — Stainless + Glass 10mm", 1250000, { sku: "KG-BAL10", stock: 40 });

  P.profile = await mkProduct(v2, "aluminium-profiles", "aluminium-sliding-profile-6ft", "Aluminium Sliding Profile — 6ft", 38000, { sku: "MA-ASP6", stock: 300, featured: true, specs: { Length: "6 ft", Alloy: "6063-T5", Finish: "Mill / Anodized" } });
  P.window = await mkProduct(v2, "aluminium-windows", "aluminium-sliding-window-1200", "Aluminium Sliding Window 1200×1200 + Glass", 245000, { sku: "MA-ASW12", stock: 60, specs: { Size: "1200 × 1200 mm", Glass: "5mm clear included" } });
  P.door = await mkProduct(v2, "aluminium-doors", "aluminium-casement-door-900", "Aluminium Casement Door 900×2100", 320000, { sku: "MA-ACD9", stock: 35 });
  P.acc = await mkProduct(v2, "aluminium-accessories", "sliding-rollers-locks-set", "Sliding Rollers & Locks Set", 25000, { sku: "MA-SRL", stock: 500 });

  P.acpFlat = await mkProduct(v3, "alcobond-flat", "alcobond-acp-flat-panel-4mm", "Alcobond ACP Flat Panel 4mm — 1220×2440", 195000, { sku: "AT-ACP4F", stock: 150, featured: true, specs: { Thickness: "4mm", Coating: "PVDF", Colors: "White, Grey, Navy, Wood grain" } });
  P.acpGroove = await mkProduct(v3, "alcobond-groove", "alcobond-groove-panel-4mm", "Alcobond Groove Panel 4mm — V-Groove", 215000, { sku: "AT-ACP4G", stock: 90 });
  P.acpFire = await mkProduct(v3, "alcobond-acp", "fire-rated-acp-core-4mm", "Fire-Rated ACP Core 4mm", 285000, { sku: "AT-ACP4FR", stock: 70, specs: { Core: "Mineral FR", Cert: "B1" } });
  P.trim = await mkProduct(v3, "alcobond-accessories", "alcobond-trims-corners", "Alcobond Trims, Corner & Joint Accessories", 15000, { sku: "AT-TRIM", stock: 600 });

  // ---------- professional categories (spec §9) ----------
  const proCatDefs = [
    ["GLASS_AND_ALUMINIUM", ["glass-installation", "Glass Installation"], ["aluminium-fabrication", "Aluminium Fabrication"], ["aluminium-windows-pro", "Aluminium Windows"], ["aluminium-doors-pro", "Aluminium Doors"], ["frameless-glass-systems", "Frameless Glass Systems"], ["shower-cubicles-pro", "Shower Cubicles"], ["glass-partitions-pro", "Glass Partitions"], ["balustrade-installation", "Balustrade Installation"], ["glass-repair", "Glass Repair"], ["alcobond-installation", "Alcobond Installation"]],
    ["CONSTRUCTION", ["general-construction", "General Construction"], ["renovation", "Renovation"], ["interior-design", "Interior Design"], ["roofing", "Roofing"], ["ceiling-installation", "Ceiling Installation"], ["painting", "Painting"], ["tiling", "Tiling"], ["welding", "Welding"], ["metal-fabrication", "Metal Fabrication"], ["carpentry", "Carpentry"]],
    ["GENERAL_SERVICES", ["electrical", "Electrical"], ["plumbing", "Plumbing"], ["air-conditioning", "Air Conditioning"], ["maintenance", "Maintenance"], ["cleaning", "Cleaning"], ["landscaping", "Landscaping"], ["other-services", "Other Services"]],
  ];
  const proCats = {};
  for (const [group, ...cats] of proCatDefs) {
    for (const [slug, name] of cats) {
      proCats[slug] = await db.professionalCategory.upsert({ where: { slug }, create: { slug, name, group }, update: {} });
    }
  }

  // ---------- professionals ----------
  async function mkPro(email, ownerName, phone, displayName, slug, headline, bio, years, catSlugs, hourlyFrom, rating, verified, featured, color) {
    const existing = await db.professionalProfile.findUnique({ where: { slug } });
    if (existing) return existing;
    const user = await mkUser(email, ownerName, phone, "Pro#2026", ["CUSTOMER", "PROFESSIONAL"]);
    return db.professionalProfile.create({
      data: {
        userId: user.id,
        displayName,
        slug,
        headline,
        bio,
        experienceYears: years,
        region: "Dar es Salaam",
        city: "Dar es Salaam",
        serviceAreas: ["Dar es Salaam — all districts", "Pwani (Kibaha, Bagamoyo)"],
        hourlyRateFrom: hourlyFrom ? d(hourlyFrom) : null,
        rating: rating.toFixed(2),
        status: "APPROVED",
        verified,
        featured,
        avatarUrl: avatar(displayName.slice(0, 2).toUpperCase()),
      },
    });
  }

  const pro1 = await mkPro("amani@prolink.co.tz", "Amani Mwakasege", "+255755222001", "Amani Mwakasege", "amani-mwakasege",
    "Certified glass & aluminium installer — 12 yrs",
    "I specialize in frameless glass systems, shower cubicles, glass partitions and balustrades. Trained in India and Israel; all work guaranteed for 12 months. Serving Dar es Salaam, Pwani and Morogoro.",
    12, ["glass-installation", "frameless-glass-systems", "shower-cubicles-pro", "glass-partitions-pro", "balustrade-installation", "glass-repair"], 35000, 4.8, true, true);
  const pro2 = await mkPro("baraka@ubungofab.co.tz", "Baraka Ochieng", "+255755222002", "Baraka Ochieng Fabrication", "baraka-ochieng-fabrication",
    "Aluminium fabrication & Alcobond cladding expert",
    "Custom aluminium windows, doors and full Alcobond cladding for commercial buildings. Workshop in Ubungo with CNC cutting. Free site measurement within Dar es Salaam.",
    9, ["aluminium-fabrication", "aluminium-windows-pro", "aluminium-doors-pro", "alcobond-installation", "metal-fabrication", "welding"], 30000, 4.7, true, true);
  const pro3 = await mkPro("neema.k@zanzibarbuild.co.tz", "Neema Kilonzo", "+255755222003", "Neema Kilonzo Interiors", "neema-kilonzo-interiors",
    "Interior design, tiling & renovation",
    "Full renovation packages: tiling, painting, ceilings, kitchens. I manage material sourcing through Infinity Link vendors so clients get fair prices.",
    8, ["interior-design", "tiling", "painting", "renovation", "ceiling-installation", "carpentry"], 25000, 4.9, true, true);
  const pro4 = await mkPro("peter@kilimanjaroac.co.tz", "Peter Mushi", "+255755222004", "Peter Mushi — AC & Maintenance", "peter-mushi-ac",
    "Air conditioning installation & maintenance",
    "Domestic and commercial AC installation, servicing and cold-room maintenance. Certified R32/R410a handling.",
    10, ["air-conditioning", "electrical", "maintenance", "plumbing"], 28000, 4.6, true, false);
  // pending pro for the approvals queue demo
  if (!(await db.professionalProfile.findUnique({ where: { slug: "taifa-mwinyi" } }))) {
    const pendingUser = await mkUser("taifa@handy.co.tz", "Taifa Mwinyi", "+255755222005", "Pro#2026", ["CUSTOMER"]);
    await db.professionalProfile.create({
      data: {
        userId: pendingUser.id,
        displayName: "Taifa Mwinyi",
        slug: "taifa-mwinyi",
        headline: "Welding & metal gates",
        experienceYears: 5,
        status: "PENDING_APPROVAL",
      },
    });
  }

  // ---------- professional services ----------
  async function mkService(proId, catSlug, title, desc, method, price, duration) {
    const existing = await db.professionalService.findFirst({ where: { title, professionalProfileId: proId } });
    if (existing) return existing;
    return db.professionalService.create({
      data: {
        professionalProfileId: proId,
        categoryId: proCats[catSlug].id,
        title,
        description: desc,
        pricingMethod: method,
        basePrice: price ? d(price) : null,
        estimatedDuration: duration,
        locationType: "ONSITE",
        status: "PUBLISHED",
      },
    });
  }

  const svc1 = await mkService(pro1.id, "shower-cubicles-pro", "Frameless shower cubicle installation (per unit)", "Supply excluded or included — tempered 8mm frameless shower cubicle with stainless hardware, sealed and tested. Includes site measurement.", "FIXED", 250000, "1 day");
  await mkService(pro1.id, "glass-partitions-pro", "Office glass partition per m²", "Framed or frameless glass office partitions per square meter including aluminium track and fittings.", "PER_SQM", 85000, "2-3 days");
  await mkService(pro1.id, "glass-installation", "Glass installation & repair — site visit", "General glass installation and emergency repair visit. Price covers callout and assessment; materials quoted after visit.", "STARTING_FROM", 60000, "2-4 hours");
  await mkService(pro2.id, "alcobond-installation", "Alcobond cladding — building facade per m²", "Complete Alcobond ACP facade cladding per square meter: framework, panels, sealing and cleanup. Large buildings quoted per project.", "CUSTOM_QUOTATION", null, "2-6 weeks");
  await mkService(pro2.id, "aluminium-windows-pro", "Aluminium windows fabrication & fitting (per window)", "Fabrication and installation of sliding or casement aluminium windows including 5mm glass.", "FIXED", 180000, "1 day per 3 windows");
  await mkService(pro3.id, "tiling", "Tiling & floor finishing per m²", "Ceramic/porcelain tiling including adhesive, grouting and leveling. Client supplies tiles or I source at vendor prices.", "PER_SQM", 45000, "per room");
  await mkService(pro4.id, "air-conditioning", "AC installation 12000–24000 BTU", "Split AC installation with piping, bracket and vacuum. Gas top-up included for standard runs.", "FIXED", 150000, "3-5 hours");

  // ---------- reviews (targetType SHOP | PRODUCT | PROFESSIONAL) ----------
  async function mkReview(authorId, targetType, targetId, rating, comment, verified = true) {
    const existing = await db.review.findFirst({ where: { authorId, targetType, targetId } });
    if (existing) return;
    await db.review.create({ data: { authorId, targetType, targetId, rating, comment, verifiedPurchase: verified } });
  }
  await mkReview(customer.id, "PRODUCT", P.tg6.id, 5, "Exact cut to my measurements and delivered to Kigamboni the same week. Packaging was very secure.");
  await mkReview(customer2.id, "PRODUCT", P.profile.id, 4, "Good profiles, slight delay on delivery but quality is solid.");
  await mkReview(customer.id, "PRODUCT", P.acpFlat.id, 5, "Colour matched my architect's spec exactly. Alcobond TZ is reliable.");
  await mkReview(customer.id, "SHOP", v1.id, 5, "Very professional team, fair prices and quick cut-to-size service.");
  await mkReview(customer.id, "PROFESSIONAL", pro1.id, 5, "Amani installed two frameless showers and a partition in our Mbezi home. Clean work, on schedule.");
  await mkReview(customer2.id, "PROFESSIONAL", pro3.id, 5, "Neema re-tiled both bathrooms. She even sourced tiles cheaper than my quote.");

  // recompute stored rating aggregates (Shop + ProfessionalProfile keep a rating column)
  const shopAgg = await db.review.aggregate({ where: { targetType: "SHOP", targetId: v1.id }, _avg: { rating: true } });
  if (shopAgg._avg.rating) await db.shop.update({ where: { vendorProfileId: v1.id }, data: { rating: shopAgg._avg.rating.toFixed(2) } }).catch(() => {});
  for (const pro of [pro1, pro3]) {
    const agg = await db.review.aggregate({ where: { targetType: "PROFESSIONAL", targetId: pro.id }, _avg: { rating: true } });
    if (agg._avg.rating) await db.professionalProfile.update({ where: { id: pro.id }, data: { rating: agg._avg.rating.toFixed(2) } });
  }

  // ---------- demo transactions: one completed multi-vendor order ----------
  const demoOrderNumber = "IL-2026-DEMO01";
  if (!(await db.order.findUnique({ where: { orderNumber: demoOrderNumber } }))) {
    const order = await db.order.create({
      data: {
        orderNumber: demoOrderNumber,
        userId: customer.id,
        status: "COMPLETED",
        currency: "TZS",
        paymentStatus: "PAID",
        recipientName: "Juma Hassan",
        phone: "+255712345678",
        region: "Dar es Salaam",
        city: "Kigamboni",
        street: "Beach Road, Plot 24",
        createdAt: new Date(Date.now() - 12 * 86400000),
      },
    });

    // vendor sub-order 1 (v1): 3× tempered glass + 1× shower kit
    const s1 = 118000 * 3 + 890000;
    // vendor sub-order 2 (v2): 6× sliding profiles
    const s2 = 38000 * 6;
    const fee = 5000; // Dar es Salaam zone, per vendor shipment
    const rate = "0.1000";
    const c1 = Math.round(s1 * 0.1);
    const c2 = Math.round(s2 * 0.1);
    const n1 = s1 - c1;
    const n2 = s2 - c2;
    const total = s1 + s2 + fee * 2;

    const vo1 = await db.vendorOrder.create({
      data: {
        orderId: order.id,
        vendorProfileId: v1.id,
        subOrderNumber: `${demoOrderNumber}-V1`,
        status: "DELIVERED",
        subtotal: d(s1),
        deliveryFee: d(fee),
        fulfillmentStatus: "FULFILLED",
        deliveryMethod: "VENDOR_MANAGED",
        createdAt: new Date(Date.now() - 12 * 86400000),
        items: {
          create: [
            { productId: P.tg6.id, title: P.tg6.title, unitPrice: d(118000), quantity: 3, total: d(354000) },
            { productId: P.shower.id, title: P.shower.title, unitPrice: d(890000), quantity: 1, total: d(890000) },
          ],
        },
      },
    });
    const vo2 = await db.vendorOrder.create({
      data: {
        orderId: order.id,
        vendorProfileId: v2.id,
        subOrderNumber: `${demoOrderNumber}-V2`,
        status: "DELIVERED",
        subtotal: d(s2),
        deliveryFee: d(fee),
        fulfillmentStatus: "FULFILLED",
        deliveryMethod: "VENDOR_MANAGED",
        createdAt: new Date(Date.now() - 12 * 86400000),
        items: {
          create: [{ productId: P.profile.id, title: P.profile.title, unitPrice: d(38000), quantity: 6, total: d(228000) }],
        },
      },
    });

    await db.order.update({
      where: { id: order.id },
      data: { subtotal: d(s1 + s2), deliveryFee: d(fee * 2), total: d(total) },
    });
    for (const [st, note] of [["PENDING_PAYMENT", "Order created"], ["PAID", "Payment ILP-DEMO-ORDER-1 confirmed"], ["PROCESSING", "Vendors notified"], ["COMPLETED", "All vendor sub-orders delivered"]]) {
      await db.orderStatusHistory.create({ data: { orderId: order.id, status: st, note, createdAt: new Date(Date.now() - 11 * 86400000) } });
    }

    const intent1 = await db.paymentIntent.create({
      data: {
        reference: "ILP-DEMO-ORDER-1",
        amount: d(total),
        currency: "TZS",
        provider: "mpesa-sim",
        status: "CONFIRMED",
        orderId: order.id,
        idempotencyKey: "seed-order-demo-1",
        createdAt: new Date(Date.now() - 12 * 86400000),
      },
    });
    await db.payment.create({
      data: { intentId: intent1.id, amount: d(total), status: "CONFIRMED", provider: "mpesa-sim", paidAt: new Date(Date.now() - 12 * 86400000) },
    });

    // commission snapshots (basis = items subtotal, delivery never commissioned)
    await db.commissionSnapshot.create({
      data: { orderId: order.id, vendorProfileId: v1.id, basis: "ORDER_ITEM_SUBTOTAL", grossAmount: d(s1), commissionRate: rate, commissionAmount: d(c1), netAmount: d(n1), currency: "TZS", createdAt: new Date(Date.now() - 12 * 86400000) },
    });
    await db.commissionSnapshot.create({
      data: { orderId: order.id, vendorProfileId: v2.id, basis: "ORDER_ITEM_SUBTOTAL", grossAmount: d(s2), commissionRate: rate, commissionAmount: d(c2), netAmount: d(n2), currency: "TZS", createdAt: new Date(Date.now() - 12 * 86400000) },
    });

    // balanced ledger posting: DEBIT clearing = CREDIT vendor payables (net + delivery) + CREDIT commission
    const tx1 = await db.ledgerTransaction.create({
      data: { reference: "LT-DEMO-ORDER-1", description: `Payment received for order ${demoOrderNumber}`, relatedOrderId: order.id, status: "POSTED", createdAt: new Date(Date.now() - 12 * 86400000) },
    });
    await db.ledgerEntry.create({ data: { transactionId: tx1.id, accountCode: "PAYMENT_CLEARING", side: "DEBIT", amount: d(total), currency: "TZS" } });
    await db.ledgerEntry.create({ data: { transactionId: tx1.id, accountCode: "VENDOR_PAYABLE", side: "CREDIT", amount: d(n1 + n2 + fee * 2), currency: "TZS" } });
    await db.ledgerEntry.create({ data: { transactionId: tx1.id, accountCode: "PLATFORM_COMMISSION", side: "CREDIT", amount: d(c1 + c2), currency: "TZS" } });

    // deliveries with tracking events
    await db.delivery.create({
      data: {
        vendorOrderId: vo1.id,
        method: "VENDOR_MANAGED",
        zone: "Dar es Salaam",
        fee: d(fee),
        status: "DELIVERED",
        trackingCode: "IL-TRK-DEMO001",
        events: {
          create: [
            { status: "ASSIGNED", note: "Assigned to shop driver", createdAt: new Date(Date.now() - 11 * 86400000) },
            { status: "IN_TRANSIT", note: "Leaving Mbagala depot", createdAt: new Date(Date.now() - 11 * 86400000 + 3600000) },
            { status: "OUT_FOR_DELIVERY", note: "On the way to Kigamboni", createdAt: new Date(Date.now() - 10 * 86400000) },
            { status: "DELIVERED", note: "Received by Juma", createdAt: new Date(Date.now() - 10 * 86400000 + 7200000) },
          ],
        },
      },
    });
    await db.delivery.create({
      data: {
        vendorOrderId: vo2.id,
        method: "VENDOR_MANAGED",
        zone: "Dar es Salaam",
        fee: d(fee),
        status: "DELIVERED",
        trackingCode: "IL-TRK-DEMO002",
        events: {
          create: [
            { status: "ASSIGNED", note: "Pickup arranged", createdAt: new Date(Date.now() - 11 * 86400000) },
            { status: "DELIVERED", note: "Received by Juma", createdAt: new Date(Date.now() - 10 * 86400000) },
          ],
        },
      },
    });
    console.log(`Demo order ${demoOrderNumber}: subtotal ${d(s1 + s2)} + delivery ${d(fee * 2)} = total ${d(total)} TZS`);
  }

  // ---------- demo booking (completed, with ledger) ----------
  const demoBookingNumber = "BL-2026-DEMO01";
  if (!(await db.booking.findUnique({ where: { bookingNumber: demoBookingNumber } }))) {
    const agreed = 250000;
    const bRate = "0.1500";
    const bComm = Math.round(agreed * 0.15);
    const bNet = agreed - bComm;
    const booking = await db.booking.create({
      data: {
        bookingNumber: demoBookingNumber,
        customerId: customer.id,
        professionalProfileId: pro1.id,
        serviceId: svc1.id,
        mode: "DIRECT_BOOKING",
        scheduledDate: new Date(Date.now() - 9 * 86400000),
        status: "CUSTOMER_CONFIRMED",
        agreedAmount: d(agreed),
        commissionRate: bRate,
        commissionAmount: d(bComm),
        professionalEarning: d(bNet),
        notes: "Two frameless showers + one partition, Mbezi Beach house.",
        createdAt: new Date(Date.now() - 14 * 86400000),
      },
    });
    const bIntent = await db.paymentIntent.create({
      data: {
        reference: "ILP-DEMO-BOOKING-1",
        amount: d(agreed),
        currency: "TZS",
        provider: "mpesa-sim",
        status: "CONFIRMED",
        bookingId: booking.id,
        idempotencyKey: "seed-booking-demo-1",
        createdAt: new Date(Date.now() - 14 * 86400000),
      },
    });
    await db.payment.create({
      data: { intentId: bIntent.id, amount: d(agreed), status: "CONFIRMED", provider: "mpesa-sim", paidAt: new Date(Date.now() - 14 * 86400000) },
    });
    await db.commissionSnapshot.create({
      data: { bookingId: booking.id, professionalProfileId: pro1.id, basis: "BOOKING_AGREED_AMOUNT", grossAmount: d(agreed), commissionRate: bRate, commissionAmount: d(bComm), netAmount: d(bNet), currency: "TZS", createdAt: new Date(Date.now() - 14 * 86400000) },
    });
    const tx2 = await db.ledgerTransaction.create({
      data: { reference: "LT-DEMO-BOOKING-1", description: `Payment received for booking ${demoBookingNumber}`, relatedBookingId: booking.id, status: "POSTED", createdAt: new Date(Date.now() - 14 * 86400000) },
    });
    await db.ledgerEntry.create({ data: { transactionId: tx2.id, accountCode: "PAYMENT_CLEARING", side: "DEBIT", amount: d(agreed), currency: "TZS" } });
    await db.ledgerEntry.create({ data: { transactionId: tx2.id, accountCode: "PROFESSIONAL_PAYABLE", side: "CREDIT", amount: d(bNet), currency: "TZS" } });
    await db.ledgerEntry.create({ data: { transactionId: tx2.id, accountCode: "PLATFORM_COMMISSION", side: "CREDIT", amount: d(bComm), currency: "TZS" } });
    for (const [st, note] of [["PENDING", "Booking requested"], ["CONFIRMED", "Payment ILP-DEMO-BOOKING-1 confirmed"], ["COMPLETED", "Work completed"], ["CUSTOMER_CONFIRMED", "Customer confirmed the job"]]) {
      await db.jobUpdate.create({ data: { bookingId: booking.id, status: st, note, createdAt: new Date(Date.now() - 13 * 86400000) } });
    }
  }

  // ---------- demo payout for vendor 1 (PAID) ----------
  if (!(await db.payout.findFirst({ where: { profileType: "VENDOR", profileId: v1.id, notes: "seed-demo-payout" } }))) {
    const payout = await db.payout.create({
      data: {
        profileType: "VENDOR",
        profileId: v1.id,
        amount: "100000.00",
        status: "PAID",
        method: "MOBILE_MONEY",
        destination: { phone: "•••• 001" },
        notes: "seed-demo-payout",
        processedAt: new Date(Date.now() - 8 * 86400000),
        createdAt: new Date(Date.now() - 9 * 86400000),
      },
    });
    const tx3 = await db.ledgerTransaction.create({
      data: { reference: "LT-DEMO-PAYOUT-1", description: `Payout to ${v1.businessName}`, status: "POSTED", createdAt: new Date(Date.now() - 8 * 86400000) },
    });
    await db.ledgerEntry.create({ data: { transactionId: tx3.id, accountCode: "VENDOR_PAYABLE", side: "DEBIT", amount: "100000.00", currency: "TZS" } });
    await db.ledgerEntry.create({ data: { transactionId: tx3.id, accountCode: "PAYMENT_CLEARING", side: "CREDIT", amount: "100000.00", currency: "TZS" } });
  }

  // ---------- demo conversation ----------
  const convExists = await db.conversation.findFirst({ where: { subject: "Tempered glass order — Juma & Kigamboni Glass" } });
  if (!convExists) {
    const conv = await db.conversation.create({ data: { subject: "Tempered glass order — Juma & Kigamboni Glass" } });
    await db.conversationParticipant.create({ data: { conversationId: conv.id, userId: customer.id } });
    await db.conversationParticipant.create({ data: { conversationId: conv.id, userId: v1.userId } });
    await db.message.create({ data: { conversationId: conv.id, senderId: customer.id, body: "Habari, do you deliver tempered 6mm to Kigamboni this week?" } });
    await db.message.create({ data: { conversationId: conv.id, senderId: v1.userId, body: "Karibu! Yes — order today and we deliver within 3 working days, cut to size included." } });
  }

  // ---------- notifications ----------
  async function mkNotification(userId, type, title, body, link, daysAgo) {
    const existing = await db.notification.findFirst({ where: { userId, title } });
    if (existing) return;
    await db.notification.create({ data: { userId, type, title, body, link, createdAt: new Date(Date.now() - daysAgo * 86400000) } });
  }
  await mkNotification(v1.userId, "ORDER_PAID", "New paid order IL-2026-DEMO01-V1", "Payment confirmed. Process the sub-order from your vendor panel.", "/vendor/orders", 12);
  await mkNotification(v2.userId, "ORDER_PAID", "New paid order IL-2026-DEMO01-V2", "Payment confirmed. Process the sub-order from your vendor panel.", "/vendor/orders", 12);
  await mkNotification(pro1.userId, "BOOKING_PAID", "Booking BL-2026-DEMO01 paid", "Payment confirmed. Start the job when ready.", "/pro/jobs", 14);
  await mkNotification(customer.id, "ORDER_PAID", "Payment confirmed for IL-2026-DEMO01", "Your payment was received. Vendors will start processing your order shortly.", "/orders/IL-2026-DEMO01", 12);
  await mkNotification(admin.id, "SYSTEM", "Welcome to Infinity Link", "Approve pending vendors and professionals from the admin approvals queue.", "/admin/approvals", 15);

  // ---------- summary ----------
  const counts = {
    users: await db.user.count(),
    vendors: await db.vendorProfile.count(),
    shops: await db.shop.count(),
    products: await db.product.count(),
    productCategories: await db.productCategory.count(),
    professionals: await db.professionalProfile.count(),
    services: await db.professionalService.count(),
    orders: await db.order.count(),
    bookings: await db.booking.count(),
    ledgerTransactions: await db.ledgerTransaction.count(),
    commissionRules: await db.commissionRule.count(),
  };
  console.log("Seed complete:", counts);
  console.log("Accounts: admin@infinitylink.co.tz/Admin#2026 • finance@infinitylink.co.tz/Finance#2026 • support@infinitylink.co.tz/Support#2026 • moderator@infinitylink.co.tz/Moderator#2026");
  console.log("Accounts: juma@example.com/Customer#2026 • dala@kigamboniglass.co.tz/Vendor#2026 • amani@prolink.co.tz/Pro#2026");
}

main()
  .catch((e) => {
    console.error("Seed FAILED:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
