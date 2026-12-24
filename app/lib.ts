import { createClient } from "@supabase/supabase-js";
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
const CLIENT = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID!;
const PLAYLIST = "1W2H5h8wnTzA1VvW6OKilT";
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

async function token(body: Record<string, string>) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", body: new URLSearchParams({ client_id: CLIENT, ...body }) });
  if (!r.ok) throw new Error("Falha no login do Spotify");
  return (await r.json()).access_token as string;
}
export async function spotifyLogin() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem("verifier", verifier);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
    client_id: CLIENT, response_type: "code", redirect_uri: location.origin + "/",
    scope: "playlist-read-private playlist-read-collaborative", code_challenge_method: "S256", code_challenge: b64(new Uint8Array(hash)),
  });
}
export async function importPlaylist(code: string) {
  const access = await token({ grant_type: "authorization_code", code, redirect_uri: location.origin + "/", code_verifier: sessionStorage.getItem("verifier") ?? "" });
  let url: string | null = `https://api.spotify.com/v1/playlists/${PLAYLIST}/items?limit=50`;
  let total = 0;
  while (url) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
    if (!r.ok) throw new Error(`Spotify respondeu ${r.status}`);
    const page = await r.json();
    const rows = page.items.map((x: any) => x.item ?? x.track).filter((t: any) => t?.id && t.type === "track").map((t: any) => ({
      spotify_id: t.id, title: t.name, artist: t.artists.map((a: any) => a.name).join(", "), cover: t.album.images[0]?.url, url: t.external_urls.spotify,
    }));
    const { error } = await db.from("songs").upsert(rows, { onConflict: "host_id,spotify_id", ignoreDuplicates: true });
    if (error) throw error;
    total += rows.length; url = page.next;
  }
  return total;
}
