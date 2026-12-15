/** A packing list built from facts the trip already has: its length, the weather there, the plans and the transport. Nothing is guessed. */
export interface PackInput {
  nights: number;
  weather: { max: number | null; min: number | null; rain: number | null; code?: number | null }[] | null; // forecast, or last year's measurements
  measured?: boolean; // true when the weather is last year's, not a forecast
  categories: string[]; // activity and saved place categories
  titles: string[]; // activity titles, for words like "dağ", "tekne"
  countries: string[]; // ISO codes of the chosen destinations
  flight: boolean;
  kids: boolean;
}
export interface PackItem { tr: string; en: string; why: { tr: string; en: string } }

const has = (titles: string[], re: RegExp) => titles.some((x) => re.test(x.toLocaleLowerCase("tr")));
// countries that do not use the Type C/F plugs used in Türkiye
const OTHER_PLUGS = new Set(["GB", "IE", "MT", "CY", "US", "CA", "MX", "JP", "CN", "AU", "NZ", "AE", "SA", "QA", "IN", "ZA", "BR", "AR", "TH", "SG", "MY", "HK", "CH", "IL"]);

export function smartPack(p: PackInput): PackItem[] {
  const out: PackItem[] = [], add = (tr: string, en: string, wtr: string, wen: string) => { if (!out.some((x) => x.tr === tr)) out.push({ tr, en, why: { tr: wtr, en: wen } }); };
  const days = Math.max(1, p.nights + 1), w = (p.weather ?? []).filter((d) => d.max !== null || d.min !== null);
  const hot = w.length ? Math.max(...w.map((d) => d.max ?? -99)) : null, cold = w.length ? Math.min(...w.map((d) => d.min ?? 99)) : null;
  const wet = w.filter((d) => (d.rain ?? 0) >= 40 || [61, 63, 65, 80, 81, 82, 95].includes(d.code ?? -1)).length;
  const src = p.measured ? { tr: "geçen yıl aynı tarihlerde", en: "on the same dates last year" } : { tr: "tahmine göre", en: "in the forecast" };
  const abroad = p.countries.some((c) => c && c !== "TR");

  add(abroad ? "Pasaport" : "Kimlik kartı", abroad ? "Passport" : "ID card", abroad ? "Yurt dışına çıkış var." : "Otel girişi ve yolculuk için.", abroad ? "You are leaving the country." : "For check-in and travel.");
  if (abroad) add("Vize ve seyahat sağlık sigortası belgeleri", "Visa and travel insurance papers", "Yurt dışı tatili.", "A trip abroad.");
  if (p.countries.some((c) => OTHER_PLUGS.has(c))) add("Priz adaptörü", "Plug adapter", "Gideceğin ülkede priz tipi farklı.", "The plugs differ where you are going.");
  add("Şarj aleti ve powerbank", "Charger and power bank", "Her yolculukta gerekir.", "Needed on every trip.");
  add("Kişisel ilaçlar", "Personal medication", "Tatil boyunca yetecek kadar.", "Enough for the whole trip.");
  add(`${Math.min(days, 7)} takım iç çamaşırı ve çorap`, `${Math.min(days, 7)} sets of underwear and socks`, days > 7 ? `${days} günlük tatil, bir kez yıkama ile.` : `${days} günlük tatil.`, days > 7 ? `${days} days, with one wash.` : `${days} days.`);

  if (hot !== null && hot >= 26) {
    add("Güneş kremi", "Sunscreen", `En yüksek ${Math.round(hot)}° ${src.tr}.`, `Up to ${Math.round(hot)}° ${src.en}.`);
    add("Şapka ve güneş gözlüğü", "Hat and sunglasses", `En yüksek ${Math.round(hot)}° ${src.tr}.`, `Up to ${Math.round(hot)}° ${src.en}.`);
    add("İnce, açık renkli kıyafetler", "Light, pale clothes", `Sıcak günler ${src.tr}.`, `Hot days ${src.en}.`);
  }
  if (cold !== null && cold <= 12) add(cold <= 3 ? "Mont, bere ve eldiven" : "Mont ya da kalın hırka", cold <= 3 ? "Coat, hat and gloves" : "A jacket or warm layer", `En düşük ${Math.round(cold)}° ${src.tr}.`, `Down to ${Math.round(cold)}° ${src.en}.`);
  else if (cold !== null && cold <= 18) add("Akşamlar için ince bir hırka", "A light layer for the evenings", `Akşamları ${Math.round(cold)}° ${src.tr}.`, `Evenings at ${Math.round(cold)}° ${src.en}.`);
  if (wet) add("Yağmurluk ya da katlanır şemsiye", "Rain jacket or folding umbrella", `${wet} gün yağış ihtimali yüksek ${src.tr}.`, `${wet} rainy ${wet === 1 ? "day" : "days"} ${src.en}.`);

  const cats = new Set(p.categories);
  if (cats.has("beach") || has(p.titles, /plaj|deniz|beach|havuz|pool|yüz|tekne|boat|koy/)) {
    add("Mayo ve havlu", "Swimsuit and towel", "Programda plaj ya da deniz var.", "The plan has the beach or sea.");
    add("Terlik", "Flip-flops", "Programda plaj ya da deniz var.", "The plan has the beach or sea.");
  }
  if (cats.has("nature") || has(p.titles, /dağ|tırman|yürüyüş|trek|hike|kamp|camp|yayla|kanyon|şelale/)) {
    add("Yürüyüş ayakkabısı", "Hiking shoes", "Programda doğa yürüyüşü var.", "The plan has a hike.");
    add("Küçük sırt çantası ve matara", "Day pack and water bottle", "Programda doğa yürüyüşü var.", "The plan has a hike.");
  }
  if (cats.has("museum") || cats.has("historic") || cats.has("attraction")) add("Rahat yürüyüş ayakkabısı", "Comfortable walking shoes", "Programda müze ve gezi var.", "The plan has museums and sightseeing.");
  if (cats.has("historic") || has(p.titles, /cami|mosque|kilise|church/)) add("Omuzları ve dizleri örten bir kıyafet", "Clothes that cover shoulders and knees", "Programda ibadethane ziyareti olabilir.", "The plan may include a place of worship.");
  if (cats.has("nightlife") || has(p.titles, /akşam yemeği|dinner|gala|parti|party|kulüp|club/)) add("Akşam için şık bir kıyafet", "Something smart for the evening", "Programda akşam yemeği ya da gece programı var.", "The plan has a dinner or night out.");
  if (has(p.titles, /kayak|ski|snowboard/)) add("Kayak kıyafeti ve termal içlik", "Ski wear and thermals", "Programda kayak var.", "The plan has skiing.");
  if (p.flight) add("Uçak için boyun yastığı ve kulaklık", "Neck pillow and earphones for the flight", "Uçak yolculuğu var. Sıvılar 100 ml'yi geçmesin.", "There is a flight. Keep liquids under 100 ml.");
  if (p.kids) add("Çocuklar için atıştırmalık ve oyuncak", "Snacks and toys for the children", "Grupta çocuk var.", "There are children in the group.");
  return out;
}
