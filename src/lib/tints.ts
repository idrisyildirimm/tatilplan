/** One colour story per kind of place: a gradient for stickers and empty photos, and the solid colour for their glow. */
const T: Record<string, [string, string]> = {
  restaurant: ["#e8573f", "#f4a03a"], cafe: ["#a8552c", "#e39a54"], nightlife: ["#5b2a86", "#b81d65"],
  museum: ["#6d3bb3", "#b45ad6"], historic: ["#8a4b1f", "#d08a3a"], shopping: ["#c98a00", "#f0b429"],
  beach: ["#0e8f9a", "#3fc1d0"], nature: ["#11806a", "#5cc28a"], attraction: ["#1d4e9e", "#4f8ce0"],
  entertainment: ["#b81d65", "#f06c9b"], airport: ["#12213a", "#3d5a86"], transit: ["#2c4a7a", "#5d7fb3"],
  hotel: ["#1d4e9e", "#0e8f9a"], other: ["#1d4e9e", "#0e8f9a"],
};
export function tint(cat: string) {
  const [a, b] = T[cat] ?? T.other;
  return { background: `linear-gradient(135deg, ${a}, ${b})`, ["--c" as string]: a } as React.CSSProperties;
}
