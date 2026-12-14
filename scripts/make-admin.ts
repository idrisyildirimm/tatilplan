// npm run make-admin -- kisi@ornek.com   (the account must exist already)
import { admin } from "./env";
const email = process.argv[2]?.toLowerCase();
async function main() {
  if (!email) throw new Error("Kullanım: npm run make-admin -- kisi@ornek.com");
  const db = admin();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) { const r = await db.from("profiles").update({ is_platform_admin: true }).eq("id", u.id); if (r.error) throw r.error; console.log(`${email} artık site yöneticisi.`); return; }
    if (data.users.length < 1000) throw new Error("Bu e-posta ile kayıtlı kullanıcı yok. Önce uygulamadan kayıt ol.");
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
