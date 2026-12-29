/** Новина в «Житті храму» */
export interface Post { id: string; title: string; body: string; photos: string[]; created_at: string; hidden: boolean }
export const photoUrl = (name: string) => `${import.meta.env.PUBLIC_SUPABASE_URL}/storage/v1/object/public/life/${name}`;
export const posted = (p: Post) => new Date(p.created_at).toLocaleDateString("uk", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", year: "numeric" });
